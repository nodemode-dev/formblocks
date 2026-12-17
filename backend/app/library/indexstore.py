from __future__ import annotations

import hashlib
import json
import os
import time
from pathlib import Path

from .index import PartEntry, PartIndex, Progress, build_index
from .locate import LibraryCheck

FORMAT = 2
FOLDER = ("library", "index")
_FIELDS = ("number", "file", "description", "category", "keywords", "org_type", "qualifiers", "update", "author", "licence", "kind", "moved_to")


def _stat_line(path: Path | None) -> str:
    if path is None:
        return "-"
    try:
        info = path.stat()
    except OSError:
        return "-"
    return f"{info.st_size}:{info.st_mtime_ns}"


def fingerprint(check: LibraryCheck) -> str:
    digest = hashlib.sha256()
    digest.update(f"{FORMAT}\n{check.root.resolve()}\n".encode())
    for folder in (check.config, check.subparts, check.primitives, check.low_res, check.high_res):
        digest.update(f"{_stat_line(folder)}\n".encode())
    for parts in (check.parts, check.own_parts):
        if parts is None:
            continue
        rows = []
        with os.scandir(parts) as entries:
            for entry in entries:
                if entry.is_file():
                    info = entry.stat()
                    rows.append(f"{entry.name}:{info.st_size}:{info.st_mtime_ns}")
        rows.sort()
        digest.update("\n".join(rows).encode())
    return digest.hexdigest()


def index_folder(data_dir: Path) -> Path:
    return Path(data_dir).joinpath(*FOLDER)


def index_path(data_dir: Path, key: str) -> Path:
    return index_folder(data_dir) / f"index-{key[:16]}.json"


def save_index(index: PartIndex, data_dir: Path) -> Path:
    folder = index_folder(data_dir)
    folder.mkdir(parents=True, exist_ok=True)
    target = index_path(data_dir, index.fingerprint)
    record = {
        "format": FORMAT,
        "fingerprint": index.fingerprint,
        "root": index.root,
        "release": index.release,
        "built": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "approved_categories": index.approved,
        "fields": list(_FIELDS),
        "entries": [[getattr(entry, name) for name in _FIELDS] for entry in index.entries()],
    }
    temporary = target.with_suffix(".tmp")
    with open(temporary, "w", encoding="utf-8") as handle:
        json.dump(record, handle, ensure_ascii=False, separators=(",", ":"))
    os.replace(temporary, target)
    for old in folder.glob("index-*.json"):
        if old != target:
            try:
                old.unlink()
            except OSError:
                pass
    return target


def _from_record(record: dict[str, object]) -> PartIndex | None:
    if record.get("format") != FORMAT or record.get("fields") != list(_FIELDS):
        return None
    entries = []
    for row in record.get("entries", []):
        entry = PartEntry(**dict(zip(_FIELDS, row)))
        entry.finish()
        entries.append(entry)
    return PartIndex(entries, release=str(record.get("release", "")), fingerprint=str(record.get("fingerprint", "")), root=str(record.get("root", "")))


def load_index(path: Path) -> PartIndex | None:
    try:
        with open(path, encoding="utf-8") as handle:
            record = json.load(handle)
    except (OSError, ValueError):
        return None
    try:
        return _from_record(record)
    except (TypeError, ValueError):
        return None


def latest_saved(data_dir: Path) -> PartIndex | None:
    folder = index_folder(data_dir)
    if not folder.is_dir():
        return None
    files = sorted(folder.glob("index-*.json"), key=lambda path: path.stat().st_mtime, reverse=True)
    for path in files:
        index = load_index(path)
        if index is not None:
            return index
    return None


def open_index(check: LibraryCheck, data_dir: Path, progress: Progress | None = None) -> tuple[PartIndex, bool]:
    key = fingerprint(check)
    saved = load_index(index_path(data_dir, key))
    if saved is not None and saved.fingerprint == key:
        return saved, False
    built = build_index(check, progress=progress, fingerprint=key)
    save_index(built, data_dir)
    return built, True
