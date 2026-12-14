from __future__ import annotations

import math
from collections.abc import Iterable
from dataclasses import dataclass, field, replace

from .grid import DEFAULT, GridStep, grid_snap, step_of
from .held import FACE_COS, Held, Hit, raw_pose, turning
from .kinds import Registry, load
from .overlap import Overlap, OverlapSettings, check
from .shape import PartInfo, Placed
from .snap import Seat, SnapSettings, neighbours, snap
from .spatial import SpatialHash
from .support import levels
from .vec import UP, Mat3, Pose, Vec3, apply, column, cross, distance, dot, length, matmul, normalise, sub


SEAT_ON_TRIES = 16
RESTING = OverlapSettings(enabled=True)
SQUARE_DEGREES = 12.0
SQUARE_COS = math.cos(math.radians(SQUARE_DEGREES))
WORLD_AXES: tuple[Vec3, ...] = ((0.0, 1.0, 0.0), (1.0, 0.0, 0.0), (0.0, 0.0, 1.0))


def _align(rotation: Mat3, world: Vec3) -> Mat3:
    best = max(range(3), key=lambda i: abs(dot(column(rotation, i), world)))
    found = column(rotation, best)
    along = dot(found, world)
    if abs(along) < SQUARE_COS or abs(along) > 1.0 - 1e-12:
        return rotation
    target = world if along > 0 else (-world[0], -world[1], -world[2])
    axis = cross(found, target)
    return matmul(turning(normalise(axis), math.degrees(math.atan2(length(axis), abs(along)))), rotation)


def square_up(rotation: Mat3) -> list[Mat3]:
    upright = _align(rotation, WORLD_AXES[0])
    square = upright
    for world in WORLD_AXES[1:]:
        square = _align(square, world)
    found: list[Mat3] = []
    for candidate in (upright, square):
        tidied = tuple(round(v, 9) + 0.0 for v in candidate)
        if tidied != tuple(rotation) and tidied not in found:
            found.append(tidied)  # type: ignore[arg-type]
    return found


@dataclass(frozen=True, slots=True)
class Fit:
    pose: Pose | None
    seat: Seat | None
    held: Held | None
    overlaps: tuple[Overlap, ...] = ()
    blocked: bool = False

    @property
    def seated(self) -> bool:
        return self.seat is not None and not self.blocked

    def as_dict(self) -> dict[str, object]:
        return {
            "position": None if self.pose is None else list(self.pose.translation),
            "rotation": None if self.pose is None else list(self.pose.rotation),
            "seated": self.seated,
            "joined": [] if self.seat is None else [pair.as_dict() for pair in self.seat.pairs],
            "marks": [] if self.seat is None else [list(point) for point in self.seat.marks],
            "blocked": self.blocked,
            "overlaps": [item.as_dict() for item in self.overlaps],
        }


@dataclass(frozen=True, slots=True)
class FitOptions:
    snap: bool = True
    step: GridStep | str = DEFAULT
    overlap: OverlapSettings = field(default_factory=OverlapSettings)
    settings: SnapSettings = field(default_factory=SnapSettings)
    rest: bool = True


def settle(
    info: PartInfo,
    pose: Pose,
    hash_: SpatialHash,
    *,
    options: FitOptions = FitOptions(),
    under: str | None = None,
    current: Pose | None = None,
    last_free: Pose | None = None,
    exclude: Iterable[str] = (),
    held: Held | None = None,
    registry: Registry | None = None,
) -> Fit:
    skip = list(exclude)
    near = neighbours(hash_, info, pose, reach=options.settings.reach, exclude=skip)
    seat = None
    if options.snap and info.connectors:
        snapping = options.settings
        if snapping.slide_step <= 0:
            snapping = replace(snapping, slide_step=step_of(options.step).across or 1.0)
        seat = snap(info, pose, near, registry=registry, under=under, current=current, settings=snapping)
        for squared in ([] if seat is not None else square_up(pose.rotation)):
            seat = snap(info, Pose(squared, pose.translation), near, registry=registry, under=under, current=current, settings=snapping)
            if seat is not None:
                break
    placed = seat.pose if seat is not None else grid_snap(info, pose, options.step)
    if not options.overlap.enabled:
        return Fit(placed, seat, held)
    joined = [] if seat is None else [pair.key for pair in seat.pairs if pair.key is not None]
    around = neighbours(hash_, info, placed, reach=0.0, exclude=skip)
    found = tuple(check(info, placed, around, options.overlap, joined))
    if found:
        return Fit(last_free, None, held, found, True)
    return Fit(placed, seat, held)


def fit(
    info: PartInfo,
    rotation: Mat3,
    hit: Hit | None,
    hash_: SpatialHash,
    *,
    options: FitOptions = FitOptions(),
    grip: Vec3 | None = None,
    current: Pose | None = None,
    last_free: Pose | None = None,
    exclude: Iterable[str] = (),
    registry: Registry | None = None,
) -> Fit:
    if hit is None:
        return Fit(current if current is not None else last_free, None, None)
    skip = list(exclude)
    held = raw_pose(info, rotation, hit, grip, registry)
    found = settle(
        info,
        held.pose,
        hash_,
        options=options,
        under=hit.key,
        current=current,
        last_free=last_free,
        exclude=skip,
        held=held,
        registry=registry,
    )
    if not options.rest or dot(hit.normal, UP) <= -FACE_COS or _clear(info, found, hash_, skip):
        return found
    for level in levels(info, held.pose, hash_, skip):
        lifted = raw_pose(info, rotation, Hit((hit.point[0], level.y, hit.point[2]), UP, level.key, hit.distance), grip, registry)
        tried = settle(
            info,
            lifted.pose,
            hash_,
            options=options,
            under=level.key,
            current=current,
            last_free=last_free,
            exclude=skip,
            held=lifted,
            registry=registry,
        )
        if _clear(info, tried, hash_, skip):
            return tried
    return found


def _clear(info: PartInfo, found: Fit, hash_: SpatialHash, exclude: list[str]) -> bool:
    if found.blocked or found.pose is None:
        return False
    joined = [] if found.seat is None else [pair.key for pair in found.seat.pairs if pair.key is not None]
    around = neighbours(hash_, info, found.pose, reach=0.0, exclude=exclude)
    return not check(info, found.pose, around, RESTING, joined)


def seat_on(
    info: PartInfo,
    rotation: Mat3,
    target: Placed,
    hash_: SpatialHash,
    *,
    options: FitOptions = FitOptions(),
    registry: Registry | None = None,
) -> Fit | None:
    registry = registry or load()
    footprint = info.shape.footprint
    centre = footprint.centre if footprint is not None else (0.0, 0.0, 0.0)
    middle = _middle(target)
    best: Fit | None = None
    tried_after = 0
    ordered = sorted(
        enumerate(target.model_connectors),
        key=lambda item: (0 if dot(item[1].axis, UP) >= FACE_COS else 1, round(distance(item[1].position, middle), 3), item[0]),
    )
    for _index, b in ordered:
        if best is not None and (dot(b.axis, UP) < FACE_COS or tried_after >= SEAT_ON_TRIES):
            break
        compatible = [a for a in info.connectors if registry.pair(a.kind, b.kind)]
        if not compatible:
            continue
        anchor = min(compatible, key=lambda a: (distance(a.position, centre), a.sort_key()))
        pose = Pose(rotation, sub(b.position, apply(rotation, anchor.position)))
        found = settle(info, pose, hash_, options=options, under=target.key, registry=registry)
        if best is not None:
            tried_after += 1
        if not found.seated or found.seat is None or not any(p.key == target.key for p in found.seat.pairs):
            continue
        if best is None or best.seat is None or found.seat.joined > best.seat.joined:
            best = found
    return best


def _middle(target: Placed) -> Vec3:
    box = target.shape.bounds
    if box is None:
        return target.pose.translation
    lo, hi = box
    return target.pose.point(((lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2))
