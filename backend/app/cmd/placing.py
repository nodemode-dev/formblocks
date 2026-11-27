from __future__ import annotations

import math
from collections import Counter
from dataclasses import dataclass

import numpy as np

from app.cmd import args, fitting
from app.cmd.registry import CommandError, Param
from app.connect import Fit, Overlap, Placed, Pose, box_overlap, joined, neighbours, placed_box
from app.mesh import from_scene, hit_placed, placement_from_scene, placement_to_scene, to_scene
from app.services import connect_host, picking


def ray_params() -> tuple[Param, ...]:
    return (
        args.vector_param("origin", "Where the pointer ray starts, in the window's scene axes (+Y up, LDU)."),
        args.vector_param("direction", "Which way the pointer ray goes, in the window's scene axes."),
    )


def held_param() -> Param:
    return Param("held", "integer", "The index of the part's connector the person holds it by, from part.connectors; the anti-stud nearest the middle of its underside when left out.", False)


def scene_rotation_param() -> Param:
    return Param("rotation", "array", "The part's 3 by 3 rotation in the window's scene axes, nine numbers row by row; the identity when left out.", False, 9, items="number", min_items=9)


@dataclass(frozen=True)
class Attempt:
    part: str
    rotation: list
    picked: picking.Picked | None
    tried: Fit | None
    final: Fit | None

    @property
    def blocked(self) -> bool:
        return self.final is not None and self.final.blocked

    def on(self) -> str | None:
        found = self.tried
        if found is None or found.pose is None:
            return None
        if found.seat is not None and found.seat.pairs:
            counts = Counter(pair.key for pair in found.seat.pairs)
            best = max(counts.items(), key=lambda item: (item[1], item[0] is not None))[0]
            return best or "ground"
        if self.picked is None or self.picked.on_ground:
            return "ground"
        return self.picked.key


def ldraw_rotation(given: list | None) -> list:
    if given is None:
        return list(args.rotation(None))
    args.rotation(given)
    transform = np.eye(4)
    transform[:3, :3] = np.asarray(given, dtype=np.float64).reshape(3, 3)
    return [float(v) for v in placement_from_scene(transform)[1]]


def grip(info, held: int | None):
    if held is None:
        return None
    if held < 0 or held >= len(info.connectors):
        raise CommandError("held: %s has connectors 0 to %d; %d is not one of them." % (info.name, len(info.connectors) - 1, held))
    return info.connectors[held].position


def attempt(doc, key: str, part: str, origin: list, direction: list, rotation: list | None = None, held: int | None = None, ids=(), snap=None, stamp=None, turn: list | None = None) -> Attempt:
    name = args.part_name(doc, part)
    if doc.model.find(name) is not None:
        raise CommandError("part: %s is a submodel; placing at the pointer seats library parts." % name)
    info = fitting.library_info(name)
    turn = ldraw_rotation(rotation) if turn is None else list(turn)
    if not any(abs(float(v)) > 1e-12 for v in direction):
        raise CommandError("direction: the pointer ray needs a direction that is not zero.")
    skip = list(ids) + connect_host.hidden(doc.model, key, stamp)
    picked = picking.pick(doc.model, key, origin, direction, skip=skip, stamp=stamp)
    if picked is None:
        return Attempt(name, turn, None, None, None)
    tried, final = fitting.attempt(doc, key, info, turn, hit=picked.ldraw(), grip=grip(info, held), snap=snap, exclude=ids, stamp=stamp)
    return Attempt(name, turn, picked, tried, final)


@dataclass(frozen=True)
class Drag:
    grab: str
    ids: list
    found: Attempt
    moves: dict
    clashes: tuple = ()
    lead: str = ""
    lifted: float = 0.0
    held: int | None = None

    @property
    def blocked(self) -> bool:
        return self.found.blocked or bool(self.clashes)


def dragged(doc, key: str, grab: str, ids) -> list:
    record = args.placement(doc, grab, "grab")
    where = doc.model.where(grab)
    if where is None or where[0] != key:
        raise CommandError("grab: %s is not in the submodel being edited, and only its placements can be dragged." % grab)
    if doc.model.find(record["part"]) is not None:
        raise CommandError("grab: %s is a use of a submodel, which has no connectors to seat by; move it with part.move." % grab)
    chosen = args.ids(doc, ids, "ids") if ids else (doc.selection() if grab in doc.selection() else [grab])
    if grab not in chosen:
        chosen = [grab, *chosen]
    for pid in chosen:
        found = doc.model.where(pid)
        if found is None or found[0] != key:
            raise CommandError("ids: %s is not in the submodel being edited, so it cannot move with the drag." % pid)
    return chosen


LEVEL = 0.5


def _bottom(doc, pid: str, pose: Pose) -> float | None:
    box = placed_box(pose, connect_host.service().info(doc.model.placement(pid)["part"]).shape.bounds)
    return None if box is None else box[1][1]


def _lead(doc, poses: dict, grab: str) -> str:
    bottoms = {pid: b for pid, pose in poses.items() if (b := _bottom(doc, pid, pose)) is not None}
    if not bottoms or bottoms.get(grab, float("-inf")) >= max(bottoms.values()) - LEVEL:
        return grab
    return max(bottoms, key=lambda pid: (bottoms[pid], pid == grab))


def held_at(doc, grab: str, origin: list, direction: list) -> int | None:
    record = doc.model.placement(grab)
    info = connect_host.service().info(record["part"])
    shape = picking.triangles(record["part"])
    if not info.connectors or shape is None:
        return None
    pose = Pose.from_ldraw(record["position"], record["rotation"])
    found = hit_placed(shape, pose.translation, pose.rotation, origin, direction)
    if found is None:
        return None
    point = from_scene(np.asarray([found.point], dtype=np.float64))[0]
    local = pose.inverse().point(tuple(float(v) for v in point))
    return min(range(len(info.connectors)), key=lambda i: (math.dist(info.connectors[i].position, local), i))


def drag(doc, key: str, grab: str, origin: list, direction: list, rotation: list | None = None, held: int | None = None, ids=None, snap=None, stamp=None, copy: bool = False, press: list | None = None) -> Drag:
    if held is None and press is not None:
        held = held_at(doc, grab, press[0], press[1])
    chosen = dragged(doc, key, grab, ids)
    before = {pid: Pose.from_ldraw(doc.model.placement(pid)["position"], doc.model.placement(pid)["rotation"]) for pid in chosen}
    spin = Pose()
    if rotation is not None:
        spin = Pose(tuple(ldraw_rotation(rotation))).compose(Pose(before[grab].rotation).inverse())
    lead = _lead(doc, {pid: Pose(spin.rotation).compose(pose) for pid, pose in before.items()}, grab)
    turn = list(Pose(spin.rotation).compose(before[lead]).rotation)
    found = attempt(doc, key, doc.model.placement(lead)["part"], origin, direction, None, held if lead == grab else None, () if copy else chosen, snap, stamp, turn)
    pose = None if found.tried is None else found.tried.pose
    if pose is None:
        return Drag(grab, chosen, found, {}, lead=lead, held=held)
    rigid = pose.compose(before[lead].inverse())
    moved = {pid: pose if pid == lead else rigid.compose(before[pid]) for pid in chosen}
    lowest = max((b for pid, p in moved.items() if (b := _bottom(doc, pid, p)) is not None), default=0.0)
    lifted = lowest if lowest > 1e-6 else 0.0
    moves = {pid: Pose(tuple(round(v, 9) + 0.0 for v in p.rotation), tuple(round(v, 3) + 0.0 for v in p.moved((0.0, -lifted, 0.0)).translation)) for pid, p in moved.items()}
    clashes = () if found.blocked else _clashes(doc, key, moves, "" if lifted else lead, stamp, () if copy else list(moves))
    return Drag(grab, chosen, found, moves, clashes, lead, round(lifted, 3), held)


def _clashes(doc, key: str, moves: dict, grab: str, stamp, staying_out) -> tuple:
    if len(moves) < 2 or not connect_host.options().overlap.enabled:
        return ()
    hash_ = connect_host.hash_of(doc.model, key, stamp)
    held = connect_host.service()
    found = []
    for pid, pose in moves.items():
        if pid == grab:
            continue
        placed = Placed.of(pid, 0, pose, held.info(doc.model.placement(pid)["part"]))
        for other in neighbours(hash_, placed.info, pose, reach=0.0, exclude=list(staying_out)):
            if joined(placed, other):
                continue
            depth = box_overlap(placed.info, pose, other.info, other.pose)
            if depth is not None:
                found.append(Overlap(pid, other.key, depth))
    return tuple(found)


def drag_answer(found: Drag) -> dict:
    out = answer(found.found) | {"grab": found.grab, "lead": found.lead, "lifted": found.lifted, "ids": found.ids, "blocked": found.blocked, "held": found.held}
    out["overlaps"] = out["overlaps"] + [item.as_dict() for item in found.clashes]
    moves = []
    for pid, pose in found.moves.items():
        transform = placement_to_scene(tuple(pose.translation), tuple(pose.rotation))
        moves.append({
            "id": pid,
            "position": [round(float(v), 4) + 0.0 for v in transform[:3, 3]],
            "rotation": [round(float(v), 9) + 0.0 for v in transform[:3, :3].reshape(9)],
            "ldraw": {"position": list(pose.translation), "rotation": list(pose.rotation)},
        })
    out["moves"] = moves
    return out


def _scene_point(point) -> list:
    return [round(float(v), 4) + 0.0 for v in to_scene(np.asarray([point], dtype=np.float64))[0]]


def answer(found: Attempt) -> dict:
    pose = None if found.tried is None else found.tried.pose
    out: dict = {"part": found.part, "position": None, "rotation": None, "snapped": False, "blocked": found.blocked, "on": found.on()}
    if pose is None:
        out |= {"ldraw": None, "marks": [], "joined": 0, "overlaps": []}
        return out
    transform = placement_to_scene(tuple(pose.translation), tuple(pose.rotation))
    out["position"] = [round(float(v), 4) + 0.0 for v in transform[:3, 3]]
    out["rotation"] = [round(float(v), 9) + 0.0 for v in transform[:3, :3].reshape(9)]
    out["snapped"] = found.tried.seated and not found.blocked
    seat = found.tried.seat
    out["ldraw"] = {"position": list(pose.translation), "rotation": list(pose.rotation)}
    out["marks"] = [] if seat is None else [_scene_point(point) for point in seat.marks]
    out["joined"] = 0 if seat is None else len(seat.pairs)
    out["overlaps"] = [] if found.final is None else [item.as_dict() for item in found.final.overlaps]
    return out
