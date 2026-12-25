from __future__ import annotations

import os
import re
import stat
import threading
import zipfile
import zlib
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from .download import Cancelled, FetchError

_DRIVE = re.compile(r"^[A-Za-z]:")
COPY_BLOCK = 256 * 1024


class UnsafeArchive(FetchError):
    pass


@dataclass(frozen=True, slots=True)
class Limits:
    entries: int = 100_000
    file_bytes: int = 64 * 1024 * 1024
    total_bytes: int = 2 * 1024 * 1024 * 1024
    ratio: int = 200


@dataclass(frozen=True, slots=True)
class Planned:
    info: zipfile.ZipInfo
    parts: tuple[str, ...]
    is_dir: bool


def _parts_of(name: str) -> tuple[str, ...]:
    if "\x00" in name:
        raise UnsafeArchive(f"an entry name holds a NUL byte: {name!r}")
    text = name.replace("\\", "/")
    if text.startswith("/") or _DRIVE.match(text):
        raise UnsafeArchive(f"an entry has an absolute path: {name}")
    parts = tuple(part for part in text.split("/") if part not in ("", "."))
    for part in parts:
        if part == ".." or ":" in part:
            raise UnsafeArchive(f"an entry would leave the folder: {name}")
    if not parts:
        raise UnsafeArchive(f"an entry has an empty name: {name!r}")
    return parts


def _kind_ok(info: zipfile.ZipInfo) -> bool:
    mode = info.external_attr >> 16
    if mode == 0:
        return True
    kind = stat.S_IFMT(mode)
    if info.is_dir():
        return kind in (0, stat.S_IFDIR)
    return kind in (0, stat.S_IFREG)


def plan(archive: zipfile.ZipFile, limits: Limits = Limits(), strip_top: str | None = "ldraw") -> list[Planned]:
    infos = archive.infolist()
    if len(infos) > limits.entries:
        raise UnsafeArchive(f"the archive has {len(infos)} entries, more than {limits.entries}")
    planned: list[Planned] = []
    seen: set[str] = set()
    total = 0
    for info in infos:
        if not _kind_ok(info):
            raise UnsafeArchive(f"an entry is a link or a special file: {info.filename}")
        parts = _parts_of(info.filename)
        if info.file_size > limits.file_bytes:
            raise UnsafeArchive(f"an entry is {info.file_size} bytes, more than {limits.file_bytes}: {info.filename}")
        if info.file_size > max(info.compress_size, 1) * limits.ratio and info.file_size > COPY_BLOCK:
            raise UnsafeArchive(f"an entry expands more than {limits.ratio} times: {info.filename}")
        total += info.file_size
        if total > limits.total_bytes:
            raise UnsafeArchive(f"the archive expands to more than {limits.total_bytes} bytes")
        key = "/".join(parts).lower()
        if key in seen and not info.is_dir():
            raise UnsafeArchive(f"an entry name is repeated: {info.filename}")
        seen.add(key)
        planned.append(Planned(info, parts, info.is_dir()))
    if strip_top and planned and all(item.parts[0].lower() == strip_top.lower() for item in planned):
        planned = [Planned(item.info, item.parts[1:], item.is_dir) for item in planned if len(item.parts) > 1 or not item.is_dir]
        if any(not item.parts for item in planned):
            raise UnsafeArchive(f"a file stands in the place of the {strip_top} folder")
    return planned


def unpack(
    archive_path: Path,
    target: Path,
    *,
    limits: Limits = Limits(),
    progress: Callable[[int, int], None] | None = None,
    cancel: threading.Event | None = None,
    strip_top: str | None = "ldraw",
) -> int:
    if target.exists() and any(target.iterdir()):
        raise FetchError(f"the folder to unpack into is not empty: {target}")
    target.mkdir(parents=True, exist_ok=True)
    root = os.path.realpath(target)
    try:
        archive = zipfile.ZipFile(archive_path)
    except (zipfile.BadZipFile, OSError) as error:
        raise UnsafeArchive(f"the archive cannot be read: {error}") from error
    with archive:
        items = plan(archive, limits, strip_top)
        total = len(items)
        written = 0
        for count, item in enumerate(items, start=1):
            if cancel is not None and cancel.is_set():
                raise Cancelled("unpacking was cancelled")
            destination = Path(root, *item.parts)
            real = os.path.realpath(destination)
            if real != root and not real.startswith(root + os.sep):
                raise UnsafeArchive(f"an entry would leave the folder: {item.info.filename}")
            if item.is_dir:
                destination.mkdir(parents=True, exist_ok=True)
            else:
                destination.parent.mkdir(parents=True, exist_ok=True)
                size = 0
                try:
                    with archive.open(item.info) as source, open(destination, "xb") as sink:
                        while True:
                            block = source.read(COPY_BLOCK)
                            if not block:
                                break
                            size += len(block)
                            written += len(block)
                            if size > item.info.file_size or size > limits.file_bytes or written > limits.total_bytes:
                                raise UnsafeArchive(f"an entry holds more than it declares: {item.info.filename}")
                            sink.write(block)
                except (zipfile.BadZipFile, zipfile.LargeZipFile, zlib.error, RuntimeError, NotImplementedError, EOFError) as error:
                    raise UnsafeArchive(f"an entry cannot be read: {item.info.filename}: {error}") from error
            if progress is not None and (count % 1000 == 0 or count == total):
                progress(count, total)
        return total
