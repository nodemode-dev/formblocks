from __future__ import annotations

import json
import math
import re

from app.ldraw.formblocks import SceneLine

from . import lights, surface
from .model import META

NAMED = re.compile(r"^[a-z0-9][a-z0-9_]{0,59}\Z")
SHADOWS = ("off", "low", "medium", "high")
BACKGROUNDS = ("display", "studio", "sky", "dark", "white", "environment")
AMBIENT_MAX = 200.0
EXPOSURE_MAX = 3.0
STRONGEST = 400.0
FLOORS = ("none", "plain", "checker")
DEFAULTS = {"studio": True, "ambient": 100.0, "exposure": 0.0, "shadows": "off", "background": "display"}
SURROUND = {"environment": "", "environment_turn": 0.0, "environment_light": 100.0}
GROUND = {"floor": "none", "floor_colour": "#8A8D91", "floor_second": "#3C3F44", "floor_gloss": 30.0, "floor_size": 160.0}
SHINE = {"glow": 100.0, "halo": 100.0, "halo_size": 100.0, "glow_light": 0.0}
DEFAULTS |= SURROUND | GROUND | SHINE
LIT_SHADOWS = "medium"
PLAIN = tuple(field for field in DEFAULTS if field != "shadows")
RIG_BACKGROUNDS = ("display", "sky", "dark", "environment")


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


def _colour(value, field: str) -> str:
    text = str(value).strip().upper()
    if not surface.HEX.match(text):
        raise SceneProblem("%s is written as #RRGGBB, not %s." % (field, str(value)[:40]))
    return text


def _environment(value) -> str:
    text = str(value).strip().lower()
    if text in ("", "none", "off"):
        return ""
    if not NAMED.match(text):
        raise SceneProblem("environment: %s is not an environment's id; scene.environments lists them." % text[:40])
    return text


def _floor(value) -> str:
    text = str(value).strip().lower() or "none"
    try:
        return text if text in FLOORS else surface.identity(text)
    except surface.SurfaceProblem:
        raise SceneProblem("floor is none, plain, checker or a material's id, such as form/basket_parquet_oak, not %s." % text[:60]) from None


CLEAN = {
    "studio": lambda v: _switch(v, "studio"),
    "ambient": lambda v: _amount(v, "ambient", 0.0, AMBIENT_MAX, 1),
    "exposure": lambda v: _amount(v, "exposure", -EXPOSURE_MAX, EXPOSURE_MAX, 2),
    "shadows": lambda v: _choice(v, "shadows", SHADOWS),
    "background": lambda v: _choice(v, "background", BACKGROUNDS),
    "lights": lambda v: _switch(v, "lights"),
    "environment": _environment,
    "environment_turn": lambda v: _amount(v, "environment_turn", 0.0, 360.0, 1),
    "environment_light": lambda v: _amount(v, "environment_light", 0.0, STRONGEST, 1),
    "floor": _floor,
    "floor_colour": lambda v: _colour(v, "floor_colour"),
    "floor_second": lambda v: _colour(v, "floor_second"),
    "floor_gloss": lambda v: _amount(v, "floor_gloss", 0.0, 100.0, 1),
    "floor_size": lambda v: _amount(v, "floor_size", surface.SIZE_LEAST, surface.SIZE_MOST, 1),
    "glow": lambda v: _amount(v, "glow", 0.0, STRONGEST, 1),
    "halo": lambda v: _amount(v, "halo", 0.0, STRONGEST, 1),
    "halo_size": lambda v: _amount(v, "halo_size", 25.0, STRONGEST, 1),
    "glow_light": lambda v: _amount(v, "glow_light", 0.0, STRONGEST, 1),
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
    given["environment"] = ""
    if given["studio"]:
        keep(model, {field: value for field, value in kept(model).items() if field in GROUND or field in SHINE})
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
