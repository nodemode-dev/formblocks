from __future__ import annotations

import os
from collections.abc import Iterable
from pathlib import Path

from .headers import read_header, release_of
from .locate import LibraryCheck


def newest(updates: Iterable[str]) -> str:
    best = ""
    for update in updates:
        if update and update > best:
            best = update
    return best


def library_files(check: LibraryCheck) -> list[Path]:
    folders = [check.parts, check.subparts, check.primitives, check.low_res, check.high_res, check.own_parts, check.own_primitives]
    files: list[Path] = []
    for folder in folders:
        if folder is None:
            continue
        try:
            with os.scandir(folder) as entries:
                files.extend(Path(entry.path) for entry in entries if entry.is_file() and entry.name.lower().endswith(".dat"))
        except OSError:
            continue
    return files


def release_of_file(path: Path) -> str:
    try:
        return release_of(read_header(path))
    except OSError:
        return ""


def scan_release(paths: Iterable[Path]) -> str:
    return newest(release_of_file(path) for path in paths)
