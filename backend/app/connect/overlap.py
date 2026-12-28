from __future__ import annotations

import math
import threading
from collections import OrderedDict
from collections.abc import Iterable, Sequence
from dataclasses import dataclass

from . import solid
from .connector import MATE_DISTANCE, Connector
from .geometry import Box
from .kinds import Registry, load
from .shape import PartInfo, Placed
from .spatial import SpatialHash, placed_box
from .vec import Pose, Vec3, add, column, cross, determinant, dot, length, scale, sub

MARGIN = 0.5
TOLERANCE = 1.0
OVERLAP = "overlap"
NESTED = "nested"


@dataclass(frozen=True, slots=True)
class OverlapSettings:
    enabled: bool = False
    margin: float = MARGIN
    tolerance: float = TOLERANCE
    shapes: bool = True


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
    kind: str = OVERLAP
    volume: float | None = None

    def as_dict(self) -> dict[str, object]:
        out: dict[str, object] = {"a": self.a, "b": self.b, "depth": round(self.depth, 3), "kind": self.kind}
        if self.volume is not None:
            out["volume"] = round(self.volume, 1)
        return out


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


def _shrunk(box: Box | None, margin: float) -> Box | None:
    if box is None:
        return None
    lo, hi = box
    a = [lo[i] + margin if lo[i] + margin <= hi[i] - margin else (lo[i] + hi[i]) / 2 for i in range(3)]
    b = [hi[i] - margin if lo[i] + margin <= hi[i] - margin else (lo[i] + hi[i]) / 2 for i in range(3)]
    return ((a[0], a[1], a[2]), (b[0], b[1], b[2]))


def _bounds_meet(a_info: PartInfo, a_pose: Pose, b_info: PartInfo, b_pose: Pose, margin: float) -> bool:
    a_box = _shrunk(a_info.shape.bounds, margin)
    b_box = _shrunk(b_info.shape.bounds, margin)
    return a_box is not None and b_box is not None and depth(oriented(a_box, a_pose), oriented(b_box, b_pose)) is not None


def _square(pose: Pose) -> bool:
    return all(v in (0.0, 1.0, -1.0) for v in pose.rotation)


def _solid(store: solid.SolidStore | None, info: PartInfo) -> solid.Solid | None:
    if store is None or not info.found:
        return None
    return store.get(info.name)


def _solids_known(settings: OverlapSettings, a: PartInfo, b: PartInfo) -> bool:
    store = solid.current() if settings.shapes else None
    return _solid(store, a) is not None and _solid(store, b) is not None


_MEMO: OrderedDict[tuple, Overlap | None] = OrderedDict()
_JOINED: OrderedDict[tuple, bool] = OrderedDict()
_MEMO_LOCK = threading.Lock()
MEMO_LIMIT = 50_000


def _relative(a_pose: Pose, b_pose: Pose) -> tuple:
    try:
        rel = a_pose.inverse().compose(b_pose)
    except ValueError:
        return (a_pose, b_pose)
    return (round(determinant(a_pose.rotation), 6), *(round(v, 6) + 0.0 for v in (*rel.rotation, *rel.translation)))


def _remember(memo: OrderedDict, key: tuple, value: object) -> None:
    with _MEMO_LOCK:
        memo[key] = value
        while len(memo) > MEMO_LIMIT:
            memo.popitem(last=False)


def measure(a_info: PartInfo, a_pose: Pose, b_info: PartInfo, b_pose: Pose, settings: OverlapSettings = OverlapSettings(enabled=True)) -> Overlap | None:
    store = solid.current() if settings.shapes else None
    shapes = tuple(i.shape if i.description == "submodel" else None for i in (a_info, b_info))
    key = (id(store), a_info.name, a_info.found, b_info.name, b_info.found, shapes, _relative(a_pose, b_pose), settings.margin, settings.tolerance)
    with _MEMO_LOCK:
        if key in _MEMO:
            _MEMO.move_to_end(key)
            return _MEMO[key]
    found = _measure(store, a_info, a_pose, b_info, b_pose, settings)
    _remember(_MEMO, key, found)
    return found


def _measure(store: solid.SolidStore | None, a_info: PartInfo, a_pose: Pose, b_info: PartInfo, b_pose: Pose, settings: OverlapSettings) -> Overlap | None:
    a_solid = _solid(store, a_info)
    b_solid = _solid(store, b_info) if a_solid is not None else None
    if a_solid is None or b_solid is None:
        found = slab_depth(a_info, a_pose, b_info, b_pose, settings.margin)
        return None if found is None else Overlap("", "", found)
    if not _bounds_meet(a_info, a_pose, b_info, b_pose, settings.margin):
        return None
    if b_solid.grid.size < a_solid.grid.size:
        met = solid.meet(b_solid, b_pose, a_solid, a_pose)
    else:
        met = solid.meet(a_solid, a_pose, b_solid, b_pose)
    if met.depth > settings.tolerance:
        return Overlap("", "", met.depth, OVERLAP, met.volume)
    if not _slabs_meet(a_info, a_pose, b_info, b_pose, settings.margin):
        return None
    return Overlap("", "", met.depth, NESTED, met.volume)


def _slabs_meet(a_info: PartInfo, a_pose: Pose, b_info: PartInfo, b_pose: Pose, margin: float) -> bool:
    if not (_square(a_pose) and _square(b_pose)):
        return slab_depth(a_info, a_pose, b_info, b_pose, margin) is not None
    mine = [placed_box(a_pose, slab) for slab in body_slabs(a_info, margin)]
    theirs = [placed_box(b_pose, slab) for slab in body_slabs(b_info, margin)]
    for p in mine:
        for q in theirs:
            if p is not None and q is not None and all(p[0][i] < q[1][i] - 1e-9 and q[0][i] < p[1][i] - 1e-9 for i in range(3)):
                return True
    return False


def overlaps(a_info: PartInfo, a_pose: Pose, b_info: PartInfo, b_pose: Pose, margin: float = MARGIN) -> float | None:
    found = measure(a_info, a_pose, b_info, b_pose, OverlapSettings(enabled=True, margin=margin))
    return found.depth if found is not None and found.kind == OVERLAP else None


def slab_depth(a_info: PartInfo, a_pose: Pose, b_info: PartInfo, b_pose: Pose, margin: float = MARGIN) -> float | None:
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
        if placed.key == key or (placed.key in skip and not _solids_known(settings, held, placed.info)):
            continue
        met = measure(held, pose, placed.info, placed.pose, settings)
        if met is not None and met.kind == OVERLAP:
            found.append(Overlap(key, placed.key, met.depth, OVERLAP, met.volume))
    return found


def joined(a: Placed, b: Placed, registry: Registry | None = None) -> bool:
    registry = registry or load()
    key = (id(registry), a.info.name, hash(a.info.connectors), b.info.name, hash(b.info.connectors), _relative(a.pose, b.pose))
    with _MEMO_LOCK:
        if key in _JOINED:
            _JOINED.move_to_end(key)
            return _JOINED[key]
    found = _joined(a, b, registry)
    _remember(_JOINED, key, found)
    return found


def _to_line(point: Vec3, c: Connector) -> float:
    t = max(0.0, min(c.length, dot(sub(point, c.position), c.axis)))
    return length(sub(point, add(c.position, scale(c.axis, t))))


def _joined(a: Placed, b: Placed, registry: Registry) -> bool:
    limit = MATE_DISTANCE * MATE_DISTANCE
    theirs = [(y, y.position, y.length > 0 and registry.spans(y.kind)) for y in b.model_connectors]
    for x in a.model_connectors:
        px, py, pz = x.position
        long = x.length > 0 and registry.spans(x.kind)
        for y, (qx, qy, qz), along in theirs:
            if along or long:
                if (_to_line(x.position, y) if along else _to_line(y.position, x)) > MATE_DISTANCE:
                    continue
            elif (px - qx) * (px - qx) + (py - qy) * (py - qy) + (pz - qz) * (pz - qz) > limit:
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
    nested: bool = False,
) -> list[Overlap]:
    if not settings.enabled:
        return []
    registry = registry or load()
    wanted = set(only) if only is not None else None
    seen: set[tuple[str, str]] = set()
    found: list[Overlap] = []
    boxes: dict[str, Box | None] = {}

    def box_of(item: Placed) -> Box | None:
        if item.key not in boxes:
            boxes[item.key] = placed_box(item.pose, _shrunk(item.shape.bounds, settings.margin))
        return boxes[item.key]

    for placed in hash_.all():
        if wanted is not None and placed.key not in wanted:
            continue
        box = placed_box(placed.pose, placed.shape.bounds)
        mine = box_of(placed)
        if box is None or mine is None:
            continue
        for other in hash_.placements_near(box):
            if other.key == placed.key:
                continue
            pair = (placed.key, other.key) if (placed.order, placed.key) < (other.order, other.key) else (other.key, placed.key)
            if pair in seen:
                continue
            seen.add(pair)
            theirs = box_of(other)
            if theirs is None or any(mine[0][i] >= theirs[1][i] or theirs[0][i] >= mine[1][i] for i in range(3)):
                continue
            square = _square(placed.pose) and _square(other.pose)
            if not (square or _bounds_meet(placed.info, placed.pose, other.info, other.pose, settings.margin)):
                continue
            met = measure(placed.info, placed.pose, other.info, other.pose, settings)
            if met is None or (met.kind == NESTED and not nested):
                continue
            if joined(placed, other, registry) and (met.kind == NESTED or not _solids_known(settings, placed.info, other.info)):
                continue
            found.append(Overlap(pair[0], pair[1], met.depth, met.kind, met.volume))
    found.sort(key=lambda item: (item.a, item.b))
    return found
