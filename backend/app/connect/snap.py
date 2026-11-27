from __future__ import annotations

import math
from collections.abc import Iterable, Sequence
from dataclasses import dataclass

from . import ground
from .connector import MATE_DISTANCE, Connector
from .geometry import Box
from .kinds import Mate, Registry, load
from .overlap import body_box
from .shape import PartInfo, Placed
from .spatial import SpatialHash, cell_of, placed_box
from .vec import Pose, Vec3, add, distance, dot, length, round_vec, scale, sub, tidy

REACH = 15.0
CORRECTION_STEP = 0.5
HYSTERESIS = 5.0
BLOCK_MARGIN = 6.0
GROUND_ORDER = math.inf
SEAT_STEP = 0.001


@dataclass(frozen=True, slots=True)
class SnapSettings:
    reach: float = REACH
    step: float = CORRECTION_STEP
    mate_distance: float = MATE_DISTANCE
    strict: bool = True
    ground: bool = True
    hysteresis: float = HYSTERESIS
    slide_step: float = 0.0


@dataclass(frozen=True, slots=True)
class Pair:
    held: int
    key: str | None
    order: float
    index: int
    lattice: tuple[int, int] | None = None

    @property
    def on_ground(self) -> bool:
        return self.key is None

    def rank(self) -> tuple[float, str, int, tuple[int, int]]:
        return (self.order, self.key or "", self.index, self.lattice or (0, 0))

    def as_dict(self) -> dict[str, object]:
        return {
            "held": self.held,
            "placement": self.key,
            "connector": None if self.key is None else self.index,
            "ground": None if self.lattice is None else list(self.lattice),
        }


@dataclass(frozen=True, slots=True)
class Blocked:
    side: str
    key: str
    index: int

    def as_dict(self) -> dict[str, object]:
        return {"side": self.side, "placement": self.key, "connector": self.index}


@dataclass(frozen=True, slots=True)
class Candidate:
    correction: Vec3
    pairs: tuple[Pair, ...]
    blocked: tuple[Blocked, ...]
    rejected: bool

    @property
    def joined(self) -> int:
        return len(self.pairs)

    @property
    def distance(self) -> float:
        return length(self.correction)

    def touches(self, key: str | None) -> bool:
        return key is not None and any(pair.key == key for pair in self.pairs)

    def first(self) -> tuple[float, str, int, tuple[int, int]]:
        return self.pairs[0].rank() if self.pairs else (GROUND_ORDER, "", 0, (0, 0))


@dataclass(frozen=True, slots=True)
class Seat:
    pose: Pose
    correction: Vec3
    pairs: tuple[Pair, ...]
    marks: tuple[Vec3, ...] = ()

    @property
    def joined(self) -> int:
        return len(self.pairs)

    def as_dict(self) -> dict[str, object]:
        return {
            "position": list(self.pose.translation),
            "rotation": list(self.pose.rotation),
            "correction": list(self.correction),
            "joined": [pair.as_dict() for pair in self.pairs],
            "marks": [list(point) for point in self.marks],
        }


def _end(connector: Connector) -> Vec3:
    return add(connector.position, scale(connector.axis, connector.length))


def _segment_box(connector: Connector, margin: float = 0.0) -> Box:
    a, b = connector.position, _end(connector)
    return (
        (min(a[0], b[0]) - margin, min(a[1], b[1]) - margin, min(a[2], b[2]) - margin),
        (max(a[0], b[0]) + margin, max(a[1], b[1]) + margin, max(a[2], b[2]) + margin),
    )


def to_segment(point: Vec3, connector: Connector) -> float:
    t = max(0.0, min(connector.length, dot(sub(point, connector.position), connector.axis)))
    return distance(point, add(connector.position, scale(connector.axis, t)))


class _Index:
    def __init__(self, near: Iterable[Placed], size: float = 20.0, registry: Registry | None = None) -> None:
        self.size = size
        self.placed = list(near)
        self.registry = registry or load()
        self.cells: dict[tuple[int, int, int], list[tuple[Placed, int, Connector]]] = {}
        self.long: list[tuple[Placed, int, Connector]] = []
        self.slots: dict[tuple[str, int], list[tuple[float, float]]] = {}
        for placed in self.placed:
            for index, connector in enumerate(placed.model_connectors):
                if connector.length > 0 and self.registry.spans(connector.kind):
                    self.long.append((placed, index, connector))
                else:
                    self.cells.setdefault(cell_of(connector.position, size), []).append((placed, index, connector))

    def near(self, point: Vec3, radius: float) -> list[tuple[Placed, int, Connector]]:
        found = []
        for item in self.in_box(((point[0] - radius, point[1] - radius, point[2] - radius), (point[0] + radius, point[1] + radius, point[2] + radius))):
            c = item[2]
            gap = to_segment(point, c) if c.length > 0 and self.registry.spans(c.kind) else distance(c.position, point)
            if gap <= radius:
                found.append(item)
        return found

    def around(self, connector: Connector, radius: float) -> list[tuple[Placed, int, Connector]]:
        if connector.length > 0 and self.registry.spans(connector.kind):
            return [item for item in self.in_box(_segment_box(connector, radius)) if to_segment(item[2].position, connector) <= radius]
        return self.near(connector.position, radius)

    def in_box(self, box: Box) -> list[tuple[Placed, int, Connector]]:
        lo, hi = box
        a = cell_of(lo, self.size)
        b = cell_of(hi, self.size)
        found = []
        for i in range(a[0], b[0] + 1):
            for j in range(a[1], b[1] + 1):
                for k in range(a[2], b[2] + 1):
                    for item in self.cells.get((i, j, k), ()):
                        p = item[2].position
                        if lo[0] <= p[0] <= hi[0] and lo[1] <= p[1] <= hi[1] and lo[2] <= p[2] <= hi[2]:
                            found.append(item)
        for item in self.long:
            if _meets(_segment_box(item[2]), box):
                found.append(item)
        found.sort(key=lambda item: (item[0].order, item[0].key, item[1]))
        return found

    def free_at(self, key: str, index: int, found: Mate, margin: float) -> bool:
        if found.at is None:
            return True
        return all(abs(found.at - at) >= found.span + span - margin for at, span in self.slots.get((key, index), ()))

    def occupy(self, registry: Registry, settings: SnapSettings, zone: Box | None = None) -> None:
        self.taken: set[tuple[str, int]] = set()
        self.ground_taken: set[tuple[int, int]] = set()
        if zone is None:
            items = [(placed, j, a) for placed in self.placed for j, a in enumerate(placed.model_connectors)]
        else:
            items = self.in_box(zone)
        for placed, j, a in items:
            for other, _k, b in self.around(a, settings.mate_distance):
                if other.key == placed.key:
                    continue
                found = registry.mate(a, b)
                if found is None or found.residual > settings.mate_distance:
                    continue
                if found.at is not None and a.length > 0 and registry.spans(a.kind):
                    self.slots.setdefault((placed.key, j), []).append((found.at, found.span))
                else:
                    self.taken.add((placed.key, j))
            if registry.pair(a.kind, ground.KIND):
                lattice, b = ground.nearest(a.position)
                found = registry.mate(a, b)
                if found is not None and found.residual <= settings.mate_distance:
                    self.taken.add((placed.key, j))
                    self.ground_taken.add(lattice)
        self.covered: dict[tuple[int, int], bool] = {}

    def ground_free(self, lattice: tuple[int, int]) -> bool:
        if lattice in self.ground_taken:
            return False
        known = self.covered.get(lattice)
        if known is None:
            point = ground.above(lattice)
            known = self.covered[lattice] = any(covers(placed, point) for placed in self.placed)
        return not known


def covers(placed: Placed, point: Vec3) -> bool:
    box = body_box(placed.info)
    if box is None:
        return False
    local = placed.pose.inverse().point(point)
    lo, hi = box
    return all(lo[i] <= local[i] <= hi[i] for i in range(3))


def _grow(box: Box, margin: float) -> Box:
    lo, hi = box
    return ((lo[0] - margin, lo[1] - margin, lo[2] - margin), (hi[0] + margin, hi[1] + margin, hi[2] + margin))


def _meets(a: Box, b: Box) -> bool:
    return all(a[0][i] <= b[1][i] and b[0][i] <= a[1][i] for i in range(3))


def _proposals(
    held: Sequence[Connector], index: _Index, registry: Registry, settings: SnapSettings
) -> dict[Vec3, tuple[tuple[float, str, int, tuple[int, int]], Vec3]]:
    proposals: dict[Vec3, tuple[tuple[float, str, int, tuple[int, int]], Vec3]] = {}

    def propose(d: Vec3, rank: tuple[float, str, int, tuple[int, int]]) -> None:
        key = round_vec(d, settings.step)
        known = proposals.get(key)
        if known is None or rank < known[0]:
            proposals[key] = (rank, d)

    for a in held:
        for placed, j, b in index.around(a, settings.reach):
            if (placed.key, j) in index.taken:
                continue
            found = registry.mate(a, b, settings.slide_step)
            if found is not None and index.free_at(placed.key, j, found, settings.mate_distance):
                propose(found.correction.translation, (placed.order, placed.key, j, (0, 0)))
        if settings.ground and registry.pair(a.kind, ground.KIND):
            for lattice, b in ground.studs_near(a.position, settings.reach):
                if not index.ground_free(lattice):
                    continue
                found = registry.mate(a, b)
                if found is not None:
                    propose(found.correction.translation, (GROUND_ORDER, "", 0, lattice))
    return proposals


def _pairs(moved: Sequence[Connector], index: _Index, registry: Registry, settings: SnapSettings) -> list[Pair]:
    pairs: list[Pair] = []
    for i, a in enumerate(moved):
        for placed, j, b in index.around(a, settings.mate_distance):
            if (placed.key, j) in index.taken:
                continue
            found = registry.mate(a, b)
            if found is not None and found.residual <= settings.mate_distance and index.free_at(placed.key, j, found, settings.mate_distance):
                pairs.append(Pair(i, placed.key, placed.order, j))
        if settings.ground and registry.pair(a.kind, ground.KIND):
            lattice, b = ground.nearest(a.position)
            if not index.ground_free(lattice):
                continue
            found = registry.mate(a, b)
            if found is not None and found.residual <= settings.mate_distance:
                pairs.append(Pair(i, None, GROUND_ORDER, 0, lattice))
    pairs.sort(key=Pair.rank)
    return pairs


def _blocked(
    held: PartInfo,
    pose: Pose,
    moved: Sequence[Connector],
    pairs: Sequence[Pair],
    index: _Index,
    registry: Registry,
) -> list[Blocked]:
    box = placed_box(pose, held.shape.bounds)
    if box is None:
        return []
    zone = _grow(box, BLOCK_MARGIN)
    me = Placed("", -1, pose, held, tuple(moved))
    mated_held = {pair.held for pair in pairs}
    mated_other = {(pair.key, pair.index) for pair in pairs if pair.key is not None}
    found: list[Blocked] = []
    for placed, j, connector in index.in_box(zone):
        if (placed.key, j) in mated_other:
            continue
        kind = registry.get(connector.kind)
        if kind is not None and kind.blocks(connector, me):
            found.append(Blocked("placed", placed.key, j))
    for placed in index.placed:
        other = placed_box(placed.pose, placed.shape.bounds)
        if other is None or not _meets(_grow(other, BLOCK_MARGIN), box):
            continue
        for i, connector in enumerate(moved):
            if i in mated_held:
                continue
            kind = registry.get(connector.kind)
            if kind is not None and kind.blocks(connector, placed):
                found.append(Blocked("held", placed.key, i))
    return found


def candidates(
    held: PartInfo,
    pose: Pose,
    near: Iterable[Placed],
    *,
    registry: Registry | None = None,
    settings: SnapSettings = SnapSettings(),
) -> list[Candidate]:
    registry = registry or load()
    index = _Index(near, registry=registry)
    box = placed_box(pose, held.shape.bounds)
    zone = None if box is None else _grow(box, settings.reach + settings.mate_distance + 0.01)
    index.occupy(registry, settings, zone)
    model = [c.placed(pose) for c in held.connectors]
    found: list[Candidate] = []
    for _rank, d in sorted(_proposals(model, index, registry, settings).values(), key=lambda item: item[0]):
        moved = [c.moved(d) for c in model]
        pairs = _pairs(moved, index, registry, settings)
        if not pairs:
            continue
        blocked = _blocked(held, pose.moved(d), moved, pairs, index, registry)
        found.append(Candidate(d, tuple(pairs), tuple(blocked), settings.strict and bool(blocked)))
    return found


def choose(
    found: Sequence[Candidate],
    *,
    under: str | None = None,
    current: Vec3 | None = None,
    settings: SnapSettings = SnapSettings(),
) -> Candidate | None:
    open_ = [c for c in found if not c.rejected]
    if not open_:
        return None
    ranked = sorted(open_, key=lambda c: (-c.joined, c.distance, 0 if c.touches(under) else 1, c.first()))
    best = ranked[0]
    if current is not None:
        key = round_vec(current, settings.step)
        held = next((c for c in open_ if round_vec(c.correction, settings.step) == key), None)
        if held is not None and held is not best:
            more = best.joined > held.joined
            nearer = best.joined == held.joined and best.distance <= held.distance - settings.hysteresis
            if not more and not nearer:
                return held
    return best


def snap(
    held: PartInfo,
    pose: Pose,
    near: Iterable[Placed],
    *,
    registry: Registry | None = None,
    under: str | None = None,
    current: Pose | None = None,
    settings: SnapSettings = SnapSettings(),
) -> Seat | None:
    if not held.connectors:
        return None
    found = candidates(held, pose, near, registry=registry, settings=settings)
    previous = None
    if current is not None and _same_rotation(current, pose):
        previous = tuple(current.translation[i] - pose.translation[i] for i in range(3))
    chosen = choose(found, under=under, current=previous, settings=settings)  # type: ignore[arg-type]
    if chosen is None:
        return None
    seated = tidy(round_vec(add(pose.translation, chosen.correction), SEAT_STEP), 9)
    final = Pose(pose.rotation, seated)
    marks: list[Vec3] = []
    for pair in chosen.pairs:
        point = final.point(held.connectors[pair.held].position)
        if not any(distance(point, known) < settings.mate_distance for known in marks):
            marks.append(tidy(round_vec(point, SEAT_STEP), 9))
    return Seat(final, sub(seated, pose.translation), chosen.pairs, tuple(marks))


def _same_rotation(a: Pose, b: Pose, tolerance: float = 1e-6) -> bool:
    return all(abs(x - y) <= tolerance for x, y in zip(a.rotation, b.rotation))


def neighbours(
    hash_: SpatialHash, held: PartInfo, pose: Pose, *, reach: float = REACH, exclude: Iterable[str] = ()
) -> list[Placed]:
    box = placed_box(pose, held.shape.bounds)
    if box is None:
        return []
    skip = set(exclude)
    return [p for p in hash_.placements_near(box, reach + BLOCK_MARGIN) if p.key not in skip]
