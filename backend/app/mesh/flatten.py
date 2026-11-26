from __future__ import annotations

import re
import threading

from app.library import LibraryService, Quality

from .cache import MeshCache
from .cachekey import library_key
from .colours import edge_table
from .errors import MeshError
from .finish import finish
from .mesh import PartMesh
from .shared import Stamp, stamp_of
from .sources import Sources, part_file
from .walk import Walk

_pruned: set[tuple[str, str]] = set()
_entry_locks: dict[str, threading.Lock] = {}
_lock = threading.Lock()


def _quality(name: str, quality: Quality | str) -> Quality:
    try:
        return Quality(quality)
    except ValueError:
        choices = ", ".join(q.value for q in Quality)
        raise MeshError(name, f"quality {quality!r} is not one of {choices}") from None


def _entry_lock(path: str) -> threading.Lock:
    with _lock:
        held = _entry_locks.get(path)
        if held is None:
            held = _entry_locks[path] = threading.Lock()
        return held


def _prune_once(cache: MeshCache, key: str) -> None:
    marker = (str(cache.root), key)
    with _lock:
        if marker in _pruned:
            return
        _pruned.add(marker)
    cache.prune(key)


def _walk(service: LibraryService, name: str, chosen: Quality) -> tuple[PartMesh, frozenset[Stamp]]:
    sources = Sources(service, chosen)
    walk = Walk(sources, edge_table(sources.check.config), name)
    piece = walk.flatten()
    reference = re.sub(r"[\\/]+", "/", part_file(name)).lower()
    stamps = walk.stamps
    config = stamp_of(sources.check.config) if sources.check.config is not None else None
    if config is not None:
        stamps = stamps | {config}
    return finish(piece, reference, chosen.value, walk.warnings), stamps


def flatten(service: LibraryService, name: str, quality: Quality | str = Quality.STANDARD) -> PartMesh:
    return _walk(service, name, _quality(name, quality))[0]


def part_mesh(service: LibraryService, name: str, quality: Quality | str = "standard") -> PartMesh:
    chosen = _quality(name, quality)
    check = service.require()
    key = library_key(service, check)
    cache = MeshCache(service.data_dir)
    _prune_once(cache, key)
    path = cache.path(key, part_file(name), chosen.value)
    found = cache.read(path)
    if found is not None:
        return found
    with _entry_lock(str(path)):
        found = cache.read(path)
        if found is not None:
            return found
        mesh, stamps = _walk(service, name, chosen)
        cache.write(path, mesh, stamps)
        return mesh
