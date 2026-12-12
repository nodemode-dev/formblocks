from __future__ import annotations

from .connector import Connector, ConnectorError, make
from .fit import Fit, FitOptions, fit, seat_on, settle
from .grid import STEPS, GridStep, Step, grid_snap
from .held import Footing, HingeAxis, Held, Hit, first_hit, footing, ground_hit, hinge_axes, hinge_motion, raw_pose, turn, turn_about, turn_step
from .kinds import Freedom, Kind, KindError, Mate, Registry, axial_mate, register
from .kinds import load as load_kinds
from .overlap import Overlap, OverlapSettings, check_model, joined
from .overlap import check as overlap_check
from .overlap import overlaps as box_overlap
from .overrides import Entry, Overrides, OverridesError
from .report import Recheck, recheck, table
from .service import ConnectService, part_reference
from .shape import PartInfo, PartShape, Placed
from .snap import Candidate, Pair, Seat, SnapSettings, candidates, neighbours
from .snap import snap as _snap
from .spatial import SpatialHash, placed_box
from .vec import IDENTITY, Mat3, Pose, Vec3, rotation_about


def part_info(service: ConnectService, part: str) -> PartInfo:
    return service.info(part)


def connectors_for(service: ConnectService, part: str) -> list[Connector]:
    return service.connectors(part)


def placed_connectors(service: ConnectService, part: str, pose: Pose) -> list[Connector]:
    return [c.placed(pose) for c in service.connectors(part)]


def snap(
    held: PartInfo,
    pose: Pose,
    near: list[Placed],
    *,
    under: str | None = None,
    current: Pose | None = None,
    settings: SnapSettings = SnapSettings(),
) -> Seat | None:
    return _snap(held, pose, near, under=under, current=current, settings=settings)


def overlaps(
    held: PartInfo,
    pose: Pose,
    near: list[Placed],
    *,
    settings: OverlapSettings = OverlapSettings(enabled=True),
    joined_to: list[str] | None = None,
) -> list[Overlap]:
    return overlap_check(held, pose, near, settings, joined_to or ())


__all__ = [
    "IDENTITY",
    "STEPS",
    "Candidate",
    "ConnectService",
    "Connector",
    "ConnectorError",
    "Entry",
    "Fit",
    "FitOptions",
    "Freedom",
    "GridStep",
    "Held",
    "Hit",
    "Kind",
    "KindError",
    "Mat3",
    "Mate",
    "Overlap",
    "OverlapSettings",
    "Overrides",
    "OverridesError",
    "Pair",
    "PartInfo",
    "PartShape",
    "Placed",
    "Pose",
    "Recheck",
    "Registry",
    "Seat",
    "SnapSettings",
    "SpatialHash",
    "Step",
    "Vec3",
    "axial_mate",
    "box_overlap",
    "candidates",
    "check_model",
    "connectors_for",
    "first_hit",
    "fit",
    "grid_snap",
    "ground_hit",
    "joined",
    "load_kinds",
    "make",
    "neighbours",
    "overlaps",
    "part_info",
    "part_reference",
    "placed_box",
    "placed_connectors",
    "raw_pose",
    "recheck",
    "register",
    "rotation_about",
    "seat_on",
    "settle",
    "snap",
    "table",
    "turn",
    "turn_step",
    "Footing",
    "footing",
    "HingeAxis",
    "hinge_axes",
    "hinge_motion",
    "turn_about",
]
