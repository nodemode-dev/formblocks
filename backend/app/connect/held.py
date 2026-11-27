from __future__ import annotations

import math
from collections.abc import Iterable
from dataclasses import dataclass

from . import ground
from .connector import MATE_DISTANCE, Connector
from .kinds import Registry, load
from .shape import PartInfo, Placed
from .vec import (
    UP,
    Mat3,
    Pose,
    Vec3,
    add,
    apply,
    distance,
    dot,
    inverse,
    matmul,
    normalise,
    rotation_about,
    scale,
    sub,
    transpose,
)

FACE_DEGREES = 45.0
FACE_COS = math.cos(math.radians(FACE_DEGREES))


@dataclass(frozen=True, slots=True)
class Hit:
    point: Vec3
    normal: Vec3
    key: str | None = None
    distance: float = 0.0

    @property
    def on_ground(self) -> bool:
        return self.key is None


@dataclass(frozen=True, slots=True)
class Held:
    pose: Pose
    anchor: Connector | None
    point: Vec3


def ground_hit(origin: Vec3, direction: Vec3) -> Hit | None:
    if abs(direction[1]) < 1e-12:
        return None
    t = (ground.HEIGHT - origin[1]) / direction[1]
    if t <= 0:
        return None
    normal = UP if origin[1] < ground.HEIGHT else (0.0, 1.0, 0.0)
    return Hit(add(origin, scale(direction, t)), normal, None, t)


def _box_hit(origin: Vec3, direction: Vec3, placed: Placed) -> Hit | None:
    box = placed.shape.bounds
    if box is None:
        return None
    lo, hi = box
    back = placed.pose.inverse()
    o = back.point(origin)
    d = apply(back.rotation, direction)
    near, far, face = -math.inf, math.inf, None
    for axis in range(3):
        if abs(d[axis]) < 1e-12:
            if o[axis] < lo[axis] or o[axis] > hi[axis]:
                return None
            continue
        t1 = (lo[axis] - o[axis]) / d[axis]
        t2 = (hi[axis] - o[axis]) / d[axis]
        sign = -1.0
        if t1 > t2:
            t1, t2, sign = t2, t1, 1.0
        if t1 > near:
            near, face = t1, (axis, sign)
        far = min(far, t2)
        if near > far:
            return None
    if face is None or near <= 0:
        return None
    local = [0.0, 0.0, 0.0]
    local[face[0]] = face[1]
    normal = normalise(apply(transpose(inverse(placed.pose.rotation)), (local[0], local[1], local[2])))
    point = add(origin, scale(direction, near))
    return Hit(point, normal, placed.key, near)


def first_hit(origin: Vec3, direction: Vec3, placements: Iterable[Placed], with_ground: bool = True) -> Hit | None:
    direction = normalise(direction)
    best: Hit | None = None
    for placed in placements:
        found = _box_hit(origin, direction, placed)
        if found is not None and (best is None or found.distance < best.distance):
            best = found
    if best is None and with_ground:
        best = ground_hit(origin, direction)
    return best


def _bottom_centre(info: PartInfo, rotation: Mat3) -> Vec3:
    footprint = info.shape.footprint
    if footprint is not None and dot(apply(rotation, (0.0, 1.0, 0.0)), (0.0, 1.0, 0.0)) > 1 - 1e-9:
        return footprint.centre
    box = info.shape.bounds
    if box is None:
        return (0.0, 0.0, 0.0)
    lo, hi = box
    corners = [(x, y, z) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]
    turned = [apply(rotation, c) for c in corners]
    low = max(t[1] for t in turned)
    cx = (min(t[0] for t in turned) + max(t[0] for t in turned)) / 2
    cz = (min(t[2] for t in turned) + max(t[2] for t in turned)) / 2
    return apply(inverse(rotation), (cx, low, cz))


def anchor(
    info: PartInfo, rotation: Mat3, normal: Vec3, grip: Vec3 | None = None, registry: Registry | None = None
) -> tuple[Connector | None, Vec3]:
    registry = registry or load()
    looks_up = dot(normal, UP) >= FACE_COS
    looks_down = dot(normal, UP) <= -FACE_COS
    centre = _bottom_centre(info, rotation)
    resting = face_kinds(registry)
    if grip is not None:
        gripped = min(info.connectors, key=lambda c: (distance(c.position, grip), c.sort_key()), default=None)
        if gripped is not None and gripped.kind not in resting and distance(gripped.position, grip) <= MATE_DISTANCE:
            return gripped, gripped.position
    if not (looks_up or looks_down):
        others = [c for c in info.connectors if c.kind not in resting]
        if grip is None and others:
            best = min(others, key=lambda c: (distance(c.position, centre), c.sort_key()))
            return best, best.position
        return None, centre
    offered = {ground.KIND}
    if looks_down:
        offered = set(registry.partners(ground.KIND))
    wanted = set()
    for kind in offered:
        wanted.update(registry.partners(kind))
    target = grip if grip is not None else centre
    best: Connector | None = None
    best_distance = math.inf
    for connector in info.connectors:
        if connector.kind not in wanted:
            continue
        if dot(apply(rotation, connector.axis), normal) >= 0:
            continue
        gap = distance(connector.position, target)
        if gap < best_distance - 1e-9:
            best, best_distance = connector, gap
    if best is None:
        return None, centre
    return best, best.position


def raw_pose(
    info: PartInfo, rotation: Mat3, hit: Hit, grip: Vec3 | None = None, registry: Registry | None = None
) -> Held:
    found, point = anchor(info, rotation, hit.normal, grip, registry)
    translation = sub(hit.point, apply(rotation, point))
    return Held(Pose(rotation, translation), found, point)


QUARTER = 90.0


def turn_step(
    held: Held, pose: Pose, partners: Iterable[Connector] = (), registry: Registry | None = None
) -> float | None:
    if held.anchor is None:
        return QUARTER
    registry = registry or load()
    mine = held.anchor.placed(pose)
    for other in partners:
        found = registry.mate(mine, other)
        if found is None or found.residual > MATE_DISTANCE:
            continue
        if found.freedom.motion == "spin":
            return found.freedom.step if found.freedom.step > 0 else QUARTER
        return None
    return QUARTER


def face_kinds(registry: Registry) -> frozenset[str]:
    return frozenset({ground.KIND, *registry.partners(ground.KIND)})


def turn_axis(pose: Pose, held: Held) -> Vec3:
    if held.anchor is None or held.anchor.kind not in face_kinds(load()):
        return (0.0, 1.0, 0.0)
    axis = pose.direction(held.anchor.axis)
    if abs(axis[1]) > 1e-9 and axis[1] < 0:
        axis = scale(axis, -1.0)
    return axis


def turn(pose: Pose, held: Held, quarter_turns: int) -> Pose:
    if quarter_turns % 4 == 0:
        return pose
    pivot = pose.point(held.point)
    spin = rotation_about(turn_axis(pose, held), quarter_turns)
    rotation = matmul(spin, pose.rotation)
    translation = add(apply(spin, sub(pose.translation, pivot)), pivot)
    return Pose(rotation, translation)
