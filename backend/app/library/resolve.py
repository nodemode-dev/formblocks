from __future__ import annotations

import os
import threading
from collections.abc import Iterable
from dataclasses import dataclass
from enum import StrEnum
from pathlib import Path

from .locate import LibraryCheck
from .names import is_absolute, normalise_reference, split_reference


class Quality(StrEnum):
    STANDARD = "standard"
    LOW = "low"
    HIGH = "high"


@dataclass(frozen=True, slots=True)
class Resolved:
    reference: str
    origin: str
    path: Path | None = None
    block: str | None = None


class DirectoryCache:
    def __init__(self) -> None:
        self._maps: dict[str, dict[str, str]] = {}
        self._lock = threading.Lock()

    def clear(self) -> None:
        with self._lock:
            self._maps.clear()

    def _names(self, folder: Path) -> dict[str, str]:
        key = str(folder)
        with self._lock:
            known = self._maps.get(key)
        if known is not None:
            return known
        names: dict[str, str] = {}
        try:
            with os.scandir(folder) as entries:
                for entry in entries:
                    names.setdefault(entry.name.lower(), entry.name)
        except OSError:
            names = {}
        with self._lock:
            self._maps[key] = names
        return names

    def find(self, base: Path | None, parts: list[str], allow_parent: bool = False) -> Path | None:
        if base is None or not parts:
            return None
        current = base
        for index, part in enumerate(parts):
            if part == "..":
                if not allow_parent:
                    return None
                current = current.parent
                continue
            actual = self._names(current).get(part.lower())
            if actual is None:
                return None
            current = current / actual
            last = index == len(parts) - 1
            if not last and not current.is_dir():
                return None
        return current if current.is_file() else None


class Resolver:
    def __init__(self, library: LibraryCheck, quality: Quality | str = Quality.STANDARD) -> None:
        self.library = library
        self.quality = Quality(quality)
        self.cache = DirectoryCache()
        self._missing: set[str] = set()
        self._lock = threading.Lock()

    @property
    def cache_tag(self) -> str:
        return self.quality.value

    def _primitive_folders(self, parts: list[str]) -> list[Path | None]:
        folders: list[Path | None] = []
        if len(parts) == 1:
            if self.quality is Quality.LOW:
                folders.append(self.library.low_res)
            elif self.quality is Quality.HIGH:
                folders.append(self.library.high_res)
        folders.append(self.library.primitives)
        return folders

    def _library_lookup(self, parts: list[str]) -> Resolved | None:
        reference = "/".join(parts)
        if ".." in parts:
            return None
        made = self.library.made.path(reference) if self.library.made is not None and len(parts) == 1 else None
        if made is not None:
            return Resolved(reference, "own", made)
        found = self.cache.find(self.library.parts, parts)
        if found is not None:
            return Resolved(reference, "parts", found)
        for folder in self._primitive_folders(parts):
            found = self.cache.find(folder, parts)
            if found is not None:
                return Resolved(reference, "p", found)
        found = self.cache.find(self.library.models, parts)
        if found is not None:
            return Resolved(reference, "models", found)
        found = self.cache.find(self.library.own_parts, parts)
        if found is not None:
            return Resolved(reference, "own", found)
        found = self.cache.find(self.library.own_primitives, parts)
        if found is not None:
            return Resolved(reference, "own", found)
        return None

    def resolve(
        self,
        reference: str,
        *,
        document_blocks: Iterable[str] | None = None,
        model_folder: Path | None = None,
        from_library: bool = False,
    ) -> Resolved | None:
        normal = normalise_reference(reference)
        if not normal:
            return None
        if document_blocks is not None and not from_library:
            for block in document_blocks:
                if normalise_reference(block) == normal:
                    return Resolved(normal, "document", block=block)
        parts = split_reference(reference)
        if not from_library:
            if is_absolute(reference):
                path = Path(reference.strip().strip('"').strip())
                return Resolved(normal, "absolute", path) if path.is_file() else None
            found = self.cache.find(model_folder, parts, allow_parent=True)
            if found is not None:
                return Resolved(normal, "model", found)
        elif is_absolute(reference):
            return None
        return self._library_lookup(parts)

    def report_missing(self, reference: str) -> bool:
        normal = normalise_reference(reference)
        with self._lock:
            if normal in self._missing:
                return False
            self._missing.add(normal)
            return True

    @property
    def missing(self) -> list[str]:
        with self._lock:
            return sorted(self._missing)
