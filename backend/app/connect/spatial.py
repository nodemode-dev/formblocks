from __future__ import annotations

import math
import threading
from collections.abc import Iterable, Iterator

from .connector import Connector
from .geometry import Box
from .shape import Placed
from .vec import Pose, Vec3, distance

CELL = 20.0

Cell = tuple[int, int, int]


def cell_of(point: Vec3, size: float = CELL) -> Cell:
    return (math.floor(point[0] / size), math.floor(point[1] / size), math.floor(point[2] / size))


def placed_box(pose: Pose, box: Box | None) -> Box | None:
    if box is None:
        return None
    lo, hi = box
    corners = [pose.point((x, y, z)) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]
    return (
        (min(c[0] for c in corners), min(c[1] for c in corners), min(c[2] for c in corners)),
        (max(c[0] for c in corners), max(c[1] for c in corners), max(c[2] for c in corners)),
    )


def _cells(box: Box, size: float) -> Iterator[Cell]:
    lo, hi = box
    a = cell_of(lo, size)
    b = cell_of(hi, size)
    for i in range(a[0], b[0] + 1):
        for j in range(a[1], b[1] + 1):
            for k in range(a[2], b[2] + 1):
                yield (i, j, k)


class SpatialHash:
    def __init__(self, size: float = CELL) -> None:
        self.size = size
        self._placed: dict[str, Placed] = {}
        self._connectors: dict[Cell, list[tuple[str, int]]] = {}
        self._boxes: dict[Cell, set[str]] = {}
        self._keys: dict[str, tuple[list[Cell], list[Cell]]] = {}
        self._lock = threading.RLock()

    def __len__(self) -> int:
        return len(self._placed)

    def __contains__(self, key: object) -> bool:
        return key in self._placed

    def get(self, key: str) -> Placed | None:
        return self._placed.get(key)

    def all(self) -> list[Placed]:
        with self._lock:
            return sorted(self._placed.values(), key=lambda p: (p.order, p.key))

    def put(self, placed: Placed) -> None:
        with self._lock:
            self.remove(placed.key)
            connector_cells: list[Cell] = []
            for index, connector in enumerate(placed.model_connectors):
                cell = cell_of(connector.position, self.size)
                self._connectors.setdefault(cell, []).append((placed.key, index))
                connector_cells.append(cell)
            box_cells: list[Cell] = []
            box = placed_box(placed.pose, placed.shape.bounds)
            if box is not None:
                for cell in _cells(box, self.size):
                    self._boxes.setdefault(cell, set()).add(placed.key)
                    box_cells.append(cell)
            self._placed[placed.key] = placed
            self._keys[placed.key] = (connector_cells, box_cells)

    def extend(self, items: Iterable[Placed]) -> None:
        for placed in items:
            self.put(placed)

    def remove(self, key: str) -> None:
        with self._lock:
            known = self._keys.pop(key, None)
            self._placed.pop(key, None)
            if known is None:
                return
            connector_cells, box_cells = known
            for cell in set(connector_cells):
                left = [item for item in self._connectors.get(cell, []) if item[0] != key]
                if left:
                    self._connectors[cell] = left
                else:
                    self._connectors.pop(cell, None)
            for cell in set(box_cells):
                keys = self._boxes.get(cell)
                if keys is not None:
                    keys.discard(key)
                    if not keys:
                        self._boxes.pop(cell, None)

    def connectors_near(self, point: Vec3, radius: float) -> list[tuple[Placed, int, Connector]]:
        lo = (point[0] - radius, point[1] - radius, point[2] - radius)
        hi = (point[0] + radius, point[1] + radius, point[2] + radius)
        found: list[tuple[Placed, int, Connector]] = []
        with self._lock:
            for cell in _cells((lo, hi), self.size):
                for key, index in self._connectors.get(cell, ()):
                    placed = self._placed[key]
                    connector = placed.model_connectors[index]
                    if distance(connector.position, point) <= radius:
                        found.append((placed, index, connector))
        found.sort(key=lambda item: (item[0].order, item[0].key, item[1]))
        return found

    def placements_near(self, box: Box, margin: float = 0.0) -> list[Placed]:
        lo, hi = box
        grown = ((lo[0] - margin, lo[1] - margin, lo[2] - margin), (hi[0] + margin, hi[1] + margin, hi[2] + margin))
        keys: set[str] = set()
        with self._lock:
            for cell in _cells(grown, self.size):
                keys.update(self._boxes.get(cell, ()))
            found = [self._placed[key] for key in keys]
        found.sort(key=lambda p: (p.order, p.key))
        return found
