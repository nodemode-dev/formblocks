"""What a placement looks like beside its colour: how it glows and in which colour, and the material it is made of."""

from __future__ import annotations

import json
import math
import re

SIZE = 80.0
SIZE_LEAST, SIZE_MOST = 2.0, 20_000.0
DEPTH = 100.0
IDENTITY = re.compile(r"^(form|yours|patina)/[a-z0-9][a-z0-9_-]{0,79}\Z")
HEX = re.compile(r"^#[0-9A-Fa-f]{6}\Z")
LOOKS = ("glow", "glow_colour", "material")


class SurfaceProblem(ValueError):
    pass


def number(value, name: str, low: float, high: float) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or not low <= value <= high:
        raise SurfaceProblem("%s is a number from %g to %g." % (name, low, high))
    return round(float(value), 2) + 0.0


def identity(value) -> str:
    text = str(value).strip().lower()
    text = text if "/" in text else "form/" + text.replace(" ", "_")
    if not IDENTITY.match(text):
        raise SurfaceProblem("material: %s is not a material's name; material.list finds them." % str(value)[:60])
    return text


def clean(value) -> dict:
    """In its one written form; what is as usual is left out."""
    if not isinstance(value, dict):
        raise SurfaceProblem("A material is an object with id, size, tint and depth.")
    out = {"id": identity(value.get("id", "")), "size": number(value.get("size", SIZE), "size", SIZE_LEAST, SIZE_MOST)}
    tint = number(value.get("tint", 0), "tint", 0, 100)
    depth = number(value.get("depth", DEPTH), "depth", 0, 300)
    return out | ({"tint": tint} if tint else {}) | ({"depth": depth} if depth != DEPTH else {})


def ink(value) -> str:
    """A glow's own colour, or nothing for the colour of the part."""
    text = str(value).strip().upper()
    if text in ("", "OWN"):
        return ""
    if not HEX.match(text):
        raise SurfaceProblem("colour is written as #RRGGBB, or own for the part's own colour, not %s." % str(value)[:40])
    return text


def looks_of(placement: dict) -> dict:
    """All a copy of the placement takes along, whatever makes the copy."""
    return {field: placement[field] for field in LOOKS if placement.get(field)}


def to_flag(placement: dict) -> dict:
    made = placement.get("material")
    return {"glow": placement.get("glow", 0), "glow_colour": placement.get("glow_colour", ""), "material": json.dumps(made, separators=(",", ":")) if made else ""}


def from_flag(flag) -> dict:
    out = {}
    if flag.glow:
        out["glow"] = flag.glow
        if flag.glow_colour:
            out["glow_colour"] = flag.glow_colour
    if flag.material:
        try:
            out["material"] = clean(json.loads(flag.material))
        except (SurfaceProblem, ValueError, RecursionError):
            pass
    return out
