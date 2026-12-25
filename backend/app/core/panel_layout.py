import json
import re

SPACES = ("build", "scene", "animate", "manual")
SIDES = ("left", "right", "bottom")
NAME = re.compile(r"^[A-Za-z0-9_.:-]{1,64}$")
MOST = 60
SIZE_MAX = 32 * 1024
PIXELS = 10000
HEIGHT = 4000


class Wrong(ValueError):
    pass


def _keys(where: str, value, allowed: tuple) -> dict:
    if not isinstance(value, dict) or set(value) - set(allowed):
        raise Wrong(f"{where} is an object with {', '.join(allowed)}.")
    return value


def _names(where: str, value) -> list[str]:
    if not isinstance(value, list) or len(value) > MOST or any(not isinstance(v, str) or not NAME.match(v) for v in value):
        raise Wrong(f"{where} is a list of at most {MOST} panel ids.")
    return list(dict.fromkeys(value))


def _pixels(where: str, value, top: int, low: int = 0) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= top:
        raise Wrong(f"{where} is a whole number of pixels from {low} to {top}.")
    return value


def _flag(where: str, value) -> bool:
    if not isinstance(value, bool):
        raise Wrong(f"{where} is true or false.")
    return value


def _groups(where: str, value, floating: bool, seen: set) -> list[dict]:
    if not isinstance(value, list) or len(value) > MOST:
        raise Wrong(f"{where} is a list of at most {MOST} groups.")
    kept = []
    for at, given in enumerate(value):
        here = f"{where}[{at}]"
        g = _keys(here, given, ("id", "tabs", "on", "size", "closed", "box") if floating else ("id", "tabs", "on", "size", "closed"))
        if not isinstance(g.get("id"), str) or not NAME.match(g["id"]) or g["id"] in seen:
            raise Wrong(f"{here}.id is a new id of 1 to 64 letters, digits, - _ . or :.")
        seen.add(g["id"])
        tabs = _names(f"{here}.tabs", g.get("tabs"))
        if not tabs:
            raise Wrong(f"{here}.tabs names at least one panel.")
        on = g.get("on", "")
        if on != "" and on not in tabs:
            raise Wrong(f"{here}.on is one of its tabs, or empty.")
        size = g.get("size")
        row = {"id": g["id"], "tabs": tabs, "on": on, "size": None if size is None else _pixels(f"{here}.size", size, HEIGHT, 1), "closed": _flag(f"{here}.closed", g.get("closed", False))}
        if floating:
            box = _keys(f"{here}.box", g.get("box"), ("x", "y", "w", "h"))
            row["box"] = {k: _pixels(f"{here}.box.{k}", box.get(k), PIXELS) for k in ("x", "y", "w", "h")}
        kept.append(row)
    return kept


def check(name: str, value) -> dict | None:
    if value is None:
        return None
    _keys(name, value, (*SPACES, "locked"))
    kept: dict = {}
    for space in SPACES:
        if space not in value:
            continue
        here = f"{name}.{space}"
        given = _keys(here, value[space], (*SIDES, "floats", "hidden"))
        seen: set = set()
        row: dict = {}
        for side in SIDES:
            col = _keys(f"{here}.{side}", given.get(side, {}), ("groups", "icons"))
            row[side] = {"groups": _groups(f"{here}.{side}.groups", col.get("groups", []), False, seen), "icons": _flag(f"{here}.{side}.icons", col.get("icons", False))}
        row["floats"] = _groups(f"{here}.floats", given.get("floats", []), True, seen)
        row["hidden"] = _names(f"{here}.hidden", given.get("hidden", []))
        kept[space] = row
    if _flag(f"{name}.locked", value.get("locked", False)):
        kept["locked"] = True
    if len(json.dumps(kept)) > SIZE_MAX:
        raise Wrong(f"{name} is at most {SIZE_MAX // 1024} KB.")
    return kept
