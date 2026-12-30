from __future__ import annotations

import math

POINTS_MAX = 64
WHEELS_MAX = 32
OUTLINE_MAX = 64
LINKS_MAX = 2000
FAR = 20_000.0
AXES = {"x": (1.0, 0.0, 0.0), "y": (0.0, 1.0, 0.0), "z": (0.0, 0.0, 1.0), "-x": (-1.0, 0.0, 0.0), "-y": (0.0, -1.0, 0.0), "-z": (0.0, 0.0, -1.0)}
SAGS = ("top", "bottom", "all")
SKINS = ("round", "ribbed", "axle", "flat", "rope", "outline", "links")

KINDS: dict[str, dict] = {
    "hose": {"title": "Hose", "path": "curve", "skin": {"type": "round", "radius": 4.0}},
    "ribbed": {"title": "Ribbed Hose", "path": "curve", "skin": {"type": "ribbed", "radius": 9.0, "inner": 7.0, "pitch": 5.0}},
    "axle": {"title": "Flexible Axle", "path": "curve", "skin": {"type": "axle", "radius": 6.0}},
    "string": {"title": "String", "path": "curve", "hang": True, "skin": {"type": "round", "radius": 1.5}},
    "rope": {"title": "Rope", "path": "curve", "hang": True, "skin": {"type": "rope", "radius": 3.0, "lay": 24.0}},
    "outline": {"title": "Own Outline", "path": "curve", "skin": {"type": "outline", "outline": [[-10, -2], [10, -2], [10, 2], [-10, 2]]}},
    "repeat": {"title": "Repeated Part", "path": "curve", "skin": {"type": "links"}},
    "band": {"title": "Rubber Band", "path": "belt", "skin": {"type": "round", "radius": 2.0}},
    "belt": {"title": "Flat Belt", "path": "belt", "skin": {"type": "flat", "width": 16.0, "height": 3.0}},
    "chain": {"title": "Chain", "path": "belt", "skin": {"type": "links"}},
}


class FlexProblem(ValueError):
    pass


def number(value, name: str, low: float = -FAR, high: float = FAR) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise FlexProblem("%s: give a number." % name)
    if not low <= value <= high:
        raise FlexProblem("%s: give a number from %g to %g." % (name, low, high))
    return round(float(value), 4) + 0.0


def vector(value, name: str, size: int = 3) -> list[float]:
    if not isinstance(value, (list, tuple)) or len(value) != size:
        raise FlexProblem("%s: give %d numbers." % (name, size))
    return [number(v, name) for v in value]


def _direction(value, name: str) -> list[float]:
    v = vector(value, name)
    size = math.sqrt(sum(c * c for c in v))
    if size < 1e-6:
        raise FlexProblem("%s: give a direction, not three zeros." % name)
    return [round(c / size, 6) + 0.0 for c in v]


def _known(value: dict, names: tuple, where: str) -> None:
    if not isinstance(value, dict):
        raise FlexProblem("%s: give an object." % where)
    other = sorted(set(value) - set(names))
    if other:
        raise FlexProblem("%s: %s is not one of %s." % (where, other[0], ", ".join(names)))


def _point(value, n: int) -> dict:
    where = "points %d" % (n + 1)
    if isinstance(value, (list, tuple)):
        value = {"at": value}
    _known(value, ("at", "pull", "pull_in", "twist"), where)
    if "at" not in value:
        raise FlexProblem("%s: give at, the place of the point." % where)
    out: dict = {"at": vector(value["at"], where)}
    for name in ("pull", "pull_in"):
        if value.get(name) is not None:
            out[name] = vector(value[name], "%s %s" % (where, name))
    if value.get("twist"):
        out["twist"] = number(value["twist"], where + " twist", -3600, 3600)
    return out


def _wheel(value, n: int) -> dict:
    where = "wheels %d" % (n + 1)
    _known(value, ("at", "radius", "side"), where)
    if "at" not in value or "radius" not in value:
        raise FlexProblem("%s: give at, the middle of the wheel, and radius." % where)
    side = value.get("side", 1)
    if side not in (1, -1):
        raise FlexProblem("%s: side is 1 for a wheel inside the loop, or -1 for one that the loop passes on its other side." % where)
    return {"at": vector(value["at"], where), "radius": number(value["radius"], where + " radius", 0.5, 2000), "side": side}


def _skin(value: dict) -> dict:
    kind = value.get("type")
    if kind not in SKINS:
        raise FlexProblem("skin: type is one of %s." % ", ".join(SKINS))
    if kind == "round":
        _known(value, ("type", "radius"), "skin")
        return {"type": kind, "radius": number(value.get("radius", 4), "radius", 0.25, 400)}
    if kind == "axle":
        _known(value, ("type", "radius"), "skin")
        return {"type": kind, "radius": number(value.get("radius", 6), "radius", 1, 400)}
    if kind == "ribbed":
        _known(value, ("type", "radius", "inner", "pitch"), "skin")
        radius = number(value.get("radius", 9), "radius", 0.5, 400)
        return {"type": kind, "radius": radius, "inner": number(value.get("inner", radius * 0.8), "inner", 0.25, radius), "pitch": number(value.get("pitch", 5), "pitch", 1, 400)}
    if kind == "rope":
        _known(value, ("type", "radius", "lay"), "skin")
        return {"type": kind, "radius": number(value.get("radius", 3), "radius", 0.5, 400), "lay": number(value.get("lay", 24), "lay", 4, 4000)}
    if kind == "flat":
        _known(value, ("type", "width", "height"), "skin")
        return {"type": kind, "width": number(value.get("width", 16), "width", 0.5, 800), "height": number(value.get("height", 3), "height", 0.25, 800)}
    if kind == "outline":
        _known(value, ("type", "outline"), "skin")
        rows = value.get("outline")
        if not isinstance(rows, list) or not 3 <= len(rows) <= OUTLINE_MAX:
            raise FlexProblem("outline: give 3 to %d points, each two numbers: across and up." % OUTLINE_MAX)
        points = [vector(p, "outline", 2) for p in rows]
        area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(points, points[1:] + points[:1])) / 2
        if abs(area) < 0.05:
            raise FlexProblem("outline: the points enclose no area.")
        return {"type": kind, "outline": points if area > 0 else points[::-1]}
    _known(value, ("type", "part", "pitch", "along", "up", "anchor", "colours"), "skin")
    part = value.get("part")
    if not isinstance(part, str) or not part.strip():
        raise FlexProblem("part: give the part or submodel that is repeated.")
    along, up = value.get("along", "x"), value.get("up", "-y")
    if along not in AXES or up not in AXES or along[-1] == up[-1]:
        raise FlexProblem("along and up: give two different axes of the part out of %s." % ", ".join(AXES))
    out = {"type": kind, "part": part.strip(), "pitch": number(value.get("pitch", 20), "pitch", 0.5, 4000), "along": along, "up": up, "anchor": vector(value.get("anchor", (0, 0, 0)), "anchor")}
    colours = value.get("colours")
    if colours:
        if not isinstance(colours, list) or len(colours) > 64 or not all(isinstance(c, int) and not isinstance(c, bool) and c >= 0 for c in colours):
            raise FlexProblem("colours: give up to 64 LDraw colour codes, repeated along the links.")
        out["colours"] = colours
    return out


FIELDS = ("kind", "points", "closed", "tension", "length", "hang", "wheels", "axis", "slack", "sag", "count", "skin", "down")


def clean(value: dict) -> dict:
    """A recipe in its one written form, so the same shape always has the same name."""
    _known(value, FIELDS, "flex")
    kind = value.get("kind")
    if kind not in KINDS:
        raise FlexProblem("kind: give one of %s." % ", ".join(KINDS))
    form = KINDS[kind]
    out: dict = {"kind": kind}
    if form["path"] == "curve":
        rows = value.get("points")
        if not isinstance(rows, list) or not 2 <= len(rows) <= POINTS_MAX:
            raise FlexProblem("points: give 2 to %d points." % POINTS_MAX)
        out["points"] = [_point(p, n) for n, p in enumerate(rows)]
        for n, (a, b) in enumerate(zip(out["points"], out["points"][1:])):
            if math.dist(a["at"], b["at"]) < 0.5:
                raise FlexProblem("points %d and %d are in the same place." % (n + 1, n + 2))
        if value.get("closed"):
            if len(rows) < 3:
                raise FlexProblem("closed: a closed path needs 3 points or more.")
            out["closed"] = True
        if value.get("tension"):
            out["tension"] = number(value["tension"], "tension", 0, 1)
        if value.get("length") is not None:
            out["length"] = number(value["length"], "length", 1, FAR)
        if value.get("hang"):
            out["hang"] = True
    else:
        rows = value.get("wheels")
        if not isinstance(rows, list) or not 1 <= len(rows) <= WHEELS_MAX:
            raise FlexProblem("wheels: give 1 to %d wheels, in the order the loop goes round them." % WHEELS_MAX)
        out["wheels"] = [_wheel(w, n) for n, w in enumerate(rows)]
        out["axis"] = _direction(value.get("axis", (0, 0, 1)), "axis")
        if value.get("slack"):
            out["slack"] = number(value["slack"], "slack", 0, FAR)
        if value.get("sag") not in (None, "top"):
            if value["sag"] not in SAGS:
                raise FlexProblem("sag: give one of %s." % ", ".join(SAGS))
            out["sag"] = value["sag"]
    down = value.get("down")
    if down is not None and list(down) != [0, 1, 0]:
        out["down"] = _direction(down, "down")
    out["skin"] = _skin({**form["skin"], **(value.get("skin") or {})})
    if value.get("count") is not None and out["skin"]["type"] == "links":
        out["count"] = int(number(value["count"], "count", 1, LINKS_MAX))
    return out


def is_links(recipe: dict) -> bool:
    return recipe["skin"]["type"] == "links"
