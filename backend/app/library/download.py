from __future__ import annotations

import hashlib
import json
import os
import threading
import urllib.error
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from app import __version__

USER_AGENT = f"FormBlocks/{__version__}"
CHUNK = 1024 * 1024
MAX_ARCHIVE = 1024 * 1024 * 1024
TIMEOUT = 60

Progress = Callable[[int, int | None], None]


class FetchError(Exception):
    pass


class Cancelled(FetchError):
    pass


@dataclass(slots=True)
class Probe:
    url: str
    size: int | None
    last_modified: str
    etag: str
    ranges: bool


@dataclass(slots=True)
class Downloaded:
    path: Path
    bytes: int
    sha256: str
    last_modified: str
    etag: str
    resumed: bool


def _request(url: str, method: str = "GET", headers: dict[str, str] | None = None) -> urllib.request.Request:
    if not url.startswith("https://"):
        raise FetchError(f"refusing a non-https address: {url}")
    request = urllib.request.Request(url, method=method)
    request.add_header("User-Agent", USER_AGENT)
    for name, value in (headers or {}).items():
        request.add_header(name, value)
    return request


def _size(text: str | None) -> int | None:
    try:
        return int(text) if text is not None else None
    except ValueError:
        return None


def probe(url: str, timeout: float = TIMEOUT) -> Probe:
    try:
        with urllib.request.urlopen(_request(url, "HEAD"), timeout=timeout) as response:
            headers = response.headers
            return Probe(
                url=response.geturl(),
                size=_size(headers.get("Content-Length")),
                last_modified=headers.get("Last-Modified", ""),
                etag=headers.get("ETag", ""),
                ranges=headers.get("Accept-Ranges", "").lower() == "bytes",
            )
    except (urllib.error.URLError, OSError, ValueError) as error:
        raise FetchError(f"could not reach {url}: {error}") from error


def sha256_of(path: Path) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for block in iter(lambda: handle.read(CHUNK), b""):
            digest.update(block)
    return digest.hexdigest()


def _state_path(partial: Path) -> Path:
    return partial.with_name(partial.name + ".json")


def _read_state(partial: Path) -> dict[str, object]:
    try:
        with open(_state_path(partial), encoding="utf-8") as handle:
            state = json.load(handle)
        return state if isinstance(state, dict) else {}
    except (OSError, ValueError):
        return {}


def _write_state(partial: Path, state: dict[str, object]) -> None:
    with open(_state_path(partial), "w", encoding="utf-8") as handle:
        json.dump(state, handle)


def _content_range_start(value: str | None) -> int | None:
    if not value or not value.startswith("bytes "):
        return None
    try:
        return int(value[6:].split("-", 1)[0])
    except ValueError:
        return None


def _content_range_total(value: str | None) -> int | None:
    if not value or "/" not in value:
        return None
    return _size(value.rsplit("/", 1)[1])


def discard_partial(target: Path) -> None:
    partial = target.with_name(target.name + ".part")
    for path in (partial, _state_path(partial)):
        try:
            path.unlink()
        except FileNotFoundError:
            pass


def download(
    url: str,
    target: Path,
    *,
    progress: Progress | None = None,
    cancel: threading.Event | None = None,
    timeout: float = TIMEOUT,
    max_bytes: int = MAX_ARCHIVE,
) -> Downloaded:
    target.parent.mkdir(parents=True, exist_ok=True)
    partial = target.with_name(target.name + ".part")
    state = _read_state(partial)
    have = partial.stat().st_size if partial.exists() else 0
    validator = str(state.get("etag") or state.get("last_modified") or "")
    headers: dict[str, str] = {}
    resuming = have > 0 and state.get("url") == url and bool(validator)
    if resuming:
        headers["Range"] = f"bytes={have}-"
        headers["If-Range"] = validator
    else:
        have = 0
    try:
        response = urllib.request.urlopen(_request(url, headers=headers), timeout=timeout)
    except urllib.error.HTTPError as error:
        if error.code == 416 and resuming and state.get("size") == have:
            response = None
        else:
            if error.code == 416:
                discard_partial(target)
            raise FetchError(f"the server answered {error.code} for {url}") from error
    except (urllib.error.URLError, OSError, ValueError) as error:
        raise FetchError(f"could not reach {url}: {error}") from error

    resumed = False
    if response is not None:
        with response:
            status = response.status
            headers_in = response.headers
            etag = headers_in.get("ETag", "") or str(state.get("etag", ""))
            last_modified = headers_in.get("Last-Modified", "") or str(state.get("last_modified", ""))
            if status == 206 and _content_range_start(headers_in.get("Content-Range")) == have:
                resumed = True
                total = _content_range_total(headers_in.get("Content-Range"))
                mode = "ab"
            elif status == 200:
                have = 0
                total = _size(headers_in.get("Content-Length"))
                mode = "wb"
            else:
                discard_partial(target)
                raise FetchError(f"unexpected answer {status} for {url}; the next try starts again")
            if total is not None and total > max_bytes:
                raise FetchError(f"the archive is {total} bytes, more than the {max_bytes} allowed")
            _write_state(partial, {"url": url, "etag": etag, "last_modified": last_modified, "size": total})
            done = have
            if progress is not None:
                progress(done, total)
            with open(partial, mode) as handle:
                while True:
                    if cancel is not None and cancel.is_set():
                        raise Cancelled("the download was cancelled; it can be resumed")
                    try:
                        block = response.read(CHUNK)
                    except (OSError, ValueError) as error:
                        raise FetchError(f"the download was interrupted at {done} bytes: {error}") from error
                    if not block:
                        break
                    handle.write(block)
                    done += len(block)
                    if done > max_bytes:
                        raise FetchError(f"the archive passed the {max_bytes} bytes allowed")
                    if progress is not None:
                        progress(done, total)
            if total is not None and done != total:
                raise FetchError(f"the download stopped at {done} of {total} bytes; it can be resumed")
    else:
        etag = str(state.get("etag", ""))
        last_modified = str(state.get("last_modified", ""))
        done = have

    os.replace(partial, target)
    try:
        _state_path(partial).unlink()
    except FileNotFoundError:
        pass
    return Downloaded(target, done, sha256_of(target), last_modified, etag, resumed)
