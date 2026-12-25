import math

import numpy as np

from app.cmd import anim_tools as tools
from app.cmd.commands.camera import current
from app.cmd.registry import CommandError, Param, command
from app.doc import animations as anims
from app.doc import camera
from app.doc.animations import AnimationProblem

FIT = 1.08
KEYS_A_TURN = 12
SECONDS = (0.1, 60.0)
PATH = Param("path", "string", "The camera path's name or id; names are compared without regard to capitals.", True, tools.REF)
NAME = Param("name", "string", "The path's name; the next free Path n when left out.", False, anims.NAME_MAX)
REPLACE = Param("replace", "boolean", "Overwrite a camera path of the same name; without it that name is refused.", False)


def _at(paths: list[dict], ref: str) -> int:
    at = anims.find(paths, ref)
    if at < 0:
        known = ", ".join(p["name"] for p in paths[:12]) or "none yet"
        raise AnimationProblem("path: the model has no camera path called %s; it has %s." % (anims.shown(ref), known))
    return at


def _users(doc, pid: str) -> list[dict]:
    return [a for a in anims.animations_of(doc.model) if any(i["source"].get("path") == pid for i in a["camera"])]


def _keep(doc, raw: dict, replace: bool) -> dict:
    paths = anims.paths_of(doc.model)
    at = anims.find([{"id": p["id"], "name": ""} for p in paths], raw["id"]) if isinstance(raw.get("id"), str) and raw["id"] else -1
    if at < 0 and raw.get("name") is not None:
        wanted = anims.clean_name(raw["name"]).casefold()
        same = next((i for i, p in enumerate(paths) if p["name"].casefold() == wanted), -1)
        if same >= 0 and not replace:
            raise AnimationProblem("name: a camera path is already called %s; give another name, its id to change it, or replace true to overwrite it." % paths[same]["name"])
        if same >= 0:
            at = same
    old = paths[at] if at >= 0 else None
    if old is None and len(paths) >= anims.PATHS_MAX:
        raise AnimationProblem("A model holds at most %d camera paths; delete one first." % anims.PATHS_MAX)
    if old is not None:
        under = {k: v for k, v in old.items() if k != "keys" or not (isinstance(raw.get("scene"), dict) and "keys" not in raw)}
        raw = under | raw | {"id": old["id"]}
    raw = {k: v for k, v in raw.items() if not (k == "name" and v is None)}
    raw.setdefault("name", anims.free_name(paths, "Path %d" % (len(paths) + 1)))
    made = anims.clean_path(raw)
    made["id"] = made["id"] or anims.fresh({p["id"] for p in paths}, "r")
    other = next((p for p in paths if p["name"].casefold() == made["name"].casefold() and p["id"] != made["id"]), None)
    if other is not None:
        raise AnimationProblem("name: a camera path is already called %s; give another name." % other["name"])
    if old is None:
        paths.append(made)
    else:
        paths[at] = made
    anims.set_paths(doc.model, paths)
    doc.label = "Save camera path %s" % made["name"]
    return {"saved": made["name"], "id": made["id"], "created": old is None, "path": anims.path_answer(made), "count": len(paths)}


@command(
    "path.list",
    "Camera Paths",
    "List the model's camera paths: each one's id, name, whether it is smooth, closed and at a steady speed, and its points (place, target, field of view and time) in LDraw axes and, under scene, in the window's axes.",
    kind="read",
)
def list_paths(doc) -> dict:
    paths = anims.paths_of(doc.model)
    return {"paths": [anims.path_answer(p) | {"used_by": [a["name"] for a in _users(doc, p["id"])]} for p in paths], "count": len(paths), "most": anims.PATHS_MAX, "most_points": anims.KEYS_MAX}


def _from_views(doc, names: list, seconds) -> list[dict]:
    views = camera.views_of(doc.model)
    gap = anims.number(anims.KEY_GAP if seconds is None else seconds, *SECONDS, "seconds")
    if len(names) < anims.KEYS_MIN:
        raise AnimationProblem("from_views names at least %d saved views." % anims.KEYS_MIN)
    keys = []
    for n, name in enumerate(names):
        at = camera.find(views, name)
        if at < 0:
            known = ", ".join(v["name"] for v in views) or "none yet"
            raise AnimationProblem("from_views: there is no saved view called %s; the saved views are %s." % (anims.shown(name), known))
        keys.append({"position": views[at]["position"], "target": views[at]["focus"], "fov": views[at]["fov"], "at": round(n * gap, 4)})
    return keys


def _save(doc, path, name, from_views, seconds, smooth, closed, steady, replace) -> dict:
    raw = dict(path or {})
    if from_views is not None:
        raw["keys"] = _from_views(doc, from_views, seconds)
    for field, value in (("name", name), ("smooth", smooth), ("closed", closed), ("steady", steady)):
        if value is not None:
            raw[field] = value
    return _keep(doc, raw, replace)


@command(
    "path.save",
    "Save Camera Path",
    "Save a camera path in the model: points the camera passes in order, each with a place, a target, a field of view and a time in seconds. Give a whole path, or from_views to go through saved views. With the id of a saved path, only the fields given change. One undo step.",
    params=(
        NAME,
        Param("path", "object", "A whole path: id, name, smooth, closed, steady and keys, each {position, target, fov, at} in LDraw axes; or scene {keys} in the window's axes instead of keys.", False),
        Param("from_views", "array", "Names of saved views to pass through, in order.", False, anims.KEYS_MAX, items="string", min_items=2),
        Param("seconds", "number", "Seconds between two views of from_views; %g when left out." % anims.KEY_GAP, False),
        Param("smooth", "boolean", "Curve through the points (true, the normal) or go straight from one to the next.", False),
        Param("closed", "boolean", "Go back to the first point at the end; false when left out.", False),
        Param("steady", "boolean", "Move at one speed all the way and ignore the points' times; false when left out.", False),
        REPLACE,
    ),
)
def save(doc, name=None, path=None, from_views=None, seconds=None, smooth=None, closed=None, steady=None, replace=None) -> dict:
    if path is None and from_views is None:
        raise CommandError("Give a path with its keys, or from_views with the names of saved views.")
    return tools.said(_save, doc, path, name, from_views, seconds, smooth, closed, steady, bool(replace))


@command(
    "path.remove",
    "Delete Camera Path",
    "Remove a camera path from the model. Camera moves of animations that used it become free, in the same undo step.",
    params=(PATH,),
)
def remove(doc, path: str) -> dict:
    paths = anims.paths_of(doc.model)
    gone = paths.pop(tools.said(_at, paths, path))
    used = _users(doc, gone["id"])
    if used:
        held = anims.animations_of(doc.model)
        for anim in held:
            anim["camera"] = [i | {"source": {"kind": "free"}} if i["source"].get("path") == gone["id"] else i for i in anim["camera"]]
        anims.set_animations(doc.model, held)
    anims.set_paths(doc.model, paths)
    doc.label = "Delete camera path %s" % gone["name"]
    return {"removed": gone["name"], "id": gone["id"], "count": len(paths), "freed_in": [a["name"] for a in used]}


def _orbit(doc, name, turns, height, height_to, distance, count, seconds, fov, replace) -> dict:
    around = anims.number(1.0 if turns is None else turns, *anims.TURNS, "turns")
    if abs(around) < 0.05:
        raise AnimationProblem("turns is at least 0.05 either way, such as 1 for once round or -1 for the other way.")
    low = anims.number(25.0 if height is None else height, *anims.RISE, "height")
    high = low if height_to is None else anims.number(height_to, *anims.RISE, "height_to")
    away = anims.number(1.0 if distance is None else distance, *anims.AWAY, "distance")
    lens = anims.number(camera.FOV if fov is None else fov, *anims.FOV, "fov")
    whole = anims.number(max(4.0, 8.0 * abs(around)) if seconds is None else seconds, 0.5, anims.AT[1], "seconds")
    points = max(4, min(anims.KEYS_MAX, math.ceil(abs(around) * KEYS_A_TURN))) if count is None else count
    if not 3 <= points <= anims.KEYS_MAX:
        raise AnimationProblem("count is 3 to %d, not %d." % (anims.KEYS_MAX, points))
    if points < 3 * abs(around):
        raise AnimationProblem("count is at least 3 for each turn, so %d for %g turns." % (math.ceil(3 * abs(around)), around))
    closed = low == high and abs(abs(around) - 1.0) < 1e-9
    middle, radius = tools.box(doc)
    centre = camera.scene(middle)
    reach = min(max(radius * FIT / math.sin(math.radians(lens) / 2) * away, camera.NEAREST), camera.FARTHEST / 2)
    pose = camera.scene_pose(current(doc)[0])
    back = np.asarray(pose["position"]) - np.asarray(pose["target"])
    first = math.atan2(back[2], back[0]) if math.hypot(back[0], back[2]) > 1e-6 else math.pi * 0.75
    spans = points if closed else points - 1
    keys = []
    for n in range(points):
        share = n / spans
        turn = first - 2 * math.pi * around * share
        rise = math.radians(low + (high - low) * share)
        spot = centre + reach * np.asarray((math.cos(rise) * math.cos(turn), math.sin(rise), math.cos(rise) * math.sin(turn)))
        keys.append({"position": anims.from_scene_place(spot), "target": list(middle), "fov": lens, "at": round(whole * share, 4)})
    made = {"smooth": True, "closed": closed, "steady": True, "keys": keys, "name": name}
    return _keep(doc, made, replace)


@command(
    "path.orbit",
    "Make Orbit Path",
    "Make a camera path that rings the submodel being edited, starting from the side the camera is on. One turn at one height closes on itself; more turns, part of a turn or height_to make a spiral. One undo step.",
    params=(
        NAME,
        Param("turns", "number", "Times round, -20 to 20; less than 0 goes the other way; 1 when left out.", False),
        Param("height", "number", "How high the camera stands, in degrees above the model's middle, -85 to 85; 25 when left out.", False),
        Param("height_to", "number", "The height at the end, for a rising or falling path; the same height when left out.", False),
        Param("distance", "number", "1 fits the whole model in view; 0.5 is twice as near; 0.1 to 10.", False),
        Param("count", "integer", "How many points, 3 to %d; %d a turn when left out." % (anims.KEYS_MAX, KEYS_A_TURN), False),
        Param("seconds", "number", "How long the whole path takes; 8 a turn when left out.", False),
        Param("fov", "number", "The field of view in degrees; 40 when left out.", False),
        REPLACE,
    ),
)
def orbit(doc, name=None, turns=None, height=None, height_to=None, distance=None, count=None, seconds=None, fov=None, replace=None) -> dict:
    return tools.said(_orbit, doc, name, turns, height, height_to, distance, count, seconds, fov, bool(replace))


@command("path.reverse", "Reverse Camera Path", "Make a camera path run the other way, with its times turned round too. A closed path keeps its first point. One undo step.", params=(PATH,))
def reverse(doc, path: str) -> dict:
    paths = anims.paths_of(doc.model)
    at = tools.said(_at, paths, path)
    found = paths[at]
    keys = found["keys"]
    gaps = [b["at"] - a["at"] for a, b in zip(keys, keys[1:])]
    if found["closed"]:
        turned, gaps = [keys[0], *reversed(keys[1:])], [sum(gaps) / len(gaps), *reversed(gaps)][:len(gaps)]
    else:
        turned, gaps = list(reversed(keys)), list(reversed(gaps))
    when, out = 0.0, []
    for key, gap in zip(turned, [*gaps, 0.0]):
        out.append(key | {"at": round(when, 4)})
        when += gap
    paths[at] = found | {"keys": out}
    anims.set_paths(doc.model, paths)
    doc.label = "Reverse camera path %s" % found["name"]
    return {"reversed": found["name"], "id": found["id"], "path": anims.path_answer(paths[at])}
