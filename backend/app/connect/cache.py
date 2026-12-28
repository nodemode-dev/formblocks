from __future__ import annotations

import hashlib
import json
import os
import re
import threading
from collections import OrderedDict
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from pathlib import Path

from .connector import ConnectorError, from_dict
from .overrides import Overrides
from .shape import PartInfo, PartShape
from .walk import stamp_of

FORMAT = "formblocks-connectors-cache"
VERSION = 3
_SAFE = re.compile(r"[^a-z0-9._-]+")


@dataclass(frozen=True, slots=True)
class Cached:
    info: PartInfo
    visited: Mapping[str, str]
    kinds: Mapping[str, str]
    files: Mapping[str, tuple[str, int, int]]

    def valid(self, overrides: Overrides, kinds: Mapping[str, str], locate: Callable[[str], Path | None]) -> bool:
        if dict(self.kinds) != dict(kinds):
            return False
        for reference, (path, size, changed) in self.files.items():
            now = locate(reference)
            if now is None or str(now) != path or stamp_of(now) != (size, changed):
                return False
        if any(locate(reference) is not None for reference in self.info.missing):
            return False
        for file, digest in self.visited.items():
            entry = overrides.get(file)
            if (entry.digest if entry is not None else "") != digest:
                return False
        return True


def info_to_dict(info: PartInfo) -> dict[str, object]:
    return {
        "name": info.name,
        "description": info.description,
        "release": info.release,
        "missing": list(info.missing),
        "found": info.found,
        "shape": info.shape.as_dict(),
        "connectors": [c.as_dict() for c in info.connectors],
    }


def info_from_dict(record: Mapping[str, object]) -> PartInfo:
    connectors = record.get("connectors")
    shape = record.get("shape")
    if not isinstance(connectors, list) or not isinstance(shape, dict):
        raise ValueError("not a cached part")
    return PartInfo(
        name=str(record["name"]),
        connectors=tuple(from_dict(c) for c in connectors),
        shape=PartShape.from_dict(shape),
        description=str(record.get("description") or ""),
        release=record.get("release") if isinstance(record.get("release"), str) else None,  # type: ignore[arg-type]
        missing=tuple(str(m) for m in record.get("missing") or ()),  # type: ignore[union-attr]
        found=bool(record.get("found", True)),
    )


def safe_name(text: str) -> str:
    cleaned = _SAFE.sub("_", text.lower()).strip("._") or "part"
    if cleaned != text.lower():
        cleaned += "-" + hashlib.sha256(text.encode("utf-8")).hexdigest()[:8]
    return cleaned


class ConnectorCache:
    def __init__(self, folder: Path | None = None, limit: int = 20000) -> None:
        self.folder = folder
        self.limit = limit
        self._memory: OrderedDict[tuple[str, str], Cached] = OrderedDict()
        self._lock = threading.Lock()

    def clear(self) -> None:
        with self._lock:
            self._memory.clear()

    def _path(self, library: str, name: str) -> Path | None:
        if self.folder is None:
            return None
        return self.folder / safe_name(library) / (safe_name(name) + ".json")

    def get(self, library: str, name: str, overrides: Overrides, kinds: Mapping[str, str], locate: Callable[[str], Path | None]) -> PartInfo | None:
        key = (library, name)
        with self._lock:
            found = self._memory.get(key)
            if found is not None:
                self._memory.move_to_end(key)
        if found is None:
            found = self._read(library, name)
            if found is not None:
                self._remember(key, found)
        if found is None or not found.valid(overrides, kinds, locate):
            return None
        return found.info

    def put(self, library: str, info: PartInfo, visited: Mapping[str, str], kinds: Mapping[str, str], files: Mapping[str, tuple[str, int, int]]) -> None:
        cached = Cached(info, dict(visited), dict(kinds), dict(files))
        self._remember((library, info.name), cached)
        self._write(library, cached)

    def _remember(self, key: tuple[str, str], cached: Cached) -> None:
        with self._lock:
            self._memory[key] = cached
            self._memory.move_to_end(key)
            while len(self._memory) > self.limit:
                self._memory.popitem(last=False)

    def _read(self, library: str, name: str) -> Cached | None:
        path = self._path(library, name)
        if path is None:
            return None
        try:
            record = json.loads(path.read_text(encoding="utf-8"))
            if record.get("format") != FORMAT or record.get("version") != VERSION:
                return None
            info = info_from_dict(record["info"])
            if info.name != name:
                return None
            files = {str(k): (str(v[0]), int(v[1]), int(v[2])) for k, v in record["files"].items()}
            return Cached(info, dict(record["visited"]), dict(record["kinds"]), files)
        except (OSError, ValueError, KeyError, TypeError, IndexError, ConnectorError):
            return None

    def _write(self, library: str, cached: Cached) -> None:
        path = self._path(library, cached.info.name)
        if path is None:
            return
        record = {
            "format": FORMAT,
            "version": VERSION,
            "library": library,
            "kinds": dict(cached.kinds),
            "visited": dict(cached.visited),
            "files": {k: list(v) for k, v in cached.files.items()},
            "info": info_to_dict(cached.info),
        }
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            temporary = path.with_name(f"{path.name}.{os.getpid()}.{threading.get_ident()}.tmp")
            temporary.write_text(json.dumps(record, separators=(",", ":")), encoding="utf-8")
            os.replace(temporary, path)
        except OSError:
            return
