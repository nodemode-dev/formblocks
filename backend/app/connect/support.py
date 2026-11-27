from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass

from .geometry import Box
from .overlap import MARGIN, body_slabs
from .shape import PartInfo, Placed
from .spatial import SpatialHash, placed_box
from .vec import Pose

COLUMN = 960.0
LEVELS = 6
SAME = 0.5


@dataclass(frozen=True, slots=True)
class Level:
    y: float
    key: str


def _xz_meet(a: Box, b: Box, margin: float) -> bool:
    return a[0][0] < b[1][0] - margin and b[0][0] < a[1][0] - margin and a[0][2] < b[1][2] - margin and b[0][2] < a[1][2] - margin


def _slab_boxes(placed: Placed) -> list[Box]:
    found = []
    for slab in body_slabs(placed.info, 0.0):
        box = placed_box(placed.pose, slab)
        if box is not None:
            found.append(box)
    return found


def levels(info: PartInfo, pose: Pose, hash_: SpatialHash, exclude: Iterable[str] = (), limit: int = LEVELS) -> list[Level]:
    box = placed_box(pose, info.shape.bounds)
    if box is None:
        return []
    bottom = box[1][1]
    column = ((box[0][0], bottom - COLUMN, box[0][2]), (box[1][0], bottom + SAME, box[1][2]))
    skip = set(exclude)
    tops: dict[float, Level] = {}
    for placed in hash_.placements_near(column):
        if placed.key in skip:
            continue
        for slab in _slab_boxes(placed):
            top = slab[0][1]
            if top >= bottom - SAME or not _xz_meet(slab, column, MARGIN):
                continue
            known = next((y for y in tops if abs(y - top) <= SAME), None)
            if known is None:
                tops[top] = Level(top, placed.key)
    ordered = sorted(tops.values(), key=lambda level: -level.y)
    return ordered[:limit]
