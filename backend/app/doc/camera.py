from __future__ import annotations

import json
import math

import numpy as np

from app.ldraw import parse_line
from app.ldraw.formblocks import ORTHOGRAPHIC, PERSPECTIVE, Camera, SavedView, StepCamera, ViewMore
from app.mesh import from_scene, to_scene

from . import events
from .model import META

KEY = "camera"
FOV = 40.0
FOV_MIN, FOV_MAX = 10.0, 100.0
NEAREST, FARTHEST = 4.0, 2e5
ASPECT = 1.6
ASPECT_MIN, ASPECT_MAX = 0.05, 20.0
FIT_MARGIN = 1.12
PROJECTIONS = ("perspective", "orthographic")
VIEWS = ("corner", "front", "back", "left", "right", "top", "bottom")
NAME_MAX = 80
VIEWS_MAX = 100
FILM_HALF_HEIGHT = 12.0
LENS_MIN, LENS_MAX = 10.0, 138.0
MM_PER_LDU = 0.4
ROLL_MAX = 180.0
APERTURE_MIN, APERTURE_MAX = 0.7, 128.0
SHAPES = {"free": None, "16:9": 16 / 9, "9:16": 9 / 16, "1:1": 1.0, "4:3": 4 / 3, "page": 210 / 297}
MORE = {"aperture": 0.0, "focus_distance": 0.0, "shape": "free"}
OVERHEAD = np.array((0.0, 0.0, 1.0))
PLATE = (np.array((-320.0, 0.0, -320.0)), np.array((320.0, 8.0, 320.0)))
AIMS = {
    "front": ((0.0, 0.0, 1.0), (0.0, 1.0, 0.0)),
    "back": ((0.0, 0.0, -1.0), (0.0, 1.0, 0.0)),
    "left": ((-1.0, 0.0, 0.0), (0.0, 1.0, 0.0)),
    "right": ((1.0, 0.0, 0.0), (0.0, 1.0, 0.0)),
    "top": ((0.0, 1.0, 0.0), (0.0, 0.0, -1.0)),
    "bottom": ((0.0, -1.0, 0.0), (0.0, 0.0, -1.0)),
    "corner": ((-1.0, 0.85, 1.0), (0.0, 1.0, 0.0)),
}


class CameraProblem(ValueError):
    pass


def _round(values) -> list[float]:
    return [round(float(v), 3) + 0.0 for v in values]


def _vec(value, field: str) -> np.ndarray:
    v = np.asarray(value, dtype=np.float64).reshape(-1)
    if v.size != 3 or not np.all(np.isfinite(v)):
        raise CameraProblem("%s is three finite numbers." % field)
    return v


def _unit(v: np.ndarray) -> np.ndarray:
    size = float(np.linalg.norm(v))
    return v / size if size > 1e-12 else v


def scene(v) -> np.ndarray:
    return to_scene(np.asarray([v], dtype=np.float64))[0]


def ldraw(v) -> np.ndarray:
    return from_scene(np.asarray([v], dtype=np.float64))[0]


def make(position, focus, up=None, fov=None, projection=None, aspect=None) -> dict:
    p, f = _vec(position, "position"), _vec(focus, "focus")
    u = _vec(up if up is not None else (0.0, -1.0, 0.0), "up")
    reach = float(np.linalg.norm(p - f))
    if not NEAREST <= reach <= FARTHEST:
        raise CameraProblem("position and focus are %g to %g LDU apart, not %g." % (NEAREST, FARTHEST, round(reach, 3)))
    sight = (f - p) / reach
    side = u - sight * float(np.dot(u, sight))
    if float(np.linalg.norm(side)) < 1e-6 * max(1.0, float(np.linalg.norm(u))):
        raise CameraProblem("up is a direction that is not along the line from position to focus.")
    view = FOV if fov is None else float(fov)
    if not math.isfinite(view) or not FOV_MIN <= view <= FOV_MAX:
        raise CameraProblem("fov is %g to %g degrees, not %s." % (FOV_MIN, FOV_MAX, fov))
    shape = PERSPECTIVE.lower() if projection is None else str(projection).strip().lower()
    if shape not in PROJECTIONS:
        raise CameraProblem("projection is perspective or orthographic, not %s." % projection)
    wide = ASPECT if aspect is None else float(aspect)
    if not math.isfinite(wide) or not ASPECT_MIN <= wide <= ASPECT_MAX:
        wide = ASPECT
    return {"projection": shape, "fov": round(view, 3), "position": _round(p), "focus": _round(f), "up": _round(_unit(side)), "aspect": round(wide, 4)}


def from_record(record) -> dict | None:
    try:
        return make(record.position, record.focus, record.up, record.fov, record.projection.lower())
    except (CameraProblem, AttributeError):
        return None


def record_of(cam: dict) -> Camera:
    return Camera(projection=cam["projection"].upper(), fov=cam["fov"], position=tuple(cam["position"]), focus=tuple(cam["focus"]), up=tuple(cam["up"]))


def step_record(cam: dict) -> StepCamera:
    return StepCamera(projection=cam["projection"].upper(), fov=cam["fov"], position=tuple(cam["position"]), focus=tuple(cam["focus"]), up=tuple(cam["up"]))


def view_record(view: dict) -> SavedView:
    return SavedView(projection=view["projection"].upper(), fov=view["fov"], position=tuple(view["position"]), focus=tuple(view["focus"]), up=tuple(view["up"]), name=view["name"])


def line_of(model) -> str | None:
    cam = held(model)
    return record_of(cam).to_text() if cam else None


def held(model) -> dict | None:
    cam = model.get(KEY)
    if isinstance(cam, dict):
        return cam
    text = (model.meta.get("project") or {}).get("camera")
    if not text:
        return None
    try:
        record = parse_line(text)
    except ValueError:
        return None
    return from_record(record) if isinstance(record, Camera) else None


def views_of(model) -> list[dict]:
    found = (model.meta.get("project") or {}).get("views")
    return list(found) if isinstance(found, list) else []


def lens_of(fov: float) -> float:
    return round(FILM_HALF_HEIGHT / math.tan(math.radians(fov) / 2), 1)


def fov_of(lens: float) -> float:
    if not LENS_MIN <= lens <= LENS_MAX:
        raise CameraProblem("lens is %g to %g millimetres." % (LENS_MIN, LENS_MAX))
    return min(max(math.degrees(2 * math.atan(FILM_HALF_HEIGHT / lens)), FOV_MIN), FOV_MAX)


def _level(position, focus) -> tuple[np.ndarray, np.ndarray]:
    sight = _unit(_vec(focus, "focus") - _vec(position, "position"))
    top = np.array((0.0, -1.0, 0.0))
    top = top - sight * float(np.dot(top, sight))
    if float(np.linalg.norm(top)) < 1e-3:
        top = OVERHEAD - sight * float(np.dot(OVERHEAD, sight))
    top = _unit(top)
    return top, np.cross(sight, top)


def rolled(position, focus, roll: float) -> list[float]:
    if not -ROLL_MAX <= roll <= ROLL_MAX:
        raise CameraProblem("roll is -%g to %g degrees." % (ROLL_MAX, ROLL_MAX))
    top, right = _level(position, focus)
    a = math.radians(roll)
    return (top * math.cos(a) - right * math.sin(a)).tolist()


def roll_of(cam: dict) -> float:
    top, right = _level(cam["position"], cam["focus"])
    up = np.asarray(cam["up"], dtype=np.float64)
    turned = round(math.degrees(math.atan2(-float(np.dot(up, right)), float(np.dot(up, top)))), 1) + 0.0
    return 180.0 if turned == -180.0 else turned


def shape_name(value) -> str:
    chosen = str(value).strip().lower()
    if chosen not in SHAPES:
        raise CameraProblem("aspect is one of %s, not %s." % (", ".join(SHAPES), chosen[:40]))
    return chosen


def _amount(value, field: str, low: float, high: float) -> float:
    try:
        number = math.nan if isinstance(value, bool) else float(value)
    except (TypeError, ValueError, OverflowError):
        number = math.nan
    if number != 0 and not low <= number <= high:
        raise CameraProblem("%s is %g to %g, or 0 for %s." % (field, low, high, "everything sharp" if field == "aperture" else "the point the camera looks at"))
    return round(number, 3) + 0.0


def extra(field: str, value):
    if field == "aperture":
        return _amount(value, field, APERTURE_MIN, APERTURE_MAX)
    if field == "focus_distance":
        return _amount(value, field, NEAREST, FARTHEST)
    return shape_name(value)


def with_extras(view: dict, given: dict) -> dict:
    out = {k: v for k, v in view.items() if k not in MORE}
    for field, usual in MORE.items():
        value = extra(field, given[field]) if given.get(field) is not None else view.get(field, usual)
        if value != usual:
            out[field] = value
    return out


def ratio_of(view: dict) -> float | None:
    return SHAPES.get(view.get("shape", "free"))


def opening_of(view: dict) -> float:
    stop = view.get("aperture", 0.0)
    return round(lens_of(view["fov"]) / stop / MM_PER_LDU, 3) if stop else 0.0


def view_answer(view: dict) -> dict:
    return {
        "name": view["name"],
        "projection": view["projection"],
        "fov": view["fov"],
        "lens": lens_of(view["fov"]),
        "position": view["position"],
        "focus": view["focus"],
        "up": view["up"],
        "roll": roll_of(view),
        "aperture": view.get("aperture", 0.0),
        "opening": opening_of(view),
        "focus_distance": view.get("focus_distance", 0.0),
        "aspect": view.get("shape", "free"),
        "scene": scene_pose(view),
    }


def picture_pose(view: dict) -> dict:
    return scene_pose(view) | {
        "fov": view["fov"],
        "orthographic": view["projection"] == "orthographic",
        "name": view["name"],
        "aperture": view.get("aperture", 0.0),
        "opening": opening_of(view),
        "focus_distance": view.get("focus_distance", 0.0),
    }


def more_records(model) -> list[ViewMore]:
    out = []
    for view in views_of(model):
        said = {("aspect" if k == "shape" else k): view[k] for k in MORE if k in view}
        if said:
            out.append(ViewMore(text=json.dumps({"name": view["name"]} | said, ensure_ascii=False, separators=(",", ":"))))
    return out


def extras_by_name(records) -> dict[str, dict]:
    out: dict[str, dict] = {}
    for record in records:
        try:
            raw = json.loads(record.text)
        except (ValueError, RecursionError):
            continue
        if isinstance(raw, dict) and isinstance(raw.get("name"), str):
            out.setdefault(" ".join(raw["name"].split()).casefold(), raw)
    return out


def _said(raw: dict) -> dict:
    out = {}
    for field in MORE:
        value = raw.get("aspect" if field == "shape" else field)
        try:
            if value is not None:
                out[field] = extra(field, value)
        except CameraProblem:
            continue
    return out


def views_from_state(records, more=()) -> list[dict]:
    out = []
    said = extras_by_name(more)
    for record in records:
        cam = from_record(record)
        try:
            name = clean_name(record.name)
        except CameraProblem:
            continue
        if cam is not None and len(out) < VIEWS_MAX and find(out, name) < 0:
            cam.pop("aspect", None)
            out.append(with_extras({"name": name} | cam, _said(said.get(name.casefold(), {}))))
    return out


def scene_point(v) -> list[float]:
    return _round(scene(v))


def scene_pose(cam: dict) -> dict:
    return {
        "position": _round(scene(cam["position"])),
        "target": _round(scene(cam["focus"])),
        "up": _round(scene(cam["up"])),
    }


def answer(cam: dict, stored: bool) -> dict:
    p, f = np.asarray(cam["position"]), np.asarray(cam["focus"])
    return {
        "projection": cam["projection"],
        "fov": cam["fov"],
        "lens": lens_of(cam["fov"]),
        "position": cam["position"],
        "focus": cam["focus"],
        "up": cam["up"],
        "roll": roll_of(cam),
        "distance": round(float(np.linalg.norm(p - f)), 3),
        "stored": stored,
        "scene": scene_pose(cam),
    }


def from_scene_pose(position, target, up, fov, projection, aspect) -> dict:
    p, t, u = _vec(position, "position"), _vec(target, "target"), _vec(up, "up")
    return make(ldraw(p), ldraw(t), ldraw(u), fov, projection, aspect)


def _basis(back: np.ndarray, up: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    z = _unit(back)
    x = np.cross(up, z)
    if float(np.linalg.norm(x)) < 1e-9:
        x = np.cross((0.0, 0.0, 1.0) if abs(z[1]) > 0.9 else (0.0, 1.0, 0.0), z)
    x = _unit(x)
    return x, np.cross(z, x), z


def frame(low: np.ndarray, high: np.ndarray, back, up, fov: float, aspect: float) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    x, y, z = _basis(np.asarray(back, dtype=np.float64), np.asarray(up, dtype=np.float64))
    centre = (low + high) / 2
    tan_v = math.tan(math.radians(fov) / 2)
    tan_h = tan_v * aspect
    distance = 0.0
    for i in range(8):
        corner = np.array((high[0] if i & 1 else low[0], high[1] if i & 2 else low[1], high[2] if i & 4 else low[2])) - centre
        cx, cy, cz = float(np.dot(corner, x)), float(np.dot(corner, y)), float(np.dot(corner, z))
        distance = max(distance, cz + abs(cy) / tan_v, cz + abs(cx) / tan_h)
    distance = min(max(distance * FIT_MARGIN, NEAREST), FARTHEST)
    return centre + z * distance, centre, y


def aimed(name: str, low: np.ndarray, high: np.ndarray, like: dict | None) -> dict:
    back, up = AIMS[name]
    fov = like["fov"] if like else FOV
    aspect = like.get("aspect", ASPECT) if like else ASPECT
    position, target, top = frame(low, high, back, up, fov, aspect)
    return from_scene_pose(position, target, top, fov, like["projection"] if like else None, aspect)


def refit(cam: dict, low: np.ndarray, high: np.ndarray) -> dict:
    s = scene_pose(cam)
    back = np.asarray(s["position"]) - np.asarray(s["target"])
    position, target, top = frame(low, high, back, s["up"], cam["fov"], cam.get("aspect", ASPECT))
    return from_scene_pose(position, target, top, cam["fov"], cam["projection"], cam.get("aspect"))


def _turn(v: np.ndarray, axis: np.ndarray, degrees: float) -> np.ndarray:
    k = _unit(axis)
    a = math.radians(degrees)
    return v * math.cos(a) + np.cross(k, v) * math.sin(a) + k * float(np.dot(k, v)) * (1 - math.cos(a))


def orbit(cam: dict, yaw: float, pitch: float) -> dict:
    s = scene_pose(cam)
    target = np.asarray(s["target"])
    offset = np.asarray(s["position"]) - target
    up = np.asarray(s["up"])
    world = np.array((0.0, 1.0, 0.0))
    offset, up = _turn(offset, world, yaw), _turn(up, world, yaw)
    right = np.cross(up, offset)
    tipped, tipped_up = _turn(offset, right, -pitch), _turn(up, right, -pitch)
    if tipped_up[1] >= -1e-6:
        offset, up = tipped, tipped_up
    return from_scene_pose(target + offset, target, up, cam["fov"], cam["projection"], cam.get("aspect"))


def zoom(cam: dict, factor: float) -> dict:
    p, f = np.asarray(cam["position"]), np.asarray(cam["focus"])
    reach = float(np.linalg.norm(p - f))
    nearer = min(max(reach / factor, NEAREST), FARTHEST)
    return make(f + (p - f) * (nearer / reach), f, cam["up"], cam["fov"], cam["projection"], cam.get("aspect"))


def pan(cam: dict, right: float, up: float) -> dict:
    p, f, u = np.asarray(cam["position"]), np.asarray(cam["focus"]), np.asarray(cam["up"])
    across = _unit(np.cross(f - p, u))
    shift = across * right + _unit(u) * up
    return make(p + shift, f + shift, u, cam["fov"], cam["projection"], cam.get("aspect"))


def store(model, cam: dict) -> None:
    model.items[KEY] = cam


def announce(cam: dict, client: str | None = None, slide: bool = True) -> None:
    events.publish({"type": "camera", "camera": answer(cam, True), "client": client, "slide": slide})


def clean_name(text: str, field: str = "name") -> str:
    name = " ".join("".join(ch for ch in str(text) if ch.isprintable() or ch.isspace()).split())
    if not 1 <= len(name) <= NAME_MAX:
        raise CameraProblem("%s is 1 to %d characters." % (field, NAME_MAX))
    return name


def find(views: list[dict], name: str) -> int:
    folded = " ".join(str(name).split()).casefold()
    return next((i for i, v in enumerate(views) if v["name"].casefold() == folded), -1)


def next_name(views: list[dict], word: str = "View") -> str:
    n = len(views) + 1
    while find(views, "%s %d" % (word, n)) >= 0:
        n += 1
    return "%s %d" % (word, n)


def set_views(model, views: list[dict]) -> None:
    meta = model.writable(META)
    meta["project"] = dict(meta.get("project") or {}) | {"views": views}
