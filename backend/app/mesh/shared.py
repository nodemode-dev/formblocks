from __future__ import annotations

import os
import threading
from collections import OrderedDict
from dataclasses import dataclass
from pathlib import Path

from .piece import Piece

BUDGET = 64 * 1024 * 1024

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
    def __init__(self, budget: int = BUDGET) -> None:
        self.budget = budget
        self.bytes = 0
        self._pieces: OrderedDict[tuple[str, str], Shared] = OrderedDict()
        self._lock = threading.Lock()

    def _drop(self, key: tuple[str, str]) -> None:
        self.bytes -= self._pieces.pop(key).piece.nbytes

    def get(self, quality: str, path: Path) -> Shared | None:
        key = (quality, str(path))
        with self._lock:
            held = self._pieces.get(key)
        if held is None:
            return None
        if not still_valid(held.stamps):
            with self._lock:
                if self._pieces.get(key) is held:
                    self._drop(key)
            return None
        with self._lock:
            if key in self._pieces:
                self._pieces.move_to_end(key)
        return held

    def put(self, quality: str, path: Path, shared: Shared) -> None:
        key = (quality, str(path))
        size = shared.piece.nbytes
        if size > self.budget // 8:
            return
        with self._lock:
            if key in self._pieces:
                self._drop(key)
            self._pieces[key] = shared
            self.bytes += size
            while self.bytes > self.budget:
                self._drop(next(iter(self._pieces)))

    def clear(self) -> None:
        with self._lock:
            self._pieces.clear()
            self.bytes = 0

    def __len__(self) -> int:
        with self._lock:
            return len(self._pieces)


primitives = SharedPieces()
