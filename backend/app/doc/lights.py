from __future__ import annotations

import json
import math
import re

import numpy as np

from app.ldraw.formblocks import LIGHT_KINDS, Light, LightMore

from . import camera
from .model import META

KINDS = tuple(k.lower() for k in LIGHT_KINDS)
LIGHTS_MAX = 32
INTENSITY_MAX = 100000.0
ANGLE_RANGE = (1.0, 179.0)
NAME_MAX = 80
RANGE_MAX = 1e6
METRES_PER_LDU = 0.0004
POWER_FULL = 50.0
POWER_MAX = 100.0
NEAREST = 20.0
SPOT_MARGIN = 1.15
MORE = {"enabled": True, "shadow": True, "softness": 0.5, "range": 0.0, "beam": 0.0}
SHARES = {"softness": "softness is 0 for hard edges to 1 for the softest.", "beam": "beam is 0 for clear air to 1 for the thickest."}
_HEX = re.compile(r"#[0-9A-Fa-f]{6}")

FRONT_LEFT = (-1.0, 1.1, 1.2)
RIGS = {
    "three-point": {
        "title": "Three Point",
        "scene": {"studio": False, "ambient": 40.0, "exposure": 0.0},
        "lights": (
            ("Key light", "spot", FRONT_LEFT, 2.6, 52, "#FFF3E2", 0.4, True),
            ("Fill light", "spot", (1.4, 0.6, 1.0), 2.8, 30, "#DCE8FF", 1.0, False),
            ("Back light", "spot", (0.5, 1.3, -1.4), 2.6, 42, "#FFFFFF", 0.5, False),
        ),
    },
    "soft-studio": {
        "title": "Soft Studio",
        "scene": {"studio": False, "ambient": 75.0, "exposure": 0.0},
        "lights": (
            ("Left panel", "spot", (-1.3, 0.9, 1.0), 2.8, 40, "#FFFFFF", 1.0, True),
            ("Right panel", "spot", (1.3, 0.9, 1.0), 2.8, 32, "#FFFFFF", 1.0, True),
            ("Top panel", "spot", (0.0, 1.0, 0.1), 2.8, 34, "#FFFFFF", 1.0, True),
        ),
    },
    "sunset": {
        "title": "Sunset",
        "scene": {"studio": False, "ambient": 50.0, "exposure": 0.0, "background": "sky"},
        "lights": (
            ("Low sun", "sun", (-1.4, 0.45, 0.7), 3.0, 55, "#FFBE85", 0.3, True),
            ("Evening sky", "sun", (1.0, 1.0, 0.6), 3.0, 28, "#B4C2FF", 1.0, False),
        ),
    },
    "top-light": {
        "title": "Top Light",
        "scene": {"studio": False, "ambient": 45.0, "exposure": 0.0},
        "lights": (("Top light", "spot", (0.0, 1.0, 0.08), 3.0, 54, "#FFFFFF", 0.4, True),),
    },
    "night": {
        "title": "Night",
        "scene": {"studio": False, "ambient": 14.0, "exposure": 0.0, "background": "dark"},
        "lights": (
            ("Moon", "sun", (0.9, 1.2, 0.4), 3.0, 28, "#9DB6FF", 0.2, True),
            ("Warm lamp", "point", (-1.0, 0.5, 1.0), 1.5, 26, "#FFC48A", 0.5, True),
        ),
    },
    "stage": {
        "title": "Stage",
        "scene": {"studio": False, "ambient": 12.0, "exposure": 0.0, "background": "dark"},
        "lights": (
            ("Front spot", "spot", (0.0, 1.0, 1.3), 2.8, 42, "#FFF6E8", 0.2, True),
            ("Left spot", "spot", (-1.4, 1.0, 0.2), 2.8, 38, "#FF5CC6", 0.2, True),
            ("Right spot", "spot", (1.4, 1.0, 0.2), 2.8, 38, "#4CC2FF", 0.2, True),
            ("Back spot", "spot", (0.0, 1.2, -1.3), 2.8, 40, "#FFFFFF", 0.2, False),
        ),
    },
    "window-light": {
        "title": "Window Light",
        "scene": {"studio": False, "ambient": 45.0, "exposure": 0.0},
        "lights": (
            ("Window", "sun", (-1.4, 0.8, 0.5), 3.0, 50, "#FFF1DA", 0.8, True),
            ("Room bounce", "sun", (1.2, 0.4, 0.8), 3.0, 24, "#E6EDFF", 1.0, False),
        ),
    },
    "built-in": {
        "title": "Built-in Light",
        "scene": {"studio": True, "ambient": 100.0, "exposure": 0.0},
        "lights": (),
    },
}


class LightProblem(ValueError):
    pass


def lights_of(model) -> list[dict]:
    found = (model.meta.get("project") or {}).get("lights")
    return [MORE | v for v in found] if isinstance(found, list) else []


def reach(light: dict) -> float:
    return math.dist(light["position"], light["target"])


def _spread(light: dict) -> float:
    return 1.0 if light["kind"] == "sun" else (max(reach(light), NEAREST) * METRES_PER_LDU) ** 2


def power_of(light: dict) -> float:
    lux = light["intensity"] / _spread(light)
    return round(min(POWER_FULL * math.sqrt(lux / math.pi), POWER_MAX), 1)


def intensity_for(light: dict, power: float) -> float:
    if not 0 <= power <= POWER_MAX:
        raise LightProblem("power is 0 to %g." % POWER_MAX)
    return round(min(math.pi * (power / POWER_FULL) ** 2 * _spread(light), INTENSITY_MAX), 6)


def core_of(light: dict) -> float:
    return min(1.0 - light["softness"], 0.98)


def cone_over(distance: float, radius: float) -> float:
    half = math.degrees(math.asin(min(radius / max(distance, 1e-6), 0.99)))
    return round(min(max(2 * half * SPOT_MARGIN, 10.0), 150.0), 1)


def answer(light: dict) -> dict:
    out = {k: light[k] for k in ("name", "kind", "position", "target", "intensity", "colour", "angle", *MORE)}
    seen = {k: camera.scene_point(light[k]) for k in ("position", "target")}
    return out | {"power": power_of(light), "scene": seen}


def listed(model) -> list[dict]:
    return [answer(v) for v in lights_of(model)]


def free_name(lights: list[dict], base: str) -> str:
    if find(lights, base) < 0:
        return base
    stem = re.sub(r" \d+$", "", base) or base
    n = 2
    while find(lights, name_at(stem, n)) >= 0:
        n += 1
    return name_at(stem, n)


def name_at(stem: str, n: int) -> str:
    tail = " %d" % n
    return stem[: NAME_MAX - len(tail)].rstrip() + tail


def beside(direction, middle: np.ndarray, distance: float) -> tuple[list[float], list[float]]:
    away = np.asarray(direction, dtype=np.float64)
    away = away / np.linalg.norm(away)
    return camera.ldraw(middle + away * distance).tolist(), camera.ldraw(middle).tolist()


def rig(name: str, middle: np.ndarray, radius: float, taken: list[dict]) -> list[dict]:
    out: list[dict] = []
    for title, kind, direction, far, power, colour, softness, shadow in RIGS[name]["lights"]:
        distance = max(radius * far, 120.0)
        position, target = beside(direction, middle, distance)
        light = {"name": free_name(taken + out, title), "kind": kind, "position": position, "target": target, "colour": colour, "angle": cone_over(distance, radius), "softness": softness, "shadow": shadow}
        out.append(clean(light | {"intensity": intensity_for(light, power)}))
    return out


def set_lights(model, lights: list[dict]) -> None:
    meta = model.writable(META)
    meta["project"] = dict(meta.get("project") or {}) | {"lights": lights}


def find(lights: list[dict], name: str) -> int:
    folded = " ".join(str(name).split()).casefold()
    return next((i for i, v in enumerate(lights) if v["name"].casefold() == folded), -1)


def clean(light: dict) -> dict:
    name = " ".join(str(light.get("name", "")).split())
    if not name or len(name) > NAME_MAX:
        raise LightProblem("name is 1 to %d characters." % NAME_MAX)
    kind = str(light.get("kind", "point")).lower()
    if kind not in KINDS:
        raise LightProblem("kind is point, spot or sun, not %s." % kind)
    intensity = float(light.get("intensity", 1.0))
    if not 0 <= intensity <= INTENSITY_MAX:
        raise LightProblem("intensity is 0 to %g." % INTENSITY_MAX)
    colour = str(light.get("colour", "#FFFFFF"))
    if not _HEX.fullmatch(colour):
        raise LightProblem("colour is #RRGGBB, not %s." % colour)
    angle = float(light.get("angle", 45.0))
    if not ANGLE_RANGE[0] <= angle <= ANGLE_RANGE[1]:
        raise LightProblem("angle is %g to %g degrees." % ANGLE_RANGE)
    vec = []
    for field in ("position", "target"):
        value = light.get(field, [0.0, 0.0, 0.0] if field == "target" else [0.0, -400.0, 0.0])
        if not isinstance(value, (list, tuple)) or len(value) != 3:
            raise LightProblem("%s is three numbers in LDraw units." % field)
        vec.append([round(float(v), 4) + 0.0 for v in value])
    made = {"name": name, "kind": kind, "intensity": round(intensity, 6), "colour": colour.upper(), "position": vec[0], "target": vec[1], "angle": round(angle, 3)}
    return made | {field: _more(field, light.get(field, usual)) for field, usual in MORE.items()}


def _more(field: str, value):
    if isinstance(MORE[field], bool):
        if not isinstance(value, bool):
            raise LightProblem("%s is true or false." % field)
        return value
    top = 1.0 if field in SHARES else RANGE_MAX
    try:
        number = math.nan if isinstance(value, bool) else float(value)
    except (TypeError, ValueError, OverflowError):
        number = math.nan
    if not 0 <= number <= top:
        raise LightProblem(SHARES.get(field) or "range is 0 to %d LDU, 0 for no end." % top)
    return round(number, 3) + 0.0


def from_records(records, more=()) -> list[dict]:
    out = []
    said = camera.extras_by_name(more)
    for r in records:
        try:
            made = clean({"name": r.name, "kind": r.kind, "intensity": r.intensity, "colour": r.colour, "position": r.position, "target": r.target, "angle": r.angle})
        except (LightProblem, ValueError, TypeError):
            continue
        for field, value in said.get(made["name"].casefold(), {}).items():
            if field in MORE:
                try:
                    made[field] = _more(field, value)
                except LightProblem:
                    continue
        if find(out, made["name"]) < 0 and len(out) < LIGHTS_MAX:
            out.append(made)
    return out


def records(model) -> list[Light]:
    return [Light(kind=v["kind"].upper(), intensity=v["intensity"], colour=v["colour"], position=tuple(v["position"]), target=tuple(v["target"]), angle=v["angle"], name=v["name"]) for v in lights_of(model)]


def more_records(model) -> list[LightMore]:
    out = []
    for light in lights_of(model):
        said = {k: light[k] for k, usual in MORE.items() if light[k] != usual}
        if said:
            out.append(LightMore(text=json.dumps({"name": light["name"]} | said, ensure_ascii=False, separators=(",", ":"))))
    return out
