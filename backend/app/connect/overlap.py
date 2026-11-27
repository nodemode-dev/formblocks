from __future__ import annotations

import math
from collections.abc import Iterable, Sequence
from dataclasses import dataclass

from .connector import MATE_DISTANCE
from .geometry import Box
from .kinds import Registry, load
from .shape import PartInfo, Placed
from .spatial import SpatialHash, placed_box
from .vec import Pose, Vec3, column, cross, distance, dot, length, scale, sub

MARGIN = 0.5


@dataclass(frozen=True, slots=True)
class OverlapSettings:
    enabled: bool = False
    margin: float = MARGIN


@dataclass(frozen=True, slots=True)
class Oriented:
    centre: Vec3
    axes: tuple[Vec3, Vec3, Vec3]
    half: tuple[float, float, float]


@dataclass(frozen=True, slots=True)
class Overlap:
    a: str
    b: str
    depth: float

    def as_dict(self) -> dict[str, object]:
        return {"a": self.a, "b": self.b, "depth": round(self.depth, 3)}


def body_box(info: PartInfo, margin: float = MARGIN) -> Box | None:
    box = info.shape.body
    if box is None:
        return None
    lo, hi = box
    shrunk_lo = []
    shrunk_hi = []
    for i in range(3):
        a, b = lo[i] + margin, hi[i] - margin
        if a > b:
            a = b = (lo[i] + hi[i]) / 2
        shrunk_lo.append(a)
        shrunk_hi.append(b)
    return ((shrunk_lo[0], shrunk_lo[1], shrunk_lo[2]), (shrunk_hi[0], shrunk_hi[1], shrunk_hi[2]))


def oriented(box: Box, pose: Pose) -> Oriented:
    lo, hi = box
    centre = pose.point(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2))
    axes: list[Vec3] = []
    half: list[float] = []
    for i in range(3):
        col = column(pose.rotation, i)
        n = length(col)
        axes.append(scale(col, 1.0 / n) if n > 1e-12 else (0.0, 0.0, 0.0))
        half.append((hi[i] - lo[i]) / 2 * n)
    return Oriented(centre, (axes[0], axes[1], axes[2]), (half[0], half[1], half[2]))


def depth(a: Oriented, b: Oriented) -> float | None:
    gap = sub(b.centre, a.centre)
    tests: list[Vec3] = [*a.axes, *b.axes]
    for u in a.axes:
        for v in b.axes:
            tests.append(cross(u, v))
    least = math.inf
    for axis in tests:
        n = length(axis)
        if n < 1e-9:
            continue
        unit = scale(axis, 1.0 / n)
        ra = sum(a.half[i] * abs(dot(a.axes[i], unit)) for i in range(3))
        rb = sum(b.half[i] * abs(dot(b.axes[i], unit)) for i in range(3))
        overlap = ra + rb - abs(dot(gap, unit))
        if overlap <= 1e-9:
            return None
        least = min(least, overlap)
    return least if least < math.inf else None


def body_slabs(info: PartInfo, margin: float = MARGIN) -> tuple[Box, ...]:
    whole = body_box(info, margin)
    slabs = info.shape.slabs
    if whole is None or len(slabs) < 2:
        return () if whole is None else (whole,)
    top, bottom = whole[0][1], whole[1][1]
    shrunk = []
    for lo, hi in slabs:
        low = max(lo[1], top)
        high = min(hi[1], bottom)
        if low > high:
            continue
        x0, x1 = lo[0] + margin, hi[0] - margin
        z0, z1 = lo[2] + margin, hi[2] - margin
        if x0 > x1:
            x0 = x1 = (lo[0] + hi[0]) / 2
        if z0 > z1:
            z0 = z1 = (lo[2] + hi[2]) / 2
        shrunk.append(((x0, low, z0), (x1, high, z1)))
    return tuple(shrunk) or (whole,)


def overlaps(a_info: PartInfo, a_pose: Pose, b_info: PartInfo, b_pose: Pose, margin: float = MARGIN) -> float | None:
    a_box = body_box(a_info, margin)
    b_box = body_box(b_info, margin)
    if a_box is None or b_box is None:
        return None
    if depth(oriented(a_box, a_pose), oriented(b_box, b_pose)) is None:
        return None
    worst: float | None = None
    b_parts = [oriented(slab, b_pose) for slab in body_slabs(b_info, margin)]
    for slab in body_slabs(a_info, margin):
        mine = oriented(slab, a_pose)
        for theirs in b_parts:
            found = depth(mine, theirs)
            if found is not None and (worst is None or found > worst):
                worst = found
    return worst


def check(
    held: PartInfo,
    pose: Pose,
    near: Iterable[Placed],
    settings: OverlapSettings = OverlapSettings(),
    joined: Iterable[str] = (),
    key: str = "",
) -> list[Overlap]:
    if not settings.enabled:
        return []
    skip = set(joined)
    found = []
    for placed in near:
        if placed.key in skip or placed.key == key:
            continue
        found_depth = overlaps(held, pose, placed.info, placed.pose, settings.margin)
        if found_depth is not None:
            found.append(Overlap(key, placed.key, found_depth))
    return found


def joined(a: Placed, b: Placed, registry: Registry | None = None) -> bool:
    registry = registry or load()
    for x in a.model_connectors:
        for y in b.model_connectors:
            if distance(x.position, y.position) > MATE_DISTANCE:
                continue
            found = registry.mate(x, y)
            if found is not None and found.residual <= MATE_DISTANCE:
                return True
    return False


def check_model(
    hash_: SpatialHash,
    settings: OverlapSettings = OverlapSettings(),
    only: Sequence[str] | None = None,
    registry: Registry | None = None,
) -> list[Overlap]:
    if not settings.enabled:
        return []
    registry = registry or load()
    wanted = set(only) if only is not None else None
    seen: set[tuple[str, str]] = set()
    found: list[Overlap] = []
    for placed in hash_.all():
        if wanted is not None and placed.key not in wanted:
            continue
        box = placed_box(placed.pose, placed.shape.body)
        if box is None:
            continue
        for other in hash_.placements_near(box):
            if other.key == placed.key:
                continue
            pair = (placed.key, other.key) if (placed.order, placed.key) < (other.order, other.key) else (other.key, placed.key)
            if pair in seen:
                continue
            seen.add(pair)
            value = overlaps(placed.info, placed.pose, other.info, other.pose, settings.margin)
            if value is None or joined(placed, other, registry):
                continue
            found.append(Overlap(pair[0], pair[1], value))
    found.sort(key=lambda item: (item.a, item.b))
    return found
