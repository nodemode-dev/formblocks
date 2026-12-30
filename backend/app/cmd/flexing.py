from __future__ import annotations

import re

import numpy as np

from app.cmd import args, fitting, placing
from app.cmd.registry import CommandError
from app.doc import flexible, transform
from app.doc.model import PLACE, SUB, key_of, new_placement, new_submodel
from app.flex import FlexProblem, clean
from app.flex import skin as skins
from app.flex.curve import _handles
from app.flex.recipe import AXES, KINDS, is_links
from app.flex.shape import links, told
from app.mesh.scene import to_scene
from app.services import connect_host

ROUND = 0.06
GEAR = re.compile(r"\bgear\b.*?\b(\d+)\s*(?:tooth|teeth)\b|\bgear\s+(\d+)\b", re.IGNORECASE)
TOOTH = 1.25
TURNING = ("hinge", "pin", "pin_hole", "pin_friction", "clip", "bar", "axle_hole")
LINE_MAX = 240
SKIN_FIELDS = ("radius", "inner", "pitch", "lay", "width", "height", "outline", "part", "along", "up", "anchor", "colours")
PATH_FIELDS = ("points", "closed", "tension", "length", "hang", "wheels", "axis", "slack", "sag", "count")


def _shape(name: str):
    shape = fitting.library_info(name).shape
    box = shape.bounds or shape.body
    if box is None:
        raise CommandError("%s has no shape to measure." % name)
    return np.array([box[0], box[1]], dtype=float)


def _title(name: str) -> str:
    return " ".join(fitting.library_info(name).description.split())


def wheel_of(doc, pid: str) -> dict:
    """The circle a belt lies on: the middle, the way of the axle and the radius of a round part."""
    p = args.placement(doc, pid, "ids")
    if doc.model.find(p["part"]) is not None:
        raise CommandError("ids: %s is a submodel; give the wheel, pulley or gear in it, or give wheels with at and radius." % pid)
    low, high = _shape(p["part"])
    size, middle = high - low, (low + high) / 2
    best = min(range(3), key=lambda k: abs(size[(k + 1) % 3] - size[(k + 2) % 3]))
    a, b = size[(best + 1) % 3], size[(best + 2) % 3]
    if abs(a - b) > ROUND * max(a, b):
        raise CommandError("ids: %s (%s) is not round, so a belt cannot go round it. Give wheels with at and radius instead." % (pid, p["part"]))
    teeth = GEAR.search(_title(p["part"]))
    radius = TOOTH * int(teeth.group(1) or teeth.group(2)) if teeth else (a + b) / 4
    turn = np.array(p["rotation"], dtype=float).reshape(3, 3)
    return {"at": (turn @ middle + np.array(p["position"])).tolist(), "axis": turn[:, best].tolist(), "radius": round(float(radius), 3)}


def wheels_of(doc, ids: list) -> tuple[list[dict], list[float]]:
    found = [wheel_of(doc, pid) for pid in ids]
    axis = np.array(found[0]["axis"])
    level = max(range(3), key=lambda k: abs(axis[k]))
    axis = axis if axis[level] > 0 else -axis
    for pid, wheel in zip(ids[1:], found[1:]):
        if abs(float(np.array(wheel["axis"]) @ axis)) < 0.995:
            raise CommandError("ids: %s does not turn about the same way as %s, so one flat loop cannot go round both." % (pid, ids[0]))
    return [{"at": w["at"], "radius": w["radius"], "side": 1} for w in found], [round(float(c), 6) + 0.0 for c in axis]


def ends_of(doc, ids: list) -> list[dict]:
    """A point in the middle of each part, for a hose from one to the other."""
    out = []
    for pid in ids:
        p = args.placement(doc, pid, "ids")
        middle = np.zeros(3) if doc.model.find(p["part"]) is not None else _shape(p["part"]).mean(axis=0)
        out.append({"at": (np.array(p["rotation"], dtype=float).reshape(3, 3) @ middle + np.array(p["position"])).tolist()})
    return out


REACH = 160.0


def fresh_points(doc, ids: list | None) -> list[dict]:
    """Where a new curve begins when nobody said: from one to the next of the parts named, out of the one named, or in front of the model."""
    chosen = [pid for pid in (args.ids(doc, ids) if ids else doc.selection()) if not is_flexible(doc, pid)]
    if len(chosen) > 1:
        return ends_of(doc, chosen)
    if chosen:
        x, y, z = ends_of(doc, chosen)[0]["at"]
        return [{"at": [x, y, z]}, {"at": [x + REACH / 2, y - 48, z]}, {"at": [x + REACH, y, z]}]
    shown = [pid for pid in doc.shows()["placements"] if not doc.model.placement(pid)["hidden"]]
    box = placing.pivot_box(doc, shown) if shown else None
    x, y, z = ((box[0][0] + box[1][0]) / 2 - REACH / 2, box[1][1] - 12, box[0][2] - 40) if box is not None else (-REACH / 2, -12.0, 0.0)
    return [{"at": [x, y, z]}, {"at": [x + REACH / 2, y - 48, z]}, {"at": [x + REACH, y, z]}]


def _axis_name(v: np.ndarray) -> str | None:
    return next((name for name, axis in AXES.items() if float(np.array(axis) @ v) > 0.999), None)


def link_of(doc, part: str, chain: bool) -> dict:
    """How a part follows itself along a path: from its own joints when it has them, else from its size."""
    if doc.model.find(part) is not None:
        raise CommandError("pitch: %s is a submodel; give pitch, how far one is from the next, with along and up when it does not run along X." % part)
    info = fitting.library_info(part)
    low, high = _shape(part)
    middle, size = (low + high) / 2, high - low
    registry = connect_host.service().registry
    joints = [c for c in info.connectors if c.kind.startswith("hinge") or c.kind in TURNING]
    best = None
    for a in joints:
        for b in joints:
            if a is b or not registry.pair(a.kind, b.kind) or abs(float(np.dot(a.axis, b.axis))) < 0.999:
                continue
            axis = np.array(a.axis)
            way = np.array(b.position) - np.array(a.position)
            way = way - axis * float(way @ axis)
            far = float(np.linalg.norm(way))
            along = _axis_name(way / far) if far > 3 else None
            if along is None or (best is not None and far <= best[0]):
                continue
            up = next((u for u in ("-y", "-z", "x", "-x", "z", "y") if u[-1] != along[-1] and abs(float(np.array(AXES[u]) @ axis)) < 0.001), None)
            if up is not None:
                start = np.array(a.position) + axis * float((middle - np.array(a.position)) @ axis)
                best = (far, along, up, start)
    if best is not None:
        return {"pitch": round(best[0], 3), "along": best[1], "up": best[2], "anchor": [round(float(c), 3) + 0.0 for c in best[3]]}
    k = (0 if size[0] <= size[2] else 2) if chain else (0 if size[0] >= size[2] else 2)
    start = middle.copy()
    start[k] = low[k]
    return {"pitch": round(max(float(size[k]), 0.5), 3), "along": "xyz"[k], "up": "-y", "anchor": [round(float(c), 3) + 0.0 for c in start]}


class Frame:
    """Between the model's axes and those of one placed shape."""

    def __init__(self, position, rotation) -> None:
        self.at = np.array(position, dtype=float)
        self.turn = np.array(rotation, dtype=float).reshape(3, 3)
        self.back = np.linalg.inv(self.turn)

    def into(self, v) -> list[float]:
        return (self.back @ (np.array(v, dtype=float) - self.at)).tolist()

    def way_into(self, v) -> list[float]:
        return (self.back @ np.array(v, dtype=float)).tolist()

    def out(self, v) -> np.ndarray:
        return self.turn @ np.array(v, dtype=float) + self.at

    def recipe_in(self, given: dict) -> dict:
        out = dict(given)
        if isinstance(out.get("points"), list):
            rows = [{"at": p} if isinstance(p, list) else dict(p) if isinstance(p, dict) else p for p in out["points"]]
            for p in rows:
                if isinstance(p, dict):
                    _each(p, "at", self.into)
                    _each(p, "pull", self.way_into)
                    _each(p, "pull_in", self.way_into)
            out["points"] = rows
        if isinstance(out.get("wheels"), list):
            rows = [dict(w) if isinstance(w, dict) else w for w in out["wheels"]]
            for w in rows:
                if isinstance(w, dict):
                    _each(w, "at", self.into)
            out["wheels"] = rows
        _each(out, "axis", self.way_into)
        return out

    def recipe_out(self, recipe: dict) -> dict:
        out = {k: v for k, v in recipe.items() if k not in ("down", "skin")}
        tidy = lambda v: [round(float(c), 3) + 0.0 for c in v]
        if "points" in recipe:
            out["points"] = [{**p, "at": tidy(self.out(p["at"])), **{k: tidy(self.turn @ np.array(p[k])) for k in ("pull", "pull_in") if k in p}} for p in recipe["points"]]
        if "wheels" in recipe:
            out["wheels"] = [{**w, "at": tidy(self.out(w["at"]))} for w in recipe["wheels"]]
            out["axis"] = [round(float(c), 6) + 0.0 for c in self.turn @ np.array(recipe["axis"])]
        return out | {k: v for k, v in recipe["skin"].items() if k != "type"}


def _each(row: dict, name: str, change) -> None:
    value = row.get(name)
    if value is None:
        return
    if not isinstance(value, list) or len(value) != 3 or not all(isinstance(c, (int, float)) and not isinstance(c, bool) for c in value):
        raise CommandError("%s: give three numbers." % name)
    row[name] = change(value)


def recipe_of(doc, pid: str) -> dict:
    p = args.placement(doc, pid)
    key = doc.model.find(p["part"])
    found = doc.model.submodel(key).get("flex") if key is not None else flexible.store().recipe(p["part"])
    if found is None:
        raise CommandError("id: %s is not a flexible part." % pid)
    return found


def is_flexible(doc, pid: str) -> bool:
    try:
        recipe_of(doc, pid)
    except CommandError:
        return False
    return True


def one(doc, pid: str | None) -> str:
    if pid is not None:
        return pid
    chosen = [i for i in doc.selection() if is_flexible(doc, i)]
    if len(chosen) != 1:
        raise CommandError("id: give a flexible part's id, or select one.")
    return chosen[0]


def cleaned(recipe: dict) -> dict:
    try:
        return clean(recipe)
    except FlexProblem as err:
        raise CommandError(str(err)) from None


def merged(old: dict, given: dict, frame: Frame) -> dict:
    """The recipe with what was given changed; the ways a path is held are one another's opposite and drop each other."""
    given = {k: v for k, v in given.items() if v is not None}
    if "pitch" in given and is_links(old) and "count" not in given:
        old = {k: v for k, v in old.items() if k != "count"}
    out = {**old, **frame.recipe_in({k: v for k, v in given.items() if k in PATH_FIELDS})}
    for name in ("length", "count"):
        if given.get(name) == 0:
            out.pop(name, None)
    fields = {k: v for k, v in given.items() if k in SKIN_FIELDS}
    known = set(old["skin"]) | ({"colours"} if is_links(old) else set())
    other = sorted(set(fields) - known)
    if other:
        raise CommandError("%s: a %s has no %s." % (other[0], KINDS[old["kind"]]["title"].lower(), other[0]))
    out["skin"] = {**old["skin"], **fields}
    down = frame.way_into([0, 1, 0])
    out["down"] = [round(c, 6) + 0.0 for c in down]
    return cleaned(out)


def answer(recipe: dict, frame: Frame, line: bool = True) -> dict:
    try:
        found = told(recipe)
    except FlexProblem as err:
        raise CommandError(str(err)) from None
    path = found["line"]
    out = {"kind": recipe["kind"], "title": KINDS[recipe["kind"]]["title"], "shape": frame.recipe_out(recipe), "length": round(found["length"], 2), "studs": round(found["length"] / 20, 2)}
    for name in ("count", "least", "over"):
        if name in found:
            out[name] = round(found[name], 2)
    if not line:
        return out
    ring = path.ring
    pick = np.unique(np.linspace(0, len(ring) - 1, min(len(ring), LINE_MAX)).astype(int))
    scene = lambda rows: [[round(float(c), 2) + 0.0 for c in p] for p in to_scene(np.asarray(rows, dtype=np.float64))]
    out["line"] = scene([frame.out(p) for p in ring[pick]])
    if "points" in recipe:
        at, ahead, back = _handles(recipe, 1.0)
        ends = lambda rows, off: scene([frame.out(a + b) for a, b in zip(rows, off)])
        out["handles"] = [{"at": a, "ahead": b, "back": c} for a, b, c in zip(scene([frame.out(p) for p in at]), ends(at, ahead), ends(at, back))]
    else:
        middle = [frame.out(w["at"]) for w in recipe["wheels"]]
        out["handles"] = [{"at": a} for a in scene(middle)]
        out["way"] = scene([frame.turn @ np.array(recipe["axis"])])[0]
    out["thick"] = round(max(skins.half(recipe["skin"]), 1.0), 2)
    return out


def lay_links(doc, key: str, recipe: dict) -> int:
    """The submodel's parts are put down again as the recipe says, those that are already there kept."""
    try:
        found = links(recipe)
    except FlexProblem as err:
        raise CommandError(str(err)) from None
    m = doc.model
    skin = recipe["skin"]
    colours = skin.get("colours") or [16]
    here = m.ids(key)
    made = []
    for i, stand in enumerate(found["stands"]):
        p = new_placement(skin["part"], colours[i % len(colours)], transform.settle_place(stand["position"]), transform.settle(stand["rotation"]))
        pid = here[i] if i < len(here) else m.new_id()
        m.put(PLACE + pid, p)
        made.append(pid)
    for pid in here[len(made) :]:
        m.remove(PLACE + pid)
    sub = m.edit_submodel(key)
    sub["steps"] = [{"name": None, "closed": False, "items": made}]
    sub["flex"] = recipe
    m.reindex()
    return len(made)


def new_chain(doc, recipe: dict) -> str:
    title = KINDS[recipe["kind"]]["title"].lower()
    name = title + ".ldr"
    if args.taken(doc, name):
        name = args.free_name(doc, name)
    key = key_of(name)
    doc.model.put(SUB + key, new_submodel(name, name.rsplit(".", 1)[0]))
    doc.model.add_block(key)
    lay_links(doc, key, recipe)
    return name
