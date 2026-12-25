from __future__ import annotations

import hashlib
import threading
from collections.abc import Iterable
from pathlib import Path

from app.library import LibraryCheck, LibraryService, NoLibrary, Resolver
from app.library.names import file_name_of, normalise_reference

from .cache import ConnectorCache
from .connector import Connector
from .derive import Derivation, derive
from .kinds import Registry, load
from .overrides import DEFAULT_PATH, EMPTY, Overrides, OverridesError
from .overrides import load as load_overrides
from .shadow import ShadowLibrary
from .shape import PartInfo, Placed
from .vec import Pose
from .walk import FileSource, Walker

CACHE_FOLDER = ("cache", "connectors")


def part_reference(part: str) -> str:
    return normalise_reference(file_name_of(part))


def _stat(path: Path | None) -> str:
    if path is None:
        return "-"
    try:
        info = path.stat()
    except OSError:
        return "-"
    return f"{info.st_size}:{info.st_mtime_ns}"


class ConnectService:
    def __init__(
        self,
        library: LibraryService,
        data_dir: Path | None = None,
        overrides_path: Path | str = DEFAULT_PATH,
        registry: Registry | None = None,
    ) -> None:
        self.library = library
        self.registry = registry or load()
        self.overrides_path = Path(overrides_path)
        self.cache = ConnectorCache(Path(data_dir).joinpath(*CACHE_FOLDER) if data_dir is not None else None)
        self._lock = threading.RLock()
        self._overrides: Overrides | None = None
        self._overrides_error: str | None = None
        self._overrides_stamp = ""
        self._resolver: Resolver | None = None
        self._walker: Walker | None = None
        self._key: str | None = None
        self._generation = 0
        self.shadow: ShadowLibrary | None = None

    def overrides(self) -> Overrides:
        stamp = _stat(self.overrides_path)
        with self._lock:
            if self._overrides is None or stamp != self._overrides_stamp:
                try:
                    self._overrides = load_overrides(self.overrides_path)
                    self._overrides_error = None
                except OverridesError as error:
                    self._overrides = EMPTY
                    self._overrides_error = str(error)
                self._overrides_stamp = stamp
            return self._overrides

    @property
    def overrides_error(self) -> str | None:
        self.overrides()
        return self._overrides_error

    def reload_overrides(self) -> Overrides:
        with self._lock:
            self._overrides = None
        return self.overrides()

    def _lookup(self, file: str):  # type: ignore[no-untyped-def]
        current = self._overrides
        return None if current is None else current.get(file)

    def status(self) -> dict[str, object]:
        overrides = self.overrides()
        try:
            key: str | None = self.library_key()
        except NoLibrary:
            key = None
        return {
            "kinds": self.registry.versions(),
            "pairs": {name: sorted(self.registry.partners(name)) for name in self.registry.names()},
            "overrides": {
                "path": str(self.overrides_path),
                "entries": len(overrides),
                "error": self._overrides_error,
            },
            "library_key": key,
            "cache": None if self.cache.folder is None else str(self.cache.folder),
        }

    def _library_key(self, check: LibraryCheck, resolver: Resolver) -> str:
        manifest = self.library.manifest()
        if manifest is not None and manifest.sha256 and Path(manifest.folder) == check.root:
            base = f"{manifest.release or 'unknown'}-{manifest.sha256[:16]}"
        else:
            stamp = "\n".join(
                [str(check.root.resolve()), _stat(check.config), _stat(check.parts), _stat(check.subparts), _stat(check.primitives)]
            )
            base = f"folder-{hashlib.sha256(stamp.encode('utf-8')).hexdigest()[:16]}"
        return f"{base}-{resolver.cache_tag}"

    def walker(self) -> tuple[Walker, str]:
        resolver = self.library.resolver()
        with self._lock:
            if self._walker is None or self._resolver is not resolver:

                def locate(reference: str) -> Path | None:
                    found = resolver.resolve(reference, from_library=True)
                    return found.path if found is not None else None

                self._resolver = resolver
                self._walker = Walker(FileSource(locate), self.registry, self._lookup)
                self._key = self._library_key(resolver.library, resolver)
                self._generation += 1
            assert self._key is not None
            return self._walker, self._key

    def library_key(self) -> str:
        key = f"{self.walker()[1]}-{self._generation}"
        return key if self.shadow is None else f"{key}-shadow-{self.shadow.stamp}"

    def use_shadow(self, shadow: ShadowLibrary | None) -> None:
        with self._lock:
            self.shadow = shadow

    def derive(self, part: str) -> Derivation:
        walker, _ = self.walker()
        return derive(walker, self.registry, part_reference(part), self.overrides(), self.shadow)

    def info(self, part: str) -> PartInfo:
        walker, key = self.walker()
        reference = part_reference(part)
        overrides = self.overrides()
        versions = self.registry.versions()
        shadow = self.shadow if self.shadow is not None and self.shadow.covers(reference) else None
        if shadow is not None:
            key = f"{key}-shadow-{shadow.stamp}"
        found = self.cache.get(key, reference, overrides, versions, walker.source.locate)
        if found is not None:
            return found
        derivation = derive(walker, self.registry, reference, overrides, shadow)
        if derivation.info.found:
            self.cache.put(key, derivation.info, derivation.visited, versions, derivation.files)
        return derivation.info

    def connectors(self, part: str) -> list[Connector]:
        return list(self.info(part).connectors)

    def placed(self, key: str, order: int, part: str, pose: Pose) -> Placed:
        return Placed.of(key, order, pose, self.info(part))

    def placements(self, items: Iterable[tuple[str, str, Pose]]) -> list[Placed]:
        return [self.placed(key, order, part, pose) for order, (key, part, pose) in enumerate(items)]
