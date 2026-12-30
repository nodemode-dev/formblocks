import json
import os
import re
import threading
import time
from pathlib import Path

from app.core import config, my_panels, panel_layout

FILE_NAME = "settings.json"
FORMAT = 1
QUALITIES = ("standard", "low", "high")
GRID_STEPS = ("stud", "plate", "quarter", "fine", "free")
TRANSFORM_SPACES = ("absolute", "relative")
RECENT_LIMIT = 30
RECENT_COLOURS = 12
LIST_LIMIT = 2000
TEXT_LIMIT = 200
NOT_SWATCHES = (16, 24)

DEFAULTS: dict = {
    "library_folder": None,
    "shadow_folder": None,
    "formshot_path": None,
    "quality": "standard",
    "category_order": [],
    "starred_categories": [],
    "favourite_parts": [],
    "hidden_parts": [],
    "recent_parts": [],
    "pinned_parts": [],
    "favourite_colours": [],
    "current_colour": 4,
    "recent_colours": [],
    "grid_step": "stud",
    "snap": True,
    "overlap": False,
    "overlap_nested": False,
    "overlap_marks": True,
    "angle_step": 90,
    "show_connectors": False,
    "ball_limits": True,
    "formdesign_path": None,
    "floor": True,
    "transform_space": "absolute",
}

ANGLE_STEPS = (90, 45, 22.5, 15, 5, 1)


def _angle(name: str, value):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or value not in ANGLE_STEPS:
        raise SettingsError(f"{name} is one of {', '.join(str(v) for v in ANGLE_STEPS)} degrees.")
    return int(value) if float(value).is_integer() else float(value)


class SettingsError(ValueError):
    pass


def _texts(name: str, value, limit: int = LIST_LIMIT) -> list[str]:
    if not isinstance(value, list):
        raise SettingsError(f"{name} is a list of names.")
    if len(value) > limit:
        raise SettingsError(f"{name} holds at most {limit} names.")
    seen: set[str] = set()
    kept: list[str] = []
    for item in value:
        if not isinstance(item, str) or not item.strip() or len(item) > TEXT_LIMIT:
            raise SettingsError(f"Each name in {name} is text of 1 to {TEXT_LIMIT} characters.")
        text = item.strip()
        if text.lower() not in seen:
            seen.add(text.lower())
            kept.append(text)
    return kept


def _colour(name: str, value) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or value < 0 or value in NOT_SWATCHES:
        raise SettingsError(f"{name} is a colour number, 0 or more, and not 16 or 24, which are not colours of their own.")
    return value


def _codes(name: str, value, limit: int = LIST_LIMIT) -> list[int]:
    if not isinstance(value, list) or len(value) > limit:
        raise SettingsError(f"{name} is a list of at most {limit} colour numbers.")
    kept: list[int] = []
    for item in value:
        if isinstance(item, bool) or not isinstance(item, int) or item < 0:
            raise SettingsError(f"Each entry of {name} is a colour number, 0 or more.")
        if item not in kept:
            kept.append(item)
    return kept


def _choice(name: str, value, allowed: tuple[str, ...]) -> str:
    if not isinstance(value, str) or value.lower() not in allowed:
        raise SettingsError(f"{name} is one of {', '.join(allowed)}.")
    return value.lower()


def _switch(name: str, value) -> bool:
    if not isinstance(value, bool):
        raise SettingsError(f"{name} is true or false.")
    return value


def _folder(name: str, value) -> str | None:
    if value is None or value == "":
        return None
    if not isinstance(value, str) or len(value) > 4096:
        raise SettingsError(f"{name} is a folder path or null.")
    return str(Path(value).expanduser())


def _app_place(name: str, value) -> str | None:
    if value is None or value == "":
        return None
    if not isinstance(value, str) or len(value) > 4096:
        raise SettingsError(f"{name} is the path of an app, a folder or a program, or null.")
    text = value.strip().strip("\"'").strip()
    if not text:
        return None
    path = Path(text).expanduser()
    if not path.is_absolute():
        raise SettingsError(f"{name} must be a full path (from / or a drive, or ~), not {text[:TEXT_LIMIT]}.")
    return str(path)


CHECKS = {
    "library_folder": _folder,
    "shadow_folder": _folder,
    "formshot_path": _folder,
    "quality": lambda n, v: _choice(n, v, QUALITIES),
    "category_order": _texts,
    "starred_categories": _texts,
    "favourite_parts": _texts,
    "hidden_parts": _texts,
    "recent_parts": lambda n, v: _texts(n, v, RECENT_LIMIT),
    "pinned_parts": lambda n, v: _texts(n, v, RECENT_LIMIT),
    "favourite_colours": _codes,
    "current_colour": _colour,
    "recent_colours": lambda n, v: _codes(n, v, RECENT_COLOURS),
    "grid_step": lambda n, v: _choice(n, v, GRID_STEPS),
    "snap": _switch,
    "overlap": _switch,
    "overlap_nested": _switch,
    "overlap_marks": _switch,
    "angle_step": _angle,
    "show_connectors": _switch,
    "ball_limits": _switch,
    "formdesign_path": _app_place,
    "floor": _switch,
    "transform_space": lambda n, v: _choice(n, v, TRANSFORM_SPACES),
}

LIFT_STEPS = ("grid", "plate", "half_stud", "brick")
TOUCH_KEYS = ("auto", "on", "off")
TOUCH_SIDES = ("right", "left")
TOUCH_SIZES = ("small", "medium", "large")
WHEELS = ("auto", "zoom")
STICK_SPEED = (25, 300)
HANDLE_SIZE = (50, 250)


def _percent(name: str, value, limits: tuple[int, int]) -> int:
    low, high = limits
    if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
        raise SettingsError(f"{name} is a whole number of percent from {low} to {high}.")
    return value


DEFAULTS.update({
    "lift_step": "grid",
    "touch_keys": "auto",
    "touch_side": "right",
    "touch_size": "medium",
    "stick_speed": 100,
    "stick_mouse": False,
    "wheel": "auto",
    "handle_size": None,
})
CHECKS.update({
    "lift_step": lambda n, v: _choice(n, v, LIFT_STEPS),
    "touch_keys": lambda n, v: _choice(n, v, TOUCH_KEYS),
    "touch_side": lambda n, v: _choice(n, v, TOUCH_SIDES),
    "touch_size": lambda n, v: _choice(n, v, TOUCH_SIZES),
    "stick_speed": lambda n, v: _percent(n, v, STICK_SPEED),
    "stick_mouse": _switch,
    "wheel": lambda n, v: _choice(n, v, WHEELS),
    "handle_size": lambda n, v: None if v is None else _percent(n, v, HANDLE_SIZE),
})

EXPORT_KINDS = ("glb", "obj", "stl")
EXPORT_SIZES = ("scene", "real")
DEFAULTS.update({
    "export_kind": "glb",
    "export_size": "scene",
    "export_stl_size": "real",
    "export_quads": True,
    "part_buttons": True,
    "part_names": True,
})
CHECKS.update({
    "export_kind": lambda n, v: _choice(n, v, EXPORT_KINDS),
    "export_size": lambda n, v: _choice(n, v, EXPORT_SIZES),
    "export_stl_size": lambda n, v: _choice(n, v, EXPORT_SIZES),
    "export_quads": _switch,
    "part_buttons": _switch,
    "part_names": _switch,
})

COLUMN_SECTIONS = ("colours", "tabs", "details")
COLUMN_TABS = ("model", "steps", "parts", "info")
COLUMN_SIZE_MAX = 4000


def _column(name: str, value) -> dict:
    if not isinstance(value, dict) or set(value) - {"colours", "details", "closed", "tab"}:
        raise SettingsError(f"{name} is an object with colours, details, closed and tab.")
    kept = {"colours": None, "details": None, "closed": [], "tab": None}
    for size in ("colours", "details"):
        given = value.get(size)
        if given is not None and (isinstance(given, bool) or not isinstance(given, int) or not 0 < given <= COLUMN_SIZE_MAX):
            raise SettingsError(f"{name}.{size} is a height in pixels from 1 to {COLUMN_SIZE_MAX}, or null for the window's own.")
        kept[size] = given
    closed = value.get("closed", [])
    if not isinstance(closed, list) or any(c not in COLUMN_SECTIONS for c in closed):
        raise SettingsError(f"{name}.closed lists sections of {', '.join(COLUMN_SECTIONS)}.")
    kept["closed"] = [c for c in COLUMN_SECTIONS if c in closed]
    tab = value.get("tab")
    if tab is not None and tab not in COLUMN_TABS:
        raise SettingsError(f"{name}.tab is one of {', '.join(COLUMN_TABS)}, or null.")
    kept["tab"] = tab
    return kept


FOLDER_LIMIT = 200
FOLDER_NAME = 80
FOLDER_ID = re.compile(r"^[A-Za-z0-9_-]{1,40}$")


def folder_name(name: str, value) -> str:
    if not isinstance(value, str) or not value.strip() or len(value.strip()) > FOLDER_NAME:
        raise SettingsError(f"{name} is a folder name of 1 to {FOLDER_NAME} characters.")
    return " ".join(value.split())


def _folders(name: str, value) -> list[dict]:
    if not isinstance(value, list) or len(value) > FOLDER_LIMIT:
        raise SettingsError(f"{name} is a list of at most {FOLDER_LIMIT} folders.")
    kept: list[dict] = []
    ids: set[str] = set()
    placed: set[str] = set()
    for at, folder in enumerate(value):
        where = f"{name}[{at}]"
        if not isinstance(folder, dict) or set(folder) - {"id", "name", "open", "parts"}:
            raise SettingsError(f"{where} is an object with id, name, open and parts.")
        fid = folder.get("id")
        if not isinstance(fid, str) or not FOLDER_ID.match(fid) or fid in ids:
            raise SettingsError(f"{where}.id is a new id of 1 to 40 letters, digits, - or _.")
        is_open = folder.get("open", True)
        if not isinstance(is_open, bool):
            raise SettingsError(f"{where}.open is true or false.")
        parts = [p for p in _texts(f"{where}.parts", folder.get("parts", [])) if p.lower() not in placed]
        placed.update(p.lower() for p in parts)
        if len(placed) > LIST_LIMIT:
            raise SettingsError(f"{name} holds at most {LIST_LIMIT} parts in all.")
        ids.add(fid)
        kept.append({"id": fid, "name": folder_name(f"{where}.name", folder.get("name")), "open": is_open, "parts": parts})
    return kept


DEFAULTS["favourite_folders"] = []
CHECKS["favourite_folders"] = _folders

DEFAULTS["right_column"] = {"colours": None, "details": None, "closed": [], "tab": None}
CHECKS["right_column"] = _column

SIDE_NAMES = ("parts", "right")
SIDE_MIN = 200
SIDE_MAX = 800


def _sides(name: str, value) -> dict:
    if not isinstance(value, dict) or set(value) - set(SIDE_NAMES):
        raise SettingsError(f"{name} is an object with {' and '.join(SIDE_NAMES)}.")
    kept = {side: None for side in SIDE_NAMES}
    for side in SIDE_NAMES:
        given = value.get(side)
        if given is not None and (isinstance(given, bool) or not isinstance(given, int) or not SIDE_MIN <= given <= SIDE_MAX):
            raise SettingsError(f"{name}.{side} is a width in pixels from {SIDE_MIN} to {SIDE_MAX}, or null for the window's own.")
        kept[side] = given
    return kept


DEFAULTS["side_widths"] = {side: None for side in SIDE_NAMES}
CHECKS["side_widths"] = _sides


def _panels(name: str, value) -> dict | None:
    try:
        return panel_layout.check(name, value)
    except panel_layout.Wrong as exc:
        raise SettingsError(str(exc)) from None


DEFAULTS["panel_layout"] = None
CHECKS["panel_layout"] = _panels


def _mine(check):
    def checked(name: str, value):
        try:
            return check(name, value)
        except panel_layout.Wrong as exc:
            raise SettingsError(str(exc)) from None
    return checked


DEFAULTS.update(my_panels.FIRST)
CHECKS.update({name: _mine(check) for name, check in my_panels.CHECKS.items()})

DISPLAY_CHOICES = {
    "background": ("theme", "white", "solid", "gradient"),
    "style": ("edges", "shaded", "flat", "wireframe", "xray"),
    "highlight": ("tint", "outline", "off"),
    "lighting": ("studio", "bright", "dramatic"),
    "edges": ("part", "black", "grey", "white"),
    "realistic_quality": ("low", "medium", "high"),
}
DISPLAY_SWITCHES = ("grid", "axes", "smooth", "ground", "cube", "realistic")
DISPLAY_COUNTS = {"render_width": (16, 8192), "render_height": (16, 8192), "render_samples": (1, 4096)}
DISPLAY_NUMBERS = {"grid_strength": (10, 100), "brightness": (50, 200), "edge_width": (100, 800)}
DISPLAY_STEPS = {"grid_major": (4, 8, 10, 16, 32, 48)}
DISPLAY_OR_HEX = {"colour2": "auto", "grid_colour": "theme"}
HEX_COLOUR = re.compile(r"^#[0-9a-fA-F]{6}$")
DISPLAY_DEFAULT = {
    "background": "theme", "colour": "#2a2d33", "colour2": "auto", "style": "edges", "highlight": "tint", "lighting": "studio", "brightness": 100,
    "edges": "part", "edge_width": 100, "grid": True, "axes": True, "smooth": True, "grid_colour": "theme", "grid_strength": 100, "grid_major": 10,
    "ground": False, "ground_colour": "#3a3f47", "cube": True,
    "realistic": False, "realistic_quality": "medium", "render_width": 1920, "render_height": 1080, "render_samples": 256,
}


def _display(name: str, value) -> dict:
    if not isinstance(value, dict) or set(value) - set(DISPLAY_DEFAULT):
        raise SettingsError(f"{name} is an object with {', '.join(DISPLAY_DEFAULT)}.")
    kept = dict(DISPLAY_DEFAULT)
    for key, allowed in DISPLAY_CHOICES.items():
        if key in value:
            if value[key] not in allowed:
                raise SettingsError(f"{name}.{key} is one of {', '.join(allowed)}.")
            kept[key] = value[key]
    for key in DISPLAY_SWITCHES:
        if key in value:
            if not isinstance(value[key], bool):
                raise SettingsError(f"{name}.{key} is true or false.")
            kept[key] = value[key]
    for key in ("colour", "ground_colour"):
        if key in value:
            if not isinstance(value[key], str) or not HEX_COLOUR.match(value[key]):
                raise SettingsError(f"{name}.{key} is a colour written #rrggbb.")
            kept[key] = value[key].lower()
    for key, word in DISPLAY_OR_HEX.items():
        if key in value:
            if value[key] != word and (not isinstance(value[key], str) or not HEX_COLOUR.match(value[key])):
                raise SettingsError(f"{name}.{key} is {word} or a colour written #rrggbb.")
            kept[key] = value[key].lower()
    for key, (low, high) in DISPLAY_NUMBERS.items():
        if key in value:
            if isinstance(value[key], bool) or not isinstance(value[key], int) or not low <= value[key] <= high:
                raise SettingsError(f"{name}.{key} is a whole number of percent from {low} to {high}.")
            kept[key] = value[key]
    for key, allowed in DISPLAY_STEPS.items():
        if key in value:
            if isinstance(value[key], bool) or value[key] not in allowed:
                raise SettingsError(f"{name}.{key} is one of {', '.join(str(a) for a in allowed)} studs.")
            kept[key] = value[key]
    for key, (low, high) in DISPLAY_COUNTS.items():
        if key in value:
            if isinstance(value[key], bool) or not isinstance(value[key], int) or not low <= value[key] <= high:
                raise SettingsError(f"{name}.{key} is a whole number from {low} to {high}.")
            kept[key] = value[key]
    return kept


DEFAULTS["display"] = dict(DISPLAY_DEFAULT)
CHECKS["display"] = _display

KEY_COMMANDS = 400
KEYS_EACH = 4
COMMAND_ID = re.compile(r"^[a-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)+$")
NAMED_KEYS = {"Space", "Enter", "Escape", "Tab", "Backspace", "Delete", "Insert", "Home", "End", "PageUp", "PageDown", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "ContextMenu", *(f"F{n}" for n in range(1, 13))}
SYSTEM_KEYS = {"Mod+Q", "Mod+W", "Mod+H", "Mod+Alt+H", "Mod+M", "Mod+Tab", "Mod+`", "Mod+Space", "Mod+Shift+3", "Mod+Shift+4", "Mod+Shift+5"}


def _chord(name: str, value) -> str:
    if not isinstance(value, str):
        raise SettingsError(f"Each key in {name} is written like Mod+Shift+S.")
    head, plus, last = value.rpartition("+") if not value.endswith("++") else (value[:-2], "+", "+")
    mods = head.split("+") if plus and head else []
    key_ok = last in NAMED_KEYS or (len(last) == 1 and last.isprintable() and not last.isspace() and last == last.upper())
    if not key_ok or mods != [m for m in ("Mod", "Alt", "Shift") if m in mods]:
        raise SettingsError(f"{value!r} in {name} is not a key: write Mod, Alt and Shift in that order, then one key such as S, the comma itself, F2 or ArrowUp.")
    if value in SYSTEM_KEYS:
        raise SettingsError(f"{value} belongs to the system on a Mac and cannot be a command's key.")
    return value


def _keys(name: str, value) -> dict:
    if not isinstance(value, dict) or len(value) > KEY_COMMANDS:
        raise SettingsError(f"{name} maps at most {KEY_COMMANDS} command ids to their keys.")
    kept: dict = {}
    for command, chords in value.items():
        if not isinstance(command, str) or len(command) > 80 or not COMMAND_ID.match(command):
            raise SettingsError(f"{command!r} in {name} is not a command id such as file.save.")
        if not isinstance(chords, list) or len(chords) > KEYS_EACH:
            raise SettingsError(f"{name}.{command} is a list of at most {KEYS_EACH} keys; an empty list means no key.")
        own = [_chord(f"{name}.{command}", c) for c in chords]
        if len(set(own)) != len(own):
            raise SettingsError(f"{name}.{command} names the same key twice.")
        kept[command] = own
    taken: dict = {}
    for command, chords in kept.items():
        for c in chords:
            if c in taken:
                raise SettingsError(f"{c} is given to both {taken[c]} and {command}; a key runs one command.")
            taken[c] = command
    return kept


DEFAULTS["keys"] = {}
CHECKS["keys"] = _keys

FIRST_KEYS_FILE = "window-keys.json"
FIRST_KEYS_MOST = 1000
WINDOW_KEYS = {"Tab", "Shift+Tab", "Mod+J", "Shift+F10", "ContextMenu", "Mod+R", "Mod+Shift+R", "F5", "F12"}


def remember_first_keys(given) -> int:
    if not isinstance(given, list) or len(given) > FIRST_KEYS_MOST:
        raise SettingsError(f"The window's keys are a list of at most {FIRST_KEYS_MOST} commands.")
    kept = []
    for entry in given:
        if not isinstance(entry, dict) or not isinstance(entry.get("id"), str) or not COMMAND_ID.match(entry["id"]) or len(entry["id"]) > 80:
            continue
        title, chords = entry.get("title"), entry.get("keys")
        if not isinstance(title, str) or len(title) > TEXT_LIMIT or not isinstance(chords, list) or len(chords) > KEYS_EACH:
            continue
        try:
            kept.append({"id": entry["id"], "title": title, "keys": [_chord(entry["id"], c) for c in chords]})
        except SettingsError:
            continue
    path = config.data_dir() / FIRST_KEYS_FILE
    part = path.with_name(path.name + ".part")
    part.write_text(json.dumps(kept, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    os.replace(part, path)
    return len(kept)


def first_keys() -> list[dict]:
    try:
        kept = json.loads((config.data_dir() / FIRST_KEYS_FILE).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    return kept if isinstance(kept, list) else []


def clean(changes: dict) -> dict:
    if not isinstance(changes, dict):
        raise SettingsError("Settings are given as one JSON object.")
    unknown = sorted(set(changes) - set(CHECKS))
    if unknown:
        raise SettingsError(f"There is no setting called {', '.join(unknown)}.")
    return {name: CHECKS[name](name, value) for name, value in changes.items()}


class Store:
    def __init__(self, data_dir: Path) -> None:
        self.path = Path(data_dir) / FILE_NAME
        self.lock = threading.RLock()
        self.values: dict = {}
        self.extra: dict = {}
        self.notice = ""
        self.serial = 0
        self.read()

    def read(self) -> None:
        with self.lock:
            self.values, self.extra = dict(DEFAULTS), {}
            try:
                raw = json.loads(self.path.read_text(encoding="utf-8"))
                if not isinstance(raw, dict):
                    raise ValueError("not an object")
            except FileNotFoundError:
                return
            except (OSError, ValueError, UnicodeDecodeError):
                self.set_aside()
                return
            for name, value in raw.items():
                if name == "format":
                    continue
                if name not in CHECKS:
                    self.extra[name] = value
                    continue
                try:
                    self.values[name] = CHECKS[name](name, value)
                except SettingsError:
                    pass

    def set_aside(self) -> None:
        aside = self.path.with_name(f"settings.unreadable-{time.strftime('%Y%m%d-%H%M%S')}.json")
        try:
            os.replace(self.path, aside)
            self.notice = f"The settings file could not be read; it was kept as {aside.name} and the first values are used."
        except OSError:
            self.notice = "The settings file could not be read; the first values are used."

    def write(self) -> None:
        body = {"format": FORMAT, **self.extra, **self.values}
        part = self.path.with_name(self.path.name + ".part")
        part.write_text(json.dumps(body, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        os.replace(part, self.path)

    def get(self) -> dict:
        with self.lock:
            return json.loads(json.dumps(self.values))

    def own(self, name: str):
        with self.lock:
            return json.loads(json.dumps(self.extra.get(name)))

    def set_own(self, changes: dict) -> None:
        with self.lock:
            self.extra.update(json.loads(json.dumps(changes)))
            self.write()

    def update(self, changes: dict) -> dict:
        checked = clean(changes)
        with self.lock:
            changed = sorted(name for name, value in checked.items() if self.values.get(name) != value)
            if changed:
                self.values.update(checked)
                self.write()
                self.serial += 1
            now = self.get()
        if changed:
            from app.doc import events

            events.publish({"type": "settings", "changed": changed, "settings": now})
        return now

    def reset(self, names: list[str] | None = None) -> dict:
        chosen = list(CHECKS) if not names else names
        unknown = sorted(set(chosen) - set(CHECKS))
        if unknown:
            raise SettingsError(f"There is no setting called {', '.join(unknown)}.")
        return self.update({name: json.loads(json.dumps(DEFAULTS[name])) for name in chosen})


_STORES: dict[str, Store] = {}
_GUARD = threading.Lock()


def store() -> Store:
    folder = config.data_dir()
    key = os.path.normcase(str(folder.resolve()))
    with _GUARD:
        if key not in _STORES:
            _STORES[key] = Store(folder)
        return _STORES[key]
