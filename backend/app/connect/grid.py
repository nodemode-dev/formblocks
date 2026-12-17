from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum

from .shape import PartInfo
from .vec import Pose, Vec3, apply, round_to, tidy


class GridStep(StrEnum):
    STUD = "stud"
    PLATE = "plate"
    QUARTER = "quarter"
    FINE = "fine"
    FREE = "free"


@dataclass(frozen=True, slots=True)
class Step:
    across: float
    up: float


STEPS: dict[GridStep, Step] = {
    GridStep.STUD: Step(20.0, 8.0),
    GridStep.PLATE: Step(10.0, 8.0),
    GridStep.QUARTER: Step(5.0, 4.0),
    GridStep.FINE: Step(1.0, 1.0),
    GridStep.FREE: Step(0.0, 0.0),
}
DEFAULT = GridStep.STUD
HALF_PITCH = STEPS[GridStep.STUD].across / 2
BODY_KIND = "anti_stud"
BODY_SOURCE = "grid"


def step_of(step: GridStep | str) -> Step:
    return STEPS[GridStep(step)]


def _upright(pose: Pose) -> bool:
    x, y, z = apply(pose.rotation, (0.0, 1.0, 0.0))
    return abs(x) < 1e-9 and abs(z) < 1e-9 and y > 1 - 1e-9


def _corners(lo: Vec3, hi: Vec3) -> list[Vec3]:
    return [(x, y, z) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]


def _body_cell(info: PartInfo) -> Vec3 | None:
    for connector in info.connectors:
        if connector.kind == BODY_KIND and connector.source == BODY_SOURCE:
            return connector.position
    return None


def reference_point(info: PartInfo, pose: Pose) -> Vec3 | None:
    shape = info.shape
    footprint = shape.footprint
    if footprint is not None and shape.cells is not None and _upright(pose):
        turned = [apply(pose.rotation, (x, footprint.bottom, z)) for x in (footprint.x0, footprint.x1) for z in (footprint.z0, footprint.z1)]
        return (min(p[0] for p in turned), turned[0][1], min(p[2] for p in turned))
    body = _body_cell(info)
    if footprint is not None and body is not None and _upright(pose):
        x, _y, z = apply(pose.rotation, body)
        return (x - HALF_PITCH, footprint.bottom, z - HALF_PITCH)
    if shape.bounds is None:
        return None
    turned = [apply(pose.rotation, c) for c in _corners(*shape.bounds)]
    if footprint is not None and _upright(pose):
        bottom = footprint.bottom
    else:
        bottom = max(p[1] for p in turned)
    return (min(p[0] for p in turned), bottom, min(p[2] for p in turned))


def grid_snap(info: PartInfo, pose: Pose, step: GridStep | str = DEFAULT) -> Pose:
    size = step_of(step)
    local = reference_point(info, pose)
    if local is None:
        local = (0.0, 0.0, 0.0)
    world = (local[0] + pose.translation[0], local[1] + pose.translation[1], local[2] + pose.translation[2])
    target = (round_to(world[0], size.across), round_to(world[1], size.up), round_to(world[2], size.across))
    return Pose(pose.rotation, tidy((target[0] - local[0], target[1] - local[1], target[2] - local[2]), 9))
