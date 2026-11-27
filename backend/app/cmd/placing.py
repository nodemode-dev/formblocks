from __future__ import annotations

from collections import Counter
from dataclasses import dataclass

import numpy as np

from app.cmd import args, fitting
from app.cmd.registry import CommandError, Param
from app.connect import Fit
from app.mesh import placement_from_scene, placement_to_scene, to_scene
from app.services import picking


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


def attempt(doc, key: str, part: str, origin: list, direction: list, rotation: list | None = None, held: int | None = None, ids=(), snap=None, stamp=None) -> Attempt:
    name = args.part_name(doc, part)
    if doc.model.find(name) is not None:
        raise CommandError("part: %s is a submodel; placing at the pointer seats library parts." % name)
    info = fitting.library_info(name)
    turn = ldraw_rotation(rotation)
    if not any(abs(float(v)) > 1e-12 for v in direction):
        raise CommandError("direction: the pointer ray needs a direction that is not zero.")
    skip = list(ids) + [pid for pid in doc.model.ids(key) if doc.model.placement(pid)["hidden"]]
    picked = picking.pick(doc.model, key, origin, direction, skip=skip, stamp=stamp)
    if picked is None:
        return Attempt(name, turn, None, None, None)
    tried, final = fitting.attempt(doc, key, info, turn, hit=picked.ldraw(), grip=grip(info, held), snap=snap, exclude=ids, stamp=stamp)
    return Attempt(name, turn, picked, tried, final)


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
