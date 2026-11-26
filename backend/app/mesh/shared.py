from __future__ import annotations

import os
import threading
from collections import OrderedDict
from dataclasses import dataclass
from pathlib import Path

from .piece import Piece

LIMIT = 4000

Stamp = tuple[str, int, int]


def stamp_of(path: Path | str) -> Stamp | None:
    try:
        info = os.stat(path)
    except OSError:
        return None
    return (str(path), info.st_size, info.st_mtime_ns)


def still_valid(stamps: frozenset[Stamp]) -> bool:
    return all(stamp_of(stamp[0]) == stamp for stamp in stamps)


@dataclass(frozen=True, slots=True)
class Shared:
    piece: Piece
    warnings: tuple[str, ...]
    stamps: frozenset[Stamp]


class SharedPieces:
    def __init__(self, limit: int = LIMIT) -> None:
        self.limit = limit
        self._pieces: OrderedDict[tuple[str, str], Shared] = OrderedDict()
        self._lock = threading.Lock()

    def get(self, quality: str, path: Path) -> Shared | None:
        key = (quality, str(path))
        with self._lock:
            held = self._pieces.get(key)
        if held is None:
            return None
        if not still_valid(held.stamps):
            with self._lock:
                if self._pieces.get(key) is held:
                    del self._pieces[key]
            return None
        with self._lock:
            if key in self._pieces:
                self._pieces.move_to_end(key)
        return held

    def put(self, quality: str, path: Path, shared: Shared) -> None:
        key = (quality, str(path))
        with self._lock:
            self._pieces[key] = shared
            self._pieces.move_to_end(key)
            while len(self._pieces) > self.limit:
                self._pieces.popitem(last=False)

    def clear(self) -> None:
        with self._lock:
            self._pieces.clear()

    def __len__(self) -> int:
        with self._lock:
            return len(self._pieces)


primitives = SharedPieces()
