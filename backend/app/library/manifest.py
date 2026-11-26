from __future__ import annotations

import json
import os
from dataclasses import asdict, dataclass, fields
from pathlib import Path

FILE = ("library", "manifest.json")


@dataclass(slots=True)
class Manifest:
    url: str
    bytes: int
    sha256: str
    last_modified: str = ""
    etag: str = ""
    release: str = ""
    downloaded_at: str = ""
    folder: str = ""
    entries: int = 0

    def as_dict(self) -> dict[str, object]:
        return asdict(self)


def manifest_path(data_dir: Path) -> Path:
    return Path(data_dir).joinpath(*FILE)


def write_manifest(data_dir: Path, manifest: Manifest) -> Path:
    target = manifest_path(data_dir)
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = target.with_suffix(".tmp")
    with open(temporary, "w", encoding="utf-8") as handle:
        json.dump(manifest.as_dict(), handle, indent=2)
        handle.write("\n")
    os.replace(temporary, target)
    return target


def read_manifest(data_dir: Path) -> Manifest | None:
    try:
        with open(manifest_path(data_dir), encoding="utf-8") as handle:
            record = json.load(handle)
    except (OSError, ValueError):
        return None
    known = {field.name for field in fields(Manifest)}
    try:
        return Manifest(**{key: value for key, value in record.items() if key in known})
    except TypeError:
        return None
