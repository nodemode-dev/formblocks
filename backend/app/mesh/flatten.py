from __future__ import annotations

import re
import threading
import zlib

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
_entry_locks = tuple(threading.Lock() for _ in range(64))
_lock = threading.Lock()


def _checked(name: str, quality: Quality | str) -> Quality:
    if not isinstance(name, str) or not name.strip().strip('"').strip():
        raise MeshError(str(name), "no part name was given")
    try:
        return Quality(quality)
    except ValueError:
        choices = ", ".join(q.value for q in Quality)
        raise MeshError(name, f"quality {quality!r} is not one of {choices}") from None


def _entry_lock(path: str) -> threading.Lock:
    return _entry_locks[zlib.crc32(path.encode("utf-8")) % len(_entry_locks)]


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
    return _walk(service, name, _checked(name, quality))[0]


def part_mesh(service: LibraryService, name: str, quality: Quality | str = "standard") -> PartMesh:
    chosen = _checked(name, quality)
    check = service.require()
    key = library_key(service, check)
    cache = MeshCache(service.cache_dir)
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
