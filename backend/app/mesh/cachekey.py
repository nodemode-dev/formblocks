from __future__ import annotations

import hashlib
import os
import threading
from pathlib import Path

from app.library import LibraryCheck, LibraryService

from .codec import VERSION

FLATTENER = 1

_keys: dict[str, tuple[LibraryCheck, str]] = {}
_lock = threading.Lock()


def _stat(path: Path | None) -> str:
    if path is None:
        return "-"
    try:
        info = path.stat()
    except OSError:
        return "-"
    return f"{info.st_size}:{info.st_mtime_ns}"


def _release(service: LibraryService, check: LibraryCheck) -> tuple[str, str]:
    manifest = service.manifest()
    if manifest is not None and Path(manifest.folder) == check.root:
        return manifest.release, manifest.sha256
    index = service.index_if_ready()
    return (index.release if index is not None else ""), ""


def compute_key(service: LibraryService, check: LibraryCheck) -> str:
    release, sha256 = _release(service, check)
    digest = hashlib.sha256()
    digest.update(f"flattener {FLATTENER} layout {VERSION}\n{check.root.resolve()}\n{release}\n{sha256}\n".encode())
    for path in (check.config, check.parts, check.subparts, check.primitives, check.low_res, check.high_res):
        digest.update(f"{_stat(path)}\n".encode())
    if check.parts is not None:
        rows = []
        with os.scandir(check.parts) as entries:
            for entry in entries:
                if entry.is_file():
                    info = entry.stat()
                    rows.append(f"{entry.name}:{info.st_size}:{info.st_mtime_ns}")
        rows.sort()
        digest.update("\n".join(rows).encode())
    return digest.hexdigest()


def library_key(service: LibraryService, check: LibraryCheck) -> str:
    root = str(check.root)
    with _lock:
        held = _keys.get(root)
        if held is not None and held[0] is check:
            return held[1]
    key = compute_key(service, check)
    with _lock:
        _keys[root] = (check, key)
    return key
