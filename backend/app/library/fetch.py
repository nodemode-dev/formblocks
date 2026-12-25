from __future__ import annotations

import json
import os
import shutil
import threading
import time
import uuid
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from .download import Cancelled, Downloaded, FetchError, download, probe, sha256_of
from .locate import check_folder, managed_folder
from .manifest import Manifest, write_manifest
from .notice import LIBRARY_URL, LICENCE
from .release import library_files, scan_release
from .unpack import Limits, UnsafeArchive, unpack

StageProgress = Callable[[str, int, int | None], None]
ARCHIVE = ("library", "download", "complete.zip")


class ConsentRequired(FetchError):
    pass


@dataclass(frozen=True, slots=True)
class FetchConsent:
    address: str
    licence: str


def require_consent(consent: FetchConsent | None, url: str = LIBRARY_URL) -> None:
    if consent is None:
        raise ConsentRequired("fetching the library needs the person's consent")
    if consent.address != url or url != LIBRARY_URL:
        raise ConsentRequired(f"the consent names {consent.address!r}, not {LIBRARY_URL!r}")
    if consent.licence != LICENCE:
        raise ConsentRequired(f"the consent names the licence {consent.licence!r}, not {LICENCE!r}")


def archive_path(data_dir: Path) -> Path:
    return Path(data_dir).joinpath(*ARCHIVE)


def restore_old(data_dir: Path) -> None:
    folder = Path(data_dir) / "library"
    final = managed_folder(Path(data_dir))
    if final.exists() or not folder.is_dir():
        return
    for path in folder.iterdir():
        if path.name.startswith("old-") and not path.is_symlink() and check_folder(path).complete:
            try:
                os.replace(path, final)
            except OSError:
                pass
            return


def clean_leftovers(data_dir: Path) -> None:
    folder = Path(data_dir) / "library"
    if not folder.is_dir():
        return
    restore_old(data_dir)
    # Without a library in place, an old- folder may be the only copy.
    keep = () if managed_folder(Path(data_dir)).exists() else ("old-",)
    for path in folder.iterdir():
        if path.is_dir() and not path.is_symlink() and path.name.startswith(("staging-", "old-")) and not path.name.startswith(keep):
            shutil.rmtree(path, ignore_errors=True)


def _stage(progress: StageProgress | None, name: str) -> Callable[[int, int | None], None] | None:
    if progress is None:
        return None
    return lambda done, total: progress(name, done, total)


def _rename(source: Path, target: Path) -> None:
    for attempt in range(5):
        try:
            os.replace(source, target)
            return
        except OSError:
            if attempt == 4:
                raise
            time.sleep(0.25)


def _swap(staging: Path, final: Path, old: Path) -> None:
    try:
        if final.exists():
            _rename(final, old)
        _rename(staging, final)
    except OSError as err:
        if old.exists() and not final.exists():
            try:
                _rename(old, final)
            except OSError:
                pass
        shutil.rmtree(staging, ignore_errors=True)
        raise FetchError(f"the new library could not be put in place, so the library was not updated: {err.strerror or err}. Close any program that is reading the library folder and fetch again.") from None


def install_archive(
    data_dir: Path,
    archive: Path,
    *,
    url: str,
    sha256: str,
    size: int,
    last_modified: str = "",
    etag: str = "",
    progress: StageProgress | None = None,
    cancel: threading.Event | None = None,
    limits: Limits = Limits(),
) -> Manifest:
    library = Path(data_dir) / "library"
    library.mkdir(parents=True, exist_ok=True)
    staging = library / f"staging-{uuid.uuid4().hex[:12]}"
    try:
        entries = unpack(archive, staging, limits=limits, progress=_stage(progress, "unpack"), cancel=cancel)
        check = check_folder(staging)
        if not check.complete:
            raise UnsafeArchive(f"the archive is not an LDraw library: it lacks {', '.join(check.missing)}")
        if progress is not None:
            progress("release", 0, None)
        release = scan_release(library_files(check))
    except BaseException:
        shutil.rmtree(staging, ignore_errors=True)
        raise
    final = managed_folder(Path(data_dir))
    old = library / f"old-{uuid.uuid4().hex[:12]}"
    _swap(staging, final, old)
    shutil.rmtree(old, ignore_errors=True)
    manifest = Manifest(
        url=url,
        bytes=size,
        sha256=sha256,
        last_modified=last_modified,
        etag=etag,
        release=release,
        downloaded_at=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        folder=str(final),
        entries=entries,
    )
    write_manifest(Path(data_dir), manifest)
    if progress is not None:
        progress("done", entries, entries)
    return manifest


def fetch_library(
    data_dir: Path,
    consent: FetchConsent | None,
    *,
    progress: StageProgress | None = None,
    cancel: threading.Event | None = None,
    keep_archive: bool = False,
) -> Manifest:
    require_consent(consent)
    clean_leftovers(Path(data_dir))
    target = archive_path(Path(data_dir))
    got = _reusable(target)
    if got is None:
        got = download(LIBRARY_URL, target, progress=_stage(progress, "download"), cancel=cancel)
        _remember(got)
    try:
        manifest = install_archive(
            Path(data_dir),
            got.path,
            url=LIBRARY_URL,
            sha256=got.sha256,
            size=got.bytes,
            last_modified=got.last_modified,
            etag=got.etag,
            progress=progress,
            cancel=cancel,
        )
    except Cancelled:
        raise
    except FetchError:
        _forget(got.path)
        raise
    if not keep_archive:
        _forget(got.path)
    return manifest


def _note(archive: Path) -> Path:
    return archive.with_name(archive.name + ".json")


def _remember(got: Downloaded) -> None:
    record = {"url": LIBRARY_URL, "bytes": got.bytes, "sha256": got.sha256, "last_modified": got.last_modified, "etag": got.etag}
    with open(_note(got.path), "w", encoding="utf-8") as handle:
        json.dump(record, handle)


def _forget(archive: Path) -> None:
    archive.unlink(missing_ok=True)
    _note(archive).unlink(missing_ok=True)


def _reusable(archive: Path) -> Downloaded | None:
    try:
        with open(_note(archive), encoding="utf-8") as handle:
            record = json.load(handle)
        size = archive.stat().st_size
    except (OSError, ValueError):
        _forget(archive)
        return None
    try:
        answer = probe(LIBRARY_URL)
    except FetchError:
        return None
    same = (bool(answer.etag) and answer.etag == record.get("etag")) or (
        not answer.etag and answer.last_modified == record.get("last_modified") and answer.size == record.get("bytes")
    )
    if not same or size != record.get("bytes") or sha256_of(archive) != record.get("sha256"):
        _forget(archive)
        return None
    return Downloaded(archive, size, str(record["sha256"]), str(record.get("last_modified", "")), str(record.get("etag", "")), True)
