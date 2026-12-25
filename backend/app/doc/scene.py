from __future__ import annotations

import json
import math

from app.ldraw.formblocks import SceneLine

from . import lights
from .model import META

SHADOWS = ("off", "low", "medium", "high")
BACKGROUNDS = ("display", "studio", "sky", "dark", "white")
AMBIENT_MAX = 200.0
EXPOSURE_MAX = 3.0
DEFAULTS = {"studio": True, "ambient": 100.0, "exposure": 0.0, "shadows": "off", "background": "display"}
LIT_SHADOWS = "medium"
PLAIN = ("studio", "ambient", "exposure", "background")
RIG_BACKGROUNDS = ("display", "sky", "dark")


class SceneProblem(ValueError):
    pass


def _switch(value, field: str) -> bool:
    if not isinstance(value, bool):
        raise SceneProblem("%s is true or false." % field)
    return value


def _amount(value, field: str, low: float, high: float, places: int) -> float:
    try:
        number = math.nan if isinstance(value, bool) else float(value)
    except (TypeError, ValueError, OverflowError):
        number = math.nan
    if not low <= number <= high:
        raise SceneProblem("%s is %g to %g." % (field, low, high))
    return round(number, places) + 0.0


def _choice(value, field: str, allowed: tuple[str, ...]) -> str:
    chosen = str(value).strip().lower()
    if chosen not in allowed:
        raise SceneProblem("%s is one of %s, not %s." % (field, ", ".join(allowed), chosen[:40]))
    return chosen


CLEAN = {
    "studio": lambda v: _switch(v, "studio"),
    "ambient": lambda v: _amount(v, "ambient", 0.0, AMBIENT_MAX, 1),
    "exposure": lambda v: _amount(v, "exposure", -EXPOSURE_MAX, EXPOSURE_MAX, 2),
    "shadows": lambda v: _choice(v, "shadows", SHADOWS),
    "background": lambda v: _choice(v, "background", BACKGROUNDS),
    "lights": lambda v: _switch(v, "lights"),
}


def kept(model) -> dict:
    found = (model.meta.get("project") or {}).get("scene")
    return dict(found) if isinstance(found, dict) else {}


def settings_of(model) -> dict:
    held = kept(model)
    return DEFAULTS | held | {"lights": held.get("lights", not lights.lights_of(model))}


def keep(model, held: dict) -> None:
    meta = model.writable(META)
    project = dict(meta.get("project") or {})
    project.pop("scene", None)
    meta["project"] = project | ({"scene": held} if held else {})


def change(model, given: dict) -> dict:
    now, held = settings_of(model), kept(model)
    for field, value in given.items():
        value = CLEAN[field](value)
        if value != now[field]:
            held[field] = value
        if field in PLAIN and held.get(field) == DEFAULTS[field]:
            held.pop(field)
    if held != kept(model):
        keep(model, held)
    return settings_of(model)


def light_up(model) -> None:
    keep(model, {"shadows": LIT_SHADOWS} | kept(model) | {"lights": True})


def set_rig(model, rig: dict) -> None:
    before = settings_of(model)["background"]
    given = {k: rig[k] for k in PLAIN if k in rig}
    if before in RIG_BACKGROUNDS:
        given.setdefault("background", DEFAULTS["background"])
    else:
        given.pop("background", None)
    if given["studio"]:
        keep(model, {})
        given["background"] = before if before not in RIG_BACKGROUNDS else DEFAULTS["background"]
    change(model, given)


def start_drawing(model) -> None:
    held = kept(model)
    if "lights" not in held:
        keep(model, held | {"lights": True})


def from_record(record) -> dict:
    out = {}
    if record is None:
        return out
    try:
        raw = json.loads(record.text)
    except (ValueError, RecursionError):
        return out
    for field, clean in CLEAN.items():
        if isinstance(raw, dict) and field in raw:
            try:
                out[field] = clean(raw[field])
            except SceneProblem:
                continue
    return out


def record_of(model) -> SceneLine | None:
    held = kept(model)
    if held.get("lights") is True and not lights.lights_of(model):
        held.pop("lights")
    if not held:
        return None
    return SceneLine(text=json.dumps({k: held[k] for k in CLEAN if k in held}, separators=(",", ":")))
