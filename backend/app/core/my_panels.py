import json
import re

from app.core import panel_layout
from app.core.panel_layout import SPACES, Wrong

RUN = re.compile(r"^(window|engine):[A-Za-z0-9_.-]{1,80}$")
ID = re.compile(r"^[a-z0-9]{1,24}$")
ICON = re.compile(r"^[A-Za-z0-9]{1,40}$")
SHOWS = ("rail", "bar", "cube", "layouts", "display", "angle", "stick", "touch", "strip", "status")
WINDOWS = ("desktop", "tablet_wide", "tablet_tall", "phone_wide", "phone_tall")
VIEW_ITEMS = ("bar", "cube", "left", "right", "stick", "move", "turn", "views", "angle")
SPOTS = tuple(down + across for down in "tmb" for across in "lcr")
SPOT_FAR = 4000
OPACITY = (30, 100)
LOOKS = ("icons", "names", "large")
RAIL_SIDES = ("left", "right")
DIVIDER = "-"
PANELS_MOST = 40
BUTTONS_MOST = 80
PARTS_MOST = 120
COLOURS_MOST = 120
RAIL_MOST = 60
SAVED_MOST = 24
NAME_MOST = 40
NOTE_MOST = 4000
PART_MOST = 200
SIZE_MOST = {"my_panels": 96 * 1024, "tool_rail": 12 * 1024, "my_workspaces": 192 * 1024}


def _object(where: str, value, allowed: tuple) -> dict:
    if not isinstance(value, dict) or set(value) - set(allowed):
        raise Wrong(f"{where} is an object with {', '.join(allowed)}.")
    return value


def _list(where: str, value, most: int, what: str) -> list:
    if not isinstance(value, list) or len(value) > most:
        raise Wrong(f"{where} is a list of at most {most} {what}.")
    return value


def _name(where: str, value) -> str:
    text = " ".join(value.split()) if isinstance(value, str) else ""
    if not 0 < len(text) <= NAME_MOST:
        raise Wrong(f"{where} is a name of 1 to {NAME_MOST} characters.")
    return text


def _id(where: str, value, seen: set) -> str:
    if not isinstance(value, str) or not ID.match(value) or value in seen:
        raise Wrong(f"{where} is a new id of 1 to 24 small letters and digits.")
    seen.add(value)
    return value


def _icon(where: str, value) -> str:
    if not isinstance(value, str) or not ICON.match(value):
        raise Wrong(f"{where} is the name of an icon.")
    return value


def _one_of(where: str, value, allowed: tuple) -> str:
    if value not in allowed:
        raise Wrong(f"{where} is one of {', '.join(allowed)}.")
    return value


def _small(name: str, value):
    if len(json.dumps(value)) > SIZE_MOST[name]:
        raise Wrong(f"{name} is at most {SIZE_MOST[name] // 1024} KB.")
    return value


def _button(where: str, value, seen: set, divider: bool = False) -> dict:
    given = _object(where, value, ("run", "name", "icon"))
    run = given.get("run")
    if divider and run == DIVIDER:
        return {"run": DIVIDER}
    if not isinstance(run, str) or not RUN.match(run):
        raise Wrong(f"{where}.run is window: or engine: and a command's id, such as window:view.fit.")
    if run in seen:
        raise Wrong(f"{where}.run names {run} twice.")
    seen.add(run)
    kept = {"run": run}
    if given.get("name") is not None:
        kept["name"] = _name(f"{where}.name", given["name"])
    if given.get("icon") is not None:
        kept["icon"] = _icon(f"{where}.icon", given["icon"])
    return kept


def _panel(where: str, value, ids: set) -> dict:
    p = _object(where, value, ("id", "name", "icon", "look", "buttons", "parts", "colours", "note"))
    runs: set = set()
    parts = _list(f"{where}.parts", p.get("parts", []), PARTS_MOST, "part numbers")
    if any(not isinstance(x, str) or not x.strip() or len(x) > PART_MOST for x in parts):
        raise Wrong(f"{where}.parts is a list of part numbers.")
    colours = _list(f"{where}.colours", p.get("colours", []), COLOURS_MOST, "colour numbers")
    if any(isinstance(c, bool) or not isinstance(c, int) or c < 0 or c in (16, 24) for c in colours):
        raise Wrong(f"{where}.colours is a list of colour numbers, not 16 or 24.")
    note = p.get("note", "")
    if not isinstance(note, str) or len(note) > NOTE_MOST:
        raise Wrong(f"{where}.note is text of at most {NOTE_MOST} characters.")
    return {
        "id": _id(f"{where}.id", p.get("id"), ids),
        "name": _name(f"{where}.name", p.get("name")),
        "icon": _icon(f"{where}.icon", p.get("icon", "customPanel")),
        "look": _one_of(f"{where}.look", p.get("look", "names"), LOOKS),
        "buttons": [_button(f"{where}.buttons[{n}]", b, runs) for n, b in enumerate(_list(f"{where}.buttons", p.get("buttons", []), BUTTONS_MOST, "buttons"))],
        "parts": list(dict.fromkeys(x.strip() for x in parts)),
        "colours": list(dict.fromkeys(colours)),
        "note": note,
    }


def panels(name: str, value) -> list[dict]:
    ids: set = set()
    return _small("my_panels", [_panel(f"{name}[{n}]", p, ids) for n, p in enumerate(_list(name, value, PANELS_MOST, "panels"))])


def rail(name: str, value) -> dict | None:
    if value is None:
        return None
    r = _object(name, value, ("side", "names", "tools", "off"))
    if not isinstance(r.get("names", True), bool):
        raise Wrong(f"{name}.names is true or false.")
    seen: set = set()
    tools = [_button(f"{name}.tools[{n}]", t, seen, True) for n, t in enumerate(_list(f"{name}.tools", r.get("tools", []), RAIL_MOST, "tools"))]
    off = [_button(f"{name}.off[{n}]", {"run": t}, seen)["run"] for n, t in enumerate(_list(f"{name}.off", r.get("off", []), RAIL_MOST, "tools"))]
    return _small("tool_rail", {"side": _one_of(f"{name}.side", r.get("side", "left"), RAIL_SIDES), "names": r.get("names", True), "tools": tools, "off": off})


def _off(where: str, value) -> list[str]:
    given = _list(where, value, len(SHOWS), "names")
    if any(v not in SHOWS for v in given):
        raise Wrong(f"{where} lists what is hidden: {', '.join(SHOWS)}.")
    return [s for s in SHOWS if s in given]


def shows(name: str, value) -> dict:
    given = _object(name, value, SPACES)
    return {s: _off(f"{name}.{s}", given[s]) for s in SPACES if s in given}


def _arrangement(where: str, value: dict) -> dict:
    base = _one_of(f"{where}.base", value.get("base"), SPACES)
    space = value.get("space")
    return {
        "base": base,
        "space": None if space is None else panel_layout.check(where, {base: space})[base],
        "off": _off(f"{where}.off", value.get("off", [])),
        "rail": rail(f"{where}.rail", value.get("rail")),
    }


def workspace(where: str, value, ids: set) -> dict:
    w = _object(where, value, ("id", "name", "base", "space", "off", "rail"))
    return {"id": _id(f"{where}.id", w.get("id"), ids), "name": _name(f"{where}.name", w.get("name")), **_arrangement(where, w)}


def workspaces(name: str, value) -> dict:
    given = _object(name, value, ("saved", "on", "own"))
    ids: set = set()
    saved = [workspace(f"{name}.saved[{n}]", w, ids) for n, w in enumerate(_list(f"{name}.saved", given.get("saved", []), SAVED_MOST, "workspaces"))]
    on = given.get("on", "")
    own = given.get("own")
    if on not in ids or own is None:
        return _small("my_workspaces", {"saved": saved, "on": "", "own": None})
    return _small("my_workspaces", {"saved": saved, "on": on, "own": _arrangement(f"{name}.own", _object(f"{name}.own", own, ("base", "space", "off", "rail")))})


def _whole(where: str, value, low: int, high: int, what: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
        raise Wrong(f"{where} is a whole number of {what} from {low} to {high}.")
    return value


def _spot(where: str, value) -> dict:
    s = _object(where, value, ("at", "x", "y"))
    return {
        "at": _one_of(f"{where}.at", s.get("at"), SPOTS),
        "x": _whole(f"{where}.x", s.get("x", 0), -SPOT_FAR, SPOT_FAR, "pixels"),
        "y": _whole(f"{where}.y", s.get("y", 0), -SPOT_FAR, SPOT_FAR, "pixels"),
    }


def buttons(name: str, value) -> dict:
    given = _object(name, value, ("places", "opacity"))
    places = _object(f"{name}.places", given.get("places", {}), WINDOWS)
    kept = {}
    for window in WINDOWS:
        if window not in places:
            continue
        spots = _object(f"{name}.places.{window}", places[window], VIEW_ITEMS)
        if spots:
            kept[window] = {i: _spot(f"{name}.places.{window}.{i}", spots[i]) for i in VIEW_ITEMS if i in spots}
    return {"places": kept, "opacity": _whole(f"{name}.opacity", given.get("opacity", OPACITY[1]), *OPACITY, "percent")}


FIRST = {"my_panels": [], "tool_rail": None, "view_shows": {}, "view_buttons": {"places": {}, "opacity": OPACITY[1]}, "my_workspaces": {"saved": [], "on": "", "own": None}}
CHECKS = {"my_panels": panels, "tool_rail": rail, "view_shows": shows, "view_buttons": buttons, "my_workspaces": workspaces}
