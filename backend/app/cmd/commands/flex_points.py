from __future__ import annotations

import copy

import numpy as np

from app.cmd import args, fitting, flexing
from app.cmd.commands.flex import ID, _now, set_
from app.cmd.registry import CommandError, Param, command
from app.connect.vec import distance
from app.flex.curve import _handles, unit
from app.flex.recipe import POINTS_MAX, WHEELS_MAX
from app.mesh.scene import from_scene
from app.services import connect_host, picking

PARTS = ("at", "ahead", "back", "auto")
REACH = 16.0
WHICH = (
    ID,
    Param("index", "integer", "Which point or wheel, from 0.", True),
    Param("part", "string", "at for the point itself or a wheel's middle, ahead or back for the end of its handle on that side, auto to let the curve find its own way through it again.", False, 10),
    args.vector_param("to", "Where that goes, in the window's scene axes (+Y up, LDU).", False),
    Param("split", "boolean", "Whether the handle's two sides may point different ways, for a kink; else one follows the other.", False),
    Param("twist", "number", "How far the shape is turned about its own middle at this point, in degrees.", False),
    Param("radius", "number", "A wheel's radius in LDU.", False),
    Param("side", "integer", "1 for a wheel inside the loop, -1 for one the loop passes on its other side.", False),
    args.vector_param("origin", "The pointer ray's start in the window's scene axes: a point let go over a part joins the middle of the connector under the pointer, and an end takes its direction.", False),
    args.vector_param("direction", "The pointer ray's direction in the window's scene axes.", False),
)


def _ldraw(v: list) -> list[float]:
    return from_scene(np.asarray([v], dtype=np.float64))[0].tolist()


def _under(doc, pid: str, origin: list, direction: list) -> tuple[list, list] | None:
    """The connector a pointer ray points at, this part itself left out: its place and its axis."""
    stamp = fitting.stamp_of(doc)
    skip = set(connect_host.hidden(doc.model, doc.editing, stamp)) | {pid}
    found = picking.pick(doc.model, doc.editing, origin, direction, skip=skip, stamp=stamp, ground=False)
    if found is None or doc.model.find(doc.model.placement(found.key)["part"]) is not None:
        return None
    placed = connect_host.hash_of(doc.model, doc.editing, stamp).get(found.key)
    if placed is None or not placed.model_connectors:
        return None
    point = tuple(found.ldraw().point)
    best = min(placed.model_connectors, key=lambda c: distance(c.position, point))
    return (list(best.position), list(best.axis)) if distance(best.position, point) <= REACH else None


def _changed(doc, id, index, part, to, split, twist, radius, side, origin, direction) -> tuple[str, dict]:
    pid, recipe, frame = _now(doc, id)
    part = part or "at"
    if part not in PARTS:
        raise CommandError("part: give one of %s." % ", ".join(PARTS))
    name = "points" if "points" in recipe else "wheels"
    rows = copy.deepcopy(recipe[name])
    if not 0 <= index < len(rows):
        raise CommandError("index: give one from 0 to %d." % (len(rows) - 1))
    row = rows[index]
    where = frame.into(_ldraw(to)) if to is not None else None
    if name == "wheels":
        if part != "at" or split is not None or twist is not None:
            raise CommandError("part: a wheel has a middle, a radius and a side.")
        if where is not None:
            axis = np.array(recipe["axis"])
            step = np.array(where) - np.array(row["at"])
            row["at"] = (np.array(row["at"]) + step - axis * float(step @ axis)).tolist()
        if radius is not None:
            row["radius"] = radius
        if side is not None:
            row["side"] = side
        return pid, {name: rows}
    if radius is not None or side is not None:
        raise CommandError("radius and side: this part follows points, not wheels.")
    if part == "auto":
        row.pop("pull", None)
        row.pop("pull_in", None)
    elif part == "at" and origin is not None and direction is not None and (hit := _under(doc, pid, origin, direction)) is not None:
        row["at"] = frame.into(hit[0])
        ends = {0: 1, len(rows) - 1: -2}
        if index in ends and not recipe.get("closed") and not recipe.get("hang"):
            other = np.array(rows[ends[index]]["at"]) - np.array(row["at"])
            way = unit(np.array(frame.way_into(hit[1])))
            way = way if float(way @ other) >= 0 else -way
            row["pull"] = (way * float(np.linalg.norm(other)) / 3 * (1 if index == 0 else -1)).tolist()
            row.pop("pull_in", None)
    elif part == "at" and where is not None:
        row["at"] = where
    elif where is not None:
        pull = np.array(where) - np.array(row["at"])
        if float(np.linalg.norm(pull)) < 0.5:
            raise CommandError("to: the end of a handle cannot lie on its own point; use part auto to take the handle away.")
        apart = split if split is not None else "pull_in" in row
        if apart:
            _, ahead, back = _handles({**recipe, "tension": 0.0}, 1.0)
            row.setdefault("pull", ahead[index].tolist())
            row.setdefault("pull_in", back[index].tolist())
            row["pull" if part == "ahead" else "pull_in"] = pull.tolist()
        else:
            row["pull"] = (pull if part == "ahead" else -pull).tolist()
            row.pop("pull_in", None)
    if split is False:
        row.pop("pull_in", None)
    if twist is not None:
        row["twist"] = twist
    return pid, {name: rows}


def _model(doc, pid: str, changes: dict) -> dict:
    """What was changed in the part's own axes, in the model's, as flex.set takes it."""
    _, recipe, frame = _now(doc, pid)
    out = frame.recipe_out({**recipe, **changes})
    return {k: out[k] for k in changes}


@command("flex.point_fit", "Preview a Flexible Part's Point", "What moving a point, handle or wheel with flex.point would make of a flexible part, for the window while one is dragged. Nothing is changed.", params=WHICH, kind="read")
def point_fit(doc, index: int, id: str | None = None, part: str | None = None, to: list | None = None, split: bool | None = None, twist: float | None = None, radius: float | None = None, side: int | None = None, origin: list | None = None, direction: list | None = None) -> dict:
    pid, changes = _changed(doc, id, index, part, to, split, twist, radius, side, origin, direction)
    _, recipe, frame = _now(doc, pid)
    return {"id": pid} | flexing.answer(flexing.cleaned({**recipe, **changes}), frame)


@command("flex.point", "Move a Flexible Part's Point", "Move one point, handle or wheel of a flexible part, in the window's scene axes, or change its twist, radius or side.", params=WHICH)
def point(doc, index: int, id: str | None = None, part: str | None = None, to: list | None = None, split: bool | None = None, twist: float | None = None, radius: float | None = None, side: int | None = None, origin: list | None = None, direction: list | None = None) -> dict:
    pid, changes = _changed(doc, id, index, part, to, split, twist, radius, side, origin, direction)
    return set_(doc, id=pid, **_model(doc, pid, changes))


@command(
    "flex.point_add",
    "Add a Point to a Flexible Part",
    "Put another point into a flexible part's curve, or another wheel into its loop, after the one with this index.",
    params=(ID, Param("index", "integer", "The point it comes after, from 0; -1 for before the first.", True), args.vector_param("at", "Where it goes, in the window's scene axes (+Y up, LDU)."), Param("radius", "number", "A new wheel's radius in LDU; as the one before it when left out.", False)),
)
def point_add(doc, index: int, at: list, id: str | None = None, radius: float | None = None) -> dict:
    pid, recipe, frame = _now(doc, id)
    name = "points" if "points" in recipe else "wheels"
    rows = copy.deepcopy(recipe[name])
    if not -1 <= index < len(rows):
        raise CommandError("index: give one from -1 to %d." % (len(rows) - 1))
    if len(rows) >= (POINTS_MAX if name == "points" else WHEELS_MAX):
        raise CommandError("index: there are as many as one part can have.")
    where = frame.into(_ldraw(at))
    if name == "points":
        row: dict = {"at": where}
    else:
        axis, first = np.array(recipe["axis"]), np.array(rows[0]["at"])
        step = np.array(where) - first
        row = {"at": (first + step - axis * float(step @ axis)).tolist(), "radius": radius or rows[max(index, 0)]["radius"], "side": 1}
    rows.insert(index + 1, row)
    return set_(doc, id=pid, **_model(doc, pid, {name: rows})) | {"index": index + 1}


@command("flex.point_remove", "Remove a Flexible Part's Point", "Take one point out of a flexible part's curve, or one wheel out of its loop.", params=(ID, Param("index", "integer", "Which one, from 0.", True)))
def point_remove(doc, index: int, id: str | None = None) -> dict:
    pid, recipe, _frame = _now(doc, id)
    name = "points" if "points" in recipe else "wheels"
    rows = copy.deepcopy(recipe[name])
    if not 0 <= index < len(rows):
        raise CommandError("index: give one from 0 to %d." % (len(rows) - 1))
    least = 1 if name == "wheels" else 3 if recipe.get("closed") else 2
    if len(rows) <= least:
        raise CommandError("index: this part needs %d %s at the least." % (least, name if least > 1 else name[:-1]))
    rows.pop(index)
    return set_(doc, id=pid, **_model(doc, pid, {name: rows}))
