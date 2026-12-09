from __future__ import annotations

import re

from app.ldraw.formblocks import LIGHT_KINDS, Light

from .model import META

KINDS = tuple(k.lower() for k in LIGHT_KINDS)
LIGHTS_MAX = 32
INTENSITY_MAX = 100000.0
ANGLE_RANGE = (1.0, 179.0)
NAME_MAX = 80
_HEX = re.compile(r"#[0-9A-Fa-f]{6}")


class LightProblem(ValueError):
    pass


def lights_of(model) -> list[dict]:
    found = (model.meta.get("project") or {}).get("lights")
    return [dict(v) for v in found] if isinstance(found, list) else []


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
        vec.append([round(float(v), 4) for v in value])
    return {"name": name, "kind": kind, "intensity": round(intensity, 4), "colour": colour.upper(), "position": vec[0], "target": vec[1], "angle": round(angle, 3)}


def from_records(records) -> list[dict]:
    out = []
    for r in records:
        try:
            made = clean({"name": r.name, "kind": r.kind, "intensity": r.intensity, "colour": r.colour, "position": r.position, "target": r.target, "angle": r.angle})
        except (LightProblem, ValueError, TypeError):
            continue
        if find(out, made["name"]) < 0 and len(out) < LIGHTS_MAX:
            out.append(made)
    return out


def records(model) -> list[Light]:
    return [Light(kind=v["kind"].upper(), intensity=v["intensity"], colour=v["colour"], position=tuple(v["position"]), target=tuple(v["target"]), angle=v["angle"], name=v["name"]) for v in lights_of(model)]
