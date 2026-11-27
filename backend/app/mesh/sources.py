from __future__ import annotations

import threading
from pathlib import Path

from app.ldraw import Record, parse_text
from app.library import LibraryCheck, LibraryService, Quality, Resolver

EXTENSIONS = (".dat", ".ldr", ".mpd")

_resolvers: dict[tuple[str, str], tuple[LibraryCheck, Resolver]] = {}
_lock = threading.Lock()


def part_file(name: str) -> str:
    text = name.strip().strip('"').strip()
    return text if text.lower().endswith(EXTENSIONS) else text + ".dat"


def resolver_for(check: LibraryCheck, quality: Quality) -> Resolver:
    key = (str(check.root), quality.value)
    with _lock:
        held = _resolvers.get(key)
        if held is not None and held[0] is check:
            return held[1]
        resolver = Resolver(check, quality)
        _resolvers[key] = (check, resolver)
        return resolver


class Sources:
    def __init__(self, service: LibraryService, quality: Quality) -> None:
        self.check = service.require()
        self.quality = quality
        self.resolver = resolver_for(self.check, quality)

    def find(self, reference: str) -> Path | None:
        found = self.resolver.resolve(reference, from_library=True)
        return found.path if found is not None else None

    @staticmethod
    def read(path: Path) -> list[Record]:
        return parse_text(path.read_bytes())
