from __future__ import annotations

import hashlib
import os
import re
import shutil
import tempfile
import time
from pathlib import Path

from .codec import LayoutError
from .mesh import PartMesh
from .shared import Stamp, still_valid

FOLDER = "meshes"
SUFFIX = ".fbm"
TEMP_PREFIX = ".writing-"
STALE_SECONDS = 3600
SOURCES_SUFFIX = ".sources"

_UNSAFE = re.compile(r"[^a-z0-9_.-]+")


def entry_name(reference: str) -> str:
    normal = re.sub(r"[\\/]+", "/", reference.strip().strip('"').strip()).lower()
    safe = _UNSAFE.sub("_", normal)[:64].strip("._") or "part"
    digest = hashlib.sha256(normal.encode("utf-8")).hexdigest()[:12]
    return f"{safe}-{digest}{SUFFIX}"


class MeshCache:
    def __init__(self, data_dir: Path) -> None:
        self.root = Path(data_dir) / FOLDER

    def folder(self, key: str) -> Path:
        return self.root / key[:24]

    def path(self, key: str, reference: str, quality: str) -> Path:
        return self.folder(key) / quality / entry_name(reference)

    @staticmethod
    def sources_of(path: Path) -> Path:
        return path.with_name(path.name + SOURCES_SUFFIX)

    def _current(self, path: Path) -> bool:
        try:
            text = self.sources_of(path).read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            return False
        stamps = set()
        for line in text.splitlines():
            size, _, rest = line.partition("\t")
            mtime, _, name = rest.partition("\t")
            if not (size.isdigit() and mtime.isdigit() and name):
                return False
            stamps.add((name, int(size), int(mtime)))
        return bool(stamps) and still_valid(frozenset(stamps))

    def read(self, path: Path) -> PartMesh | None:
        if not self._current(path):
            return None
        try:
            data = path.read_bytes()
        except OSError:
            return None
        try:
            return PartMesh.from_bytes(data)
        except (LayoutError, ValueError, UnicodeDecodeError):
            try:
                path.unlink()
            except OSError:
                pass
            return None

    def write(self, path: Path, mesh: PartMesh, stamps: frozenset[Stamp]) -> bool:
        listing = "".join(f"{size}\t{mtime}\t{name}\n" for name, size, mtime in sorted(stamps))
        return self._store(self.sources_of(path), listing.encode("utf-8")) and self._store(path, mesh.to_bytes())

    def _store(self, path: Path, data: bytes) -> bool:
        temp: str | None = None
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            handle, temp = tempfile.mkstemp(prefix=TEMP_PREFIX, suffix=SUFFIX, dir=path.parent)
            with os.fdopen(handle, "wb") as out:
                out.write(data)
                out.flush()
                os.fsync(out.fileno())
            os.replace(temp, path)
            temp = None
            return True
        except OSError:
            return False
        finally:
            if temp is not None:
                try:
                    os.unlink(temp)
                except OSError:
                    pass

    def prune(self, key: str) -> list[str]:
        keep = self.folder(key).name
        dropped: list[str] = []
        try:
            children = list(self.root.iterdir())
        except OSError:
            return dropped
        for child in children:
            if child.name == keep or not child.is_dir():
                continue
            shutil.rmtree(child, ignore_errors=True)
            dropped.append(child.name)
        cutoff = time.time() - STALE_SECONDS
        for leftover in self.folder(key).glob(f"*/{TEMP_PREFIX}*"):
            try:
                if leftover.stat().st_mtime < cutoff:
                    leftover.unlink()
            except OSError:
                pass
        return dropped
