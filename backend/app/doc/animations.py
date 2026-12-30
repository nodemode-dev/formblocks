from __future__ import annotations

import copy
import difflib
import json
import math
import re

from app.ldraw.formblocks import AnimationLine, PathLine, strict_json

from . import camera
from .model import META, PLACE, SUB

EASES = ("linear", "in", "out", "in-out", "bounce", "spring", "back")
ORDERS = ("build", "bottom-up", "top-down", "inside-out", "outside-in", "left-right", "front-back", "colour", "random")
GROUPS = ("part", "step", "layer", "colour")
SPACES = ("view", "model")
EDGES = ("part", "accent")
JOINS = ("cut", "fade", "overlap")
SCOPES = ("all", "steps", "colours", "parts")
SOURCES = ("path", "view", "orbit", "follow", "free")
STILL = "still"
CUSTOM = "custom:"

ANIMATIONS_MAX = 50
CLIPS_MAX = 60
CAMERA_MAX = 60
PATHS_MAX = 50
KEYS_MIN, KEYS_MAX = 2, 200
COLOURS_MAX = 256
PARTS_MAX = 25000
NAME_MAX = 80
TEXT_MAX = 400
LENGTH = (0.1, 600.0)
SPEED = (0.25, 4.0)
DELAY = (0.0, 60.0)
JOIN = (0.0, 30.0)
START = (0.0, 3600.0)
BLEND = (0.0, 30.0)
TURNS = (-20.0, 20.0)
RISE = (-85.0, 85.0)
AWAY = (0.1, 10.0)
AT = (0.0, 3600.0)
FOV = (camera.FOV_MIN, camera.FOV_MAX)
END_HOLD = 2.0
KEY_GAP = 2.0
EXTRA_DEPTH = 6
EXTRA_SIZE = 8192

ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]{0,63}")
ANSWER_ONLY = frozenset({"types", "paths", "views", "notes", "scene", "submodel", "seconds", "used_by", "builtIn"})
MOVES = (("across", -5000.0, 5000.0, 0.0), ("up", -5000.0, 5000.0, 0.0), ("toward", -5000.0, 5000.0, 0.0))
RECIPE_NUMBERS = (
    ("each", 0.05, 60.0, 0.8), ("overlap", 0.0, 0.95, 0.8), ("pause", 0.0, 30.0, 0.0), ("outward", -5000.0, 5000.0, 0.0), ("scatter", 0.0, 5000.0, 0.0),
    ("spiral", -10.0, 10.0, 0.0), ("spin", -3600.0, 3600.0, 0.0), ("tip", -360.0, 360.0, 0.0), ("size", 0.0, 5.0, 1.0), ("opacity", 0.0, 1.0, 1.0), ("dim", 0.0, 1.0, 0.0),
)
RECIPE_WORDS = (("order", ORDERS, "build"), ("group", GROUPS, "part"), ("ease", EASES, "out"), ("edges", EDGES, "part"))


class AnimationProblem(ValueError):
    pass


def kinds() -> list[str]:
    from app.services import play

    return play.IDS


def shown(value) -> str:
    try:
        text = "nothing" if value is None else str(value) if isinstance(value, (str, int, float)) else "a list" if isinstance(value, list) else "an object" if isinstance(value, dict) else str(value)
    except ValueError:
        return "a number that long"
    text = "".join(c if c.isprintable() else " " for c in text)
    return text if len(text) <= 40 else text[:37] + "..."


def number(value, low: float, high: float, field: str) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise AnimationProblem("%s is a number from %g to %g, not %s." % (field, low, high, shown(value)))
    if not low <= value <= high:
        raise AnimationProblem("%s is %g to %g, not %s." % (field, low, high, shown(value)))
    return round(float(value), 4) + 0.0


def switch(value, field: str) -> bool:
    if not isinstance(value, bool):
        raise AnimationProblem("%s is true or false, not %s." % (field, shown(value)))
    return value


def word(value, words, field: str) -> str:
    if not isinstance(value, str) or value.strip().lower() not in words:
        raise AnimationProblem("%s is one of %s, not %s." % (field, ", ".join(words), shown(value)))
    return value.strip().lower()


def obj(value, field: str) -> dict:
    if not isinstance(value, dict):
        raise AnimationProblem("%s is an object, not %s." % (field, shown(value)))
    return value


def listed(value, most: int, field: str) -> list:
    if not isinstance(value, list):
        raise AnimationProblem("%s is a list, not %s." % (field, shown(value)))
    if len(value) > most:
        raise AnimationProblem("%s holds at most %d, not %d." % (field, most, len(value)))
    return value


def clean_name(value, field: str = "name", most: int = NAME_MAX) -> str:
    if not isinstance(value, str):
        raise AnimationProblem("%s is text of 1 to %d characters." % (field, most))
    name = " ".join("".join(c for c in value if c.isprintable() or c.isspace()).split())
    if not 1 <= len(name) <= most:
        raise AnimationProblem("%s is 1 to %d characters." % (field, most))
    return name


def clean_text(value, field: str = "description") -> str:
    if value is None or value == "":
        return ""
    if isinstance(value, str) and not value.strip():
        return ""
    return clean_name(value, field, TEXT_MAX)


def _depth(value, left: int) -> bool:
    if isinstance(value, dict):
        return left > 0 and all(isinstance(k, str) and _depth(v, left - 1) for k, v in value.items())
    if isinstance(value, list):
        return left > 0 and all(_depth(v, left - 1) for v in value)
    return True


def extras(raw: dict, known, field: str) -> dict:
    """Fields a later FormBlocks may have written: kept as they are when small and plain."""
    out = {k: v for k, v in raw.items() if k not in known and k not in ANSWER_ONLY}
    if not out:
        return {}
    try:
        good = _depth(out, EXTRA_DEPTH) and len(json.dumps(out, ensure_ascii=False, allow_nan=False).encode("utf-8")) <= EXTRA_SIZE
    except (ValueError, TypeError, RecursionError):
        good = False
    if not good:
        raise AnimationProblem("%s has fields FormBlocks does not know (%s) that are too large or not plain JSON." % (field, ", ".join(shown(k) for k in list(out)[:3])))
    return copy.deepcopy(out)


def clean_recipe(raw, field: str = "recipe") -> dict:
    raw = obj(raw, field)
    out: dict = {}
    for name, words, normal in RECIPE_WORDS:
        out[name] = word(raw.get(name, normal), words, "%s of %s" % (name, field))
    for name, low, high, normal in RECIPE_NUMBERS:
        out[name] = number(raw.get(name, normal), low, high, "%s of %s" % (name, field))
    came = obj(raw.get("from", {}), "from of %s" % field)
    out["from"] = {name: number(came.get(name, normal), low, high, "from %s of %s" % (name, field)) for name, low, high, normal in MOVES}
    out["from"]["space"] = word(came.get("space", "view"), SPACES, "from space of %s" % field)
    out["ghost"] = switch(raw.get("ghost", False), "ghost of %s" % field)
    return {k: out[k] for k in ("order", "group", "each", "overlap", "pause", "from", "outward", "scatter", "spiral", "spin", "tip", "size", "opacity", "ease", "edges", "dim", "ghost")}


def clean_type(raw, field: str = "type") -> dict:
    raw = obj(raw, field)
    tid = raw.get("id")
    if not isinstance(tid, str) or not ID.fullmatch(tid):
        raise AnimationProblem("id of %s is letters, digits and hyphens, not %s." % (field, shown(tid)))
    return {"id": tid, "name": clean_name(raw.get("name"), "name of %s" % field), "description": clean_text(raw.get("description"), "description of %s" % field), "builtIn": False, "recipe": clean_recipe(raw.get("recipe"), "recipe of %s" % field)}


def clean_clip_type(value, field: str) -> str:
    if isinstance(value, str):
        text = value.strip()
        if text.lower() in kinds() or text.lower() == STILL:
            return text.lower()
        if text.startswith(CUSTOM) and ID.fullmatch(text[len(CUSTOM):]):
            return text
    raise AnimationProblem("%s is a Play Build kind, still, or custom: and a type's id, not %s." % (field, shown(value)))


def _whole(value, field: str, low: int, high: int) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
        raise AnimationProblem("%s is a whole number from %d to %d, not %s." % (field, low, high, shown(value)))
    return value


def _steps(value, fraction: bool, count: int | None, field: str) -> list:
    if not isinstance(value, (list, tuple)) or len(value) != 2:
        raise AnimationProblem("steps of %s is the first and the last step, such as [1, 4]." % field)
    if fraction:
        a, b = (number(v, 0.0, 1.0, "steps of %s" % field) for v in value)
    else:
        a, b = (_whole(v, "steps of %s" % field, 1, 1000000) for v in value)
        if count is not None:
            if a > count:
                raise AnimationProblem("steps of %s starts at step %d, but there %s." % (field, a, "is 1 step" if count == 1 else "are %d steps" % count))
            b = min(b, count) if a <= b else b
    if a > b:
        raise AnimationProblem("steps of %s goes from a lower step to a higher one, not %s to %s." % (field, shown(value[0]), shown(value[1])))
    return [a, b]


def clean_scope(raw, field: str, parts_of=None, count: int | None = None, fraction: bool = False) -> dict:
    raw = obj(raw if raw is not None else {"what": "all"}, "scope of %s" % field)
    what = word(raw.get("what", "all"), SCOPES, "what of the scope of %s" % field)
    out: dict = {"what": what}
    if what == "steps":
        out["steps"] = _steps(raw.get("steps"), fraction, count, field)
    elif what == "colours":
        found = listed(raw.get("colours"), COLOURS_MAX, "colours of %s" % field)
        out["colours"] = list(dict.fromkeys(_whole(c, "a colour of %s" % field, 0, 0x7FFFFFFF) for c in found))
    elif what == "parts":
        out["parts"] = (parts_of or _plain_parts)(raw.get("parts"), field)
    return out | extras(raw, ("what", "steps", "colours", "parts"), "scope of %s" % field)


def _plain_parts(value, field: str) -> list[str]:
    found = listed(value if value is not None else [], PARTS_MAX, "parts of %s" % field)
    if any(not isinstance(p, str) for p in found):
        raise AnimationProblem("parts of %s are part ids such as p12." % field)
    return list(dict.fromkeys(found))


def fresh(taken, letter: str) -> str:
    n = 1
    while "%s%d" % (letter, n) in taken:
        n += 1
    return "%s%d" % (letter, n)


def _id(value, taken: set, letter: str) -> str:
    chosen = value if isinstance(value, str) and ID.fullmatch(value) and value not in taken else fresh(taken, letter)
    taken.add(chosen)
    return chosen


CLIP_FIELDS = ("id", "type", "scope", "length", "speed", "reverse", "delay", "hold", "join")
ITEM_FIELDS = ("id", "start", "length", "ease", "blend", "source")
ANIMATION_FIELDS = ("id", "name", "clips", "camera", "loop", "endHold", "moves")
SOURCE_FIELDS = {"path": ("path", "reverse"), "view": ("view",), "orbit": ("turns", "height", "distance"), "follow": ("distance",), "free": ()}


def clean_clip(raw, field: str, taken: set, **scope) -> dict:
    if isinstance(raw, str):
        raw = {"type": raw}
    raw = obj(raw, field)
    join = raw.get("join")
    join = {"how": join} if isinstance(join, str) else obj({} if join is None else join, "join of %s" % field)
    how = word(join.get("how", "cut"), JOINS, "join of %s" % field)
    length = raw.get("length")
    return {
        "id": _id(raw.get("id"), taken, "c"),
        "type": clean_clip_type(raw.get("type"), "type of %s" % field),
        "scope": clean_scope(raw.get("scope"), field, **scope),
        "length": None if length is None else number(length, *LENGTH, "length of %s" % field),
        "speed": number(raw.get("speed", 1.0), *SPEED, "speed of %s" % field),
        "reverse": switch(raw.get("reverse", False), "reverse of %s" % field),
        "delay": number(raw.get("delay", 0.0), *DELAY, "delay of %s" % field),
        "hold": number(raw.get("hold", 0.0), *DELAY, "hold of %s" % field),
        "join": {"how": how, "seconds": number(join.get("seconds", 0.0 if how == "cut" else 0.5), *JOIN, "join seconds of %s" % field)},
    } | extras(raw, CLIP_FIELDS, field)


def clean_source(raw, field: str) -> dict:
    raw = {"kind": raw} if isinstance(raw, str) else obj(raw, "source of %s" % field)
    kind = word(raw.get("kind"), SOURCES, "source kind of %s" % field)
    out: dict = {"kind": kind}
    if kind == "path":
        if not isinstance(raw.get("path"), str) or not raw["path"].strip():
            raise AnimationProblem("path of %s names a camera path." % field)
        out["path"] = clean_name(raw["path"], "path of %s" % field)
        if raw.get("reverse") is not None:
            out["reverse"] = switch(raw["reverse"], "reverse of %s" % field)
    elif kind == "view":
        out["view"] = clean_name(raw.get("view"), "view of %s" % field)
    elif kind == "orbit":
        out["turns"] = number(raw.get("turns", 1.0), *TURNS, "turns of %s" % field)
        out["height"] = number(raw.get("height", 25.0), *RISE, "height of %s" % field)
        out["distance"] = number(raw.get("distance", 1.0), *AWAY, "distance of %s" % field)
    elif kind == "follow":
        out["distance"] = number(raw.get("distance", 1.0), *AWAY, "distance of %s" % field)
    return out | extras(raw, ("kind", *SOURCE_FIELDS[kind]), "source of %s" % field)


def clean_item(raw, field: str, taken: set) -> dict:
    raw = obj(raw, field)
    return {
        "id": _id(raw.get("id"), taken, "m"),
        "start": number(raw.get("start", 0.0), *START, "start of %s" % field),
        "length": number(raw.get("length", 4.0), *LENGTH, "length of %s" % field),
        "ease": word(raw.get("ease", "in-out"), EASES, "ease of %s" % field),
        "blend": number(raw.get("blend", 0.5), *BLEND, "blend of %s" % field),
        "source": clean_source(raw.get("source"), field),
    } | extras(raw, ITEM_FIELDS, field)


def clean(raw, parts_of=None, count: int | None = None, fraction: bool = False) -> dict:
    raw = obj(raw, "animation")
    aid = raw.get("id")
    taken: set = set()
    clips = [clean_clip(c, "clip %d" % (n + 1), taken, parts_of=parts_of, count=count, fraction=fraction) for n, c in enumerate(listed(raw.get("clips", []), CLIPS_MAX, "clips"))]
    if not clips:
        raise AnimationProblem("clips holds at least one clip, such as rain.")
    from . import movement

    moves = movement.clean_moves(raw.get("moves") or [], parts_of or _plain_parts)
    taken = set()
    items = [clean_item(c, "camera move %d" % (n + 1), taken) for n, c in enumerate(listed(raw.get("camera", []), CAMERA_MAX, "camera"))]
    return {
        "id": aid if isinstance(aid, str) and ID.fullmatch(aid) else "",
        "name": clean_name(raw.get("name")),
        "clips": clips,
        "camera": sorted(items, key=lambda i: i["start"]),
        "loop": switch(raw.get("loop", False), "loop"),
        "endHold": number(raw.get("endHold", END_HOLD), *DELAY, "endHold"),
    } | ({"moves": moves} if moves else {}) | extras(raw, ANIMATION_FIELDS, "the animation")


KEY_FIELDS = ("position", "target", "fov", "at")
PATH_FIELDS = ("id", "name", "smooth", "closed", "steady", "keys")


def _place(value, field: str, limit: float, digits: int = 3) -> list[float]:
    if not isinstance(value, (list, tuple)) or len(value) != 3:
        raise AnimationProblem("%s is three numbers." % field)
    return [round(float(v), digits) + 0.0 for v in value if number(v, -limit, limit, field) is not None]


def clean_keys(raw, turn=None, relative: bool = False) -> list[dict]:
    found = listed(raw, KEYS_MAX, "keys")
    if len(found) < KEYS_MIN:
        raise AnimationProblem("A camera path has %d to %d points, not %d." % (KEYS_MIN, KEYS_MAX, len(found)))
    out: list[dict] = []
    limit, digits = (1000.0, 5) if relative else (camera.FARTHEST, 3)
    nearest = 0.0 if relative else camera.NEAREST
    for n, key in enumerate(found):
        field = "point %d" % (n + 1)
        key = obj(key, field)
        position, target = (_place(key.get(name), "%s of %s" % (name, field), limit, digits) for name in ("position", "target"))
        if math.dist(position, target) < nearest:
            raise AnimationProblem("position and target of %s are at least %g LDU apart." % (field, nearest))
        if turn is not None:
            position, target = turn(position), turn(target)
        before = out[-1]["at"] if out else None
        at = number(key["at"], *AT, "at of %s" % field) if key.get("at") is not None else 0.0 if before is None else min(before + KEY_GAP, AT[1])
        if before is not None and at <= before:
            raise AnimationProblem("at of %s comes after the point before it, at %g seconds, not %g." % (field, before, at))
        out.append({"position": position, "target": target, "fov": number(key.get("fov", camera.FOV), *FOV, "fov of %s" % field), "at": at} | extras(key, KEY_FIELDS, field))
    first = out[0]["at"]
    for key in out:
        key["at"] = round(key["at"] - first, 4) + 0.0
    return out


def from_scene_place(value) -> list[float]:
    return [round(float(v), 3) + 0.0 for v in camera.ldraw(value)]


def to_scene_place(value) -> list[float]:
    return [round(float(v), 3) + 0.0 for v in camera.scene(value)]


def clean_path(raw, relative: bool = False) -> dict:
    raw = obj(raw, "path")
    pid = raw.get("id")
    keys, turn = raw.get("keys"), None
    if keys is None and isinstance(raw.get("scene"), dict):
        keys, turn = raw["scene"].get("keys"), from_scene_place
    if keys is None:
        raise AnimationProblem("keys lists the path's points, each with a position and a target.")
    return {
        "id": pid if isinstance(pid, str) and ID.fullmatch(pid) else "",
        "name": clean_name(raw.get("name")),
        "smooth": switch(raw.get("smooth", True), "smooth"),
        "closed": switch(raw.get("closed", False), "closed"),
        "steady": switch(raw.get("steady", False), "steady"),
        "keys": clean_keys(keys, turn, relative),
    } | extras(raw, PATH_FIELDS, "the path")


def _project(model) -> dict:
    return model.meta.get("project") or {}


def _listed(model, field: str) -> list[dict]:
    found = _project(model).get(field)
    return found if isinstance(found, list) else []


def animations_of(model) -> list[dict]:
    return copy.deepcopy(_listed(model, "animations"))


def paths_of(model) -> list[dict]:
    return copy.deepcopy(_listed(model, "paths"))


def held(model) -> tuple:
    return _listed(model, "animations"), _listed(model, "paths")


def _put(model, **fields) -> None:
    meta = model.writable(META)
    meta["project"] = dict(meta.get("project") or {}) | fields


def set_animations(model, animations: list[dict]) -> None:
    _put(model, animations=animations)


def set_paths(model, paths: list[dict]) -> None:
    _put(model, paths=paths)


def find(items: list[dict], ref) -> int:
    text = " ".join(str(ref).split())
    at = next((i for i, v in enumerate(items) if v["id"] == text), -1)
    return at if at >= 0 else next((i for i, v in enumerate(items) if v["name"].casefold() == text.casefold()), -1)


def free_name(items: list[dict], name: str, but: str | None = None) -> str:
    taken = {v["name"].casefold() for v in items if v["id"] != but}
    if name.casefold() not in taken:
        return name
    n = 2
    while True:
        tail = " %d" % n
        made = name[:NAME_MAX - len(tail)].rstrip() + tail
        if made.casefold() not in taken:
            return made
        n += 1


def parts_in(model):
    def check(value, field: str) -> list[str]:
        found = _plain_parts(value, field)
        lost = next((p for p in found if model.placement(p) is None), None)
        if lost is not None:
            raise AnimationProblem("parts of %s: there is no part %s in the open model." % (field, shown(lost)))
        return found

    return check


def used_types(anim: dict) -> list[str]:
    return list(dict.fromkeys(c["type"][len(CUSTOM):] for c in anim["clips"] if c["type"].startswith(CUSTOM)))


def home(model, anim: dict) -> str:
    key = anim.get("submodel")
    return key if isinstance(key, str) and model.submodel(key) is not None else model.main


def _type_library() -> dict[str, dict]:
    from app.services import anim_library

    return anim_library.types_by_id()


def snapshot(anim: dict, known: dict[str, dict], before: list[dict]) -> list[dict]:
    """The person's own types an animation uses, kept with it so the model plays alike on another computer."""
    old = {t["id"]: t for t in before}
    found = [known.get(tid) or old.get(tid) for tid in used_types(anim)]
    return [copy.deepcopy(t) for t in found if t is not None and not t.get("builtIn")]


def _dump(value) -> str:
    return json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":"))


def _parts_out(model, ids: list[str]) -> dict:
    order: dict[str, dict[str, int]] = {}
    out: dict[str, list[int]] = {}
    for pid in ids:
        found = model.where(pid)
        if found is None:
            continue
        key = found[0]
        if key not in order:
            order[key] = {p: n for n, p in enumerate(model.ids(key))}
        out.setdefault(model.name_of(key), []).append(order[key][pid])
    return out


def records(model) -> list[AnimationLine | PathLine]:
    animations, paths = held(model)
    out: list = [PathLine(text=_dump(p)) for p in paths]
    if animations:
        known = _type_library() if any(a.get("types") for a in animations) else {}
        for anim in copy.deepcopy(animations):
            key = home(model, anim)
            anim.pop("submodel", None)
            types = snapshot(anim, known, anim.pop("types", []))
            for clip in anim["clips"]:
                if clip["scope"]["what"] == "parts":
                    clip["scope"]["parts"] = _parts_out(model, clip["scope"]["parts"])
            for track in anim.get("moves") or []:
                track["parts"] = _parts_out(model, track["parts"])
            if key != model.main:
                anim["submodel"] = model.name_of(key)
            if types:
                anim["types"] = [{k: v for k, v in t.items() if k != "builtIn"} for t in types]
            out.append(AnimationLine(text=_dump(anim)))
    for name, text in _project(model).get("animation_lines") or []:
        out.append((AnimationLine if name == "ANIMATION" else PathLine)(text=text))
    return out


def _parts_back(model):
    def read(value, field: str) -> list[str]:
        out: list[str] = []
        for name, places in obj(value, "parts of %s" % field).items():
            key = model.find(name)
            if key is None:
                continue
            ids = model.ids(key)
            out += [ids[n] for n in listed(places, PARTS_MAX, "parts of %s" % field) if isinstance(n, int) and not isinstance(n, bool) and 0 <= n < len(ids)]
        return list(dict.fromkeys(out))

    return read


def _read_animation(model, raw: dict) -> dict:
    found = model.find(raw["submodel"]) if isinstance(raw.get("submodel"), str) else None
    anim = clean(raw, _parts_back(model))
    anim["submodel"] = found or model.main
    types = [clean_type(t, "type %d" % (n + 1)) for n, t in enumerate(listed(raw.get("types", []), CLIPS_MAX, "types"))]
    anim["types"] = snapshot(anim, {}, types)
    return anim


def from_lines(model, lines) -> tuple[dict, list[str]]:
    """The animations and camera paths of a file; a line that does not fit is kept as it is and named in the report."""
    animations: list[dict] = []
    paths: list[dict] = []
    kept: list = []
    said: list[str] = []
    for line in lines:
        is_path = isinstance(line, PathLine)
        into, most, letter, title = (paths, PATHS_MAX, "r", "camera path") if is_path else (animations, ANIMATIONS_MAX, "a", "animation")
        name = ""
        try:
            raw = strict_json(line.text)
            name = shown(raw.get("name")) if isinstance(raw.get("name"), str) else ""
            made = clean_path(raw) if is_path else _read_animation(model, raw)
            if len(into) >= most:
                raise AnimationProblem("a model holds at most %d." % most)
        except (ValueError, TypeError, RecursionError) as err:
            kept.append(["PATH" if is_path else "ANIMATION", line.text])
            where = "line %d: " % line.line_no if line.line_no is not None else ""
            said.append("%sthe %s%s was not understood and is kept in the file as it is: %s" % (where, title, " " + name if name else "", err))
            continue
        taken = {v["id"] for v in into}
        if not made["id"] or made["id"] in taken:
            made["id"] = fresh(taken, letter)
        made["name"] = free_name(into, made["name"])
        into.append(made)
    out: dict = {}
    if animations:
        out["animations"] = animations
    if paths:
        out["paths"] = paths
    if kept:
        out["animation_lines"] = kept
    return out, said


def rename(model, old: str, new: str) -> None:
    if any(a.get("submodel") == old for a in _listed(model, "animations")):
        set_animations(model, [a | {"submodel": new} if a.get("submodel") == old else a for a in animations_of(model)])


def _ids(step: dict) -> list[str]:
    return [i for i in step["items"] if isinstance(i, str)]


def _origins(old: list[dict], new: list[dict]) -> tuple[list, list]:
    """For each new step the old step it came from, and for each old step the new step it went to, or None."""
    signs = [[(s.get("name"), tuple(_ids(s))) for s in side] for side in (old, new)]
    origin: list = [None] * len(new)
    forward: list = [None] * len(old)
    for tag, a0, a1, b0, b1 in difflib.SequenceMatcher(None, signs[0], signs[1], autojunk=False).get_opcodes():
        if tag == "equal" or tag == "replace" and a1 - a0 == b1 - b0:
            for k in range(a1 - a0):
                origin[b0 + k], forward[a0 + k] = a0 + k, b0 + k
    was = {pid: n for n, s in enumerate(old) for pid in _ids(s)}
    votes: list[dict] = [{} for _ in new]
    went: list[dict] = [{} for _ in old]
    for j, step in enumerate(new):
        for pid in _ids(step):
            if pid in was:
                votes[j][was[pid]] = votes[j].get(was[pid], 0) + 1
                went[was[pid]][j] = went[was[pid]].get(j, 0) + 1
    for j, v in enumerate(votes):
        if v:
            origin[j] = max(v, key=lambda i: (v[i], -i))
    for i, v in enumerate(went):
        if v:
            forward[i] = max(v, key=lambda j: (v[j], -j))
    return origin, forward


def _moved_range(steps: list[int], old_count: int, new_count: int, origin: list, forward: list) -> list[int] | None:
    """Where a range of steps is after steps were added, split, joined, moved or deleted."""
    low, high = steps[0] - 1, min(steps[1], old_count) - 1
    inside = [None if o is None else low <= o <= high for o in origin]
    if not any(inside):
        inside = [False] * new_count
        for i in range(low, high + 1):
            if forward[i] is not None:
                inside[forward[i]] = True
        if not any(inside):
            return None
    best, start, score = None, None, 0
    for j, hit in enumerate(inside):
        if hit:
            if start is None or score < 0:
                start, score = j, 0
            score += 1
            if best is None or (score, j - start) > (best[0], best[2] - best[1]):
                best = (score, start, j)
        elif hit is False:
            score -= 1
    first, last = best[1], best[2]
    if high == old_count - 1:
        while last + 1 < new_count and origin[last + 1] is None:
            last += 1
    return [first + 1, last + 1]


def follow(model, before: dict) -> None:
    """Keeps scopes and camera moves true after a change: deleted parts leave, step ranges move with their steps, a renamed view keeps its name here."""
    animations = _listed(model, "animations")
    if not animations:
        return
    maps: dict[str, tuple | None] = {}
    old_views = [v["name"] for v in ((before.get(META) or {}).get("project") or {}).get("views") or []]
    new_views = [v["name"] for v in _project(model).get("views") or []]
    gone, come = [v for v in old_views if v not in new_views], [v for v in new_views if v not in old_views]
    named = (gone[0], come[0]) if len(gone) == len(come) == 1 and len(old_views) == len(new_views) else None
    out, changed = [], False
    for anim in animations:
        key = home(model, anim)
        if key != anim.get("submodel"):
            anim, changed = anim | {"submodel": key}, True
        if key not in maps:
            was, now = before.get(SUB + key), model.submodel(key)
            same = was is None or was is now or [s["items"] for s in was["steps"]] == [s["items"] for s in now["steps"]]
            maps[key] = None if same else (len(was["steps"]), len(now["steps"]), *_origins(was["steps"], now["steps"]))
        clips = []
        for clip in anim["clips"]:
            scope = clip["scope"]
            if scope["what"] == "parts" and any(PLACE + p not in model.items for p in scope["parts"]):
                scope = scope | {"parts": [p for p in scope["parts"] if PLACE + p in model.items]}
            elif scope["what"] == "steps" and maps[key] is not None:
                moved = _moved_range(scope["steps"], *maps[key])
                rest = {k: v for k, v in scope.items() if k not in ("what", "steps")}
                scope = rest | ({"what": "parts", "parts": []} if moved is None else {"what": "steps", "steps": moved})
            clips.append(clip if scope == clip["scope"] else clip | {"scope": scope})
        items = [i | {"source": i["source"] | {"view": named[1]}} if named and i["source"].get("view") == named[0] else i for i in anim["camera"]]
        moves = anim.get("moves") or []
        if any(PLACE + p not in model.items for t in moves for p in t["parts"]):
            left = [t | {"parts": [p for p in t["parts"] if PLACE + p in model.items]} for t in moves]
            anim, changed = anim | {"moves": [t for t in left if t["parts"]]}, True
        if clips != anim["clips"] or items != anim["camera"]:
            anim, changed = anim | {"clips": clips, "camera": items}, True
        out.append(anim)
    if changed:
        set_animations(model, copy.deepcopy(out))


def answer(model, anim: dict) -> dict:
    out = copy.deepcopy({k: v for k, v in anim.items() if k != "types"})
    out["submodel"] = model.name_of(home(model, anim))
    return out


def path_answer(path: dict) -> dict:
    out = copy.deepcopy(path)
    keys = out["keys"]
    out["seconds"] = keys[-1]["at"]
    out["scene"] = {"keys": [{"position": to_scene_place(k["position"]), "target": to_scene_place(k["target"]), "fov": k["fov"], "at": k["at"]} for k in keys]}
    return out


def view_answer(view: dict) -> dict:
    return copy.deepcopy(view) | {"scene": camera.scene_pose(view)}


def sequence(model, key: str, anim: dict, known: dict[str, dict]) -> dict:
    """Everything a window needs to draw an animation: its types, paths and cameras, with what is missing made plain."""
    out = answer(model, anim)
    count = model.step_count(key)
    notes: list[str] = []
    if key != home(model, anim):
        notes.append("This animation was made for %s; its steps are taken as the steps of %s." % (model.name_of(home(model, anim)), model.name_of(key)))
    own = {t["id"]: t for t in anim.get("types") or []}
    types: dict[str, dict] = {}
    for n, clip in enumerate(out["clips"], 1):
        scope = clip["scope"]
        if scope["what"] == "steps":
            first, last = scope["steps"]
            if first > count:
                clip["scope"] = {"what": "parts", "parts": []}
                notes.append("Clip %d is for steps %d to %d, which are not there, so it moves nothing." % (n, first, last))
            else:
                scope["steps"] = [first, min(last, count)]
        if clip["type"].startswith(CUSTOM):
            tid = clip["type"][len(CUSTOM):]
            found = known.get(tid) or own.get(tid)
            if found is None:
                clip["type"] = STILL
                notes.append("Clip %d uses an animation type that is not on this computer, so its parts stand still." % n)
            else:
                types[tid] = copy.deepcopy(found)
    paths: dict[str, dict] = {}
    views: dict[str, dict] = {}
    all_paths, all_views = paths_of(model), camera.views_of(model)
    for n, item in enumerate(out["camera"], 1):
        source = item["source"]
        if source["kind"] == "path":
            at = find(all_paths, source["path"])
            if at < 0:
                item["source"] = {"kind": "free"}
                notes.append("Camera move %d uses a camera path that is not in the model, so the camera stays free." % n)
            else:
                source["path"] = all_paths[at]["id"]
                paths[source["path"]] = path_answer(all_paths[at])
        elif source["kind"] == "view":
            at = camera.find(all_views, source["view"])
            if at < 0:
                item["source"] = {"kind": "free"}
                notes.append("Camera move %d uses the saved view %s, which is not in the model, so the camera stays free." % (n, source["view"]))
            else:
                source["view"] = all_views[at]["name"]
                views[source["view"]] = view_answer(all_views[at])
    return {"animation": out, "submodel": model.name_of(key), "types": list(types.values()), "paths": list(paths.values()), "views": list(views.values()), "notes": notes}
