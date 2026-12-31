from __future__ import annotations

import copy

NINE = ("top-left", "top", "top-right", "left", "centre", "right", "bottom-left", "bottom", "bottom-right")
EDGES = tuple(p for p in NINE if p != "centre")
COLUMNS = ("left-column", "right-column")
AUTO = ("auto",) + EDGES
FOLIO = ("top-left", "top", "top-right", "bottom-left", "bottom", "bottom-right")
SHAPES = ("round", "square")
ZOOMS = ("smart", "model", "step")
PAGE_LOOKS = ("number", "progress", "none")

DEFAULT = {
    "padding": 12.0,
    "gap": 12.0,
    "picture": {"place": "centre", "size": 88, "zoom": "smart", "padding": 0.0, "gap": 12.0, "edges": 0.0, "materials": True},
    "parts": {"place": "top-left", "size": 45, "padding": 10.0, "gap": 10.0, "picture": 54.0, "count": 12.0, "columns": 0},
    "number": {"place": "top-left", "size": 44.0, "padding": 0.0, "gap": 10.0},
    "sub": {"place": "top-right", "size": 32, "padding": 10.0, "gap": 10.0},
    "details": {"place": "auto", "size": 27, "padding": 0.0, "gap": 12.0, "shape": "round", "label": 9.5},
    "notes": {"place": "auto", "size": 10.0, "padding": 7.0, "gap": 12.0, "width": 140.0},
    "page_number": {"place": "bottom-right", "size": 9.0, "padding": 0.0, "gap": 6.0, "look": "number"},
    "title": {"place": "bottom-left", "size": 9.0, "padding": 0.0, "gap": 6.0, "shown": True},
    "outline": {"width": 1.6, "halo": "auto"},
}

RANGES = {
    "padding": (0.0, 60.0), "gap": (2.0, 60.0),
    "picture.size": (50, 100), "picture.padding": (0.0, 60.0), "picture.gap": (2.0, 60.0), "picture.edges": (0.0, 4.0),
    "parts.size": (15, 100), "parts.padding": (2.0, 40.0), "parts.gap": (2.0, 40.0), "parts.picture": (16.0, 160.0), "parts.count": (6.0, 36.0), "parts.columns": (0, 8),
    "number.size": (8.0, 140.0), "number.padding": (0.0, 40.0), "number.gap": (0.0, 40.0),
    "sub.size": (12, 60), "sub.padding": (2.0, 40.0), "sub.gap": (2.0, 40.0),
    "details.size": (10, 60), "details.padding": (0.0, 20.0), "details.gap": (4.0, 40.0), "details.label": (6.0, 24.0),
    "notes.size": (6.0, 28.0), "notes.padding": (2.0, 24.0), "notes.gap": (4.0, 60.0), "notes.width": (50.0, 320.0),
    "page_number.size": (5.0, 36.0), "page_number.padding": (0.0, 20.0), "page_number.gap": (0.0, 30.0),
    "title.size": (5.0, 36.0), "title.padding": (0.0, 20.0), "title.gap": (0.0, 30.0),
    "outline.width": (0.4, 6.0),
}
PICKS = {
    "picture.place": NINE, "picture.zoom": ZOOMS,
    "parts.place": EDGES + COLUMNS, "number.place": EDGES, "sub.place": EDGES + COLUMNS,
    "details.place": AUTO, "details.shape": SHAPES, "notes.place": AUTO,
    "page_number.place": FOLIO, "page_number.look": PAGE_LOOKS, "title.place": FOLIO, "outline.halo": ("auto", "on", "off"),
}
SWITCHES = ("title.shown", "picture.materials")
WHOLE = ("picture.size", "parts.size", "parts.columns", "sub.size", "details.size")
CALLOUT = {"top-left": "top-left", "left": "left-column", "right": "right-column", "bottom": "bottom"}
CALLOUT_OF = {"top-left": "top-left", "top": "top-left", "left": "left", "left-column": "left", "bottom-left": "bottom", "bottom": "bottom", "bottom-right": "bottom", "right": "right", "right-column": "right", "top-right": "right"}
FRAME_PADDING = 10.0
ANYWHERE = ("picture.place", "parts.place", "number.place", "sub.place", "details.place", "notes.place")
STEP_PARTS = ("picture", "parts", "number", "sub")


def spot(value) -> tuple | None:
    if not isinstance(value, (list, tuple)) or len(value) != 2 or any(isinstance(v, bool) or not isinstance(v, (int, float)) or not 0 <= v <= 1 for v in value):
        return None
    return tuple(round(float(v), 4) + 0.0 for v in value)


def nearest(place) -> str:
    if isinstance(place, str):
        return place
    across, down = (("left", "", "right")[round(place[0] * 2)], ("top", "", "bottom")[round(place[1] * 2)])
    return "-".join(p for p in (down, across) if p) or "centre"


def set_in(region, w: float, h: float, at) -> tuple[float, float, float, float]:
    x, y, rw, rh = region
    return x + at[0] * max(0.0, rw - w), y + at[1] * max(0.0, rh - h), w, h


def merged(base: dict, over: dict | None) -> dict:
    out = copy.deepcopy(base)
    for key, value in (over or {}).items():
        if isinstance(value, dict) and isinstance(out.get(key), dict):
            out[key].update(value)
        else:
            out[key] = value
    return out


def checked(given, problem) -> dict:
    if not isinstance(given, dict):
        raise problem("values.layout is an object of page elements: %s." % ", ".join(DEFAULT))
    out: dict = {}
    for name, value in given.items():
        if name not in DEFAULT:
            raise problem("values.layout: %s is not one of %s." % (name, ", ".join(DEFAULT)))
        if not isinstance(DEFAULT[name], dict):
            out[name] = _one(name, value, problem)
            continue
        if not isinstance(value, dict):
            raise problem("values.layout.%s is an object with any of %s." % (name, ", ".join(DEFAULT[name])))
        for field, got in value.items():
            if field not in DEFAULT[name]:
                raise problem("values.layout.%s: %s is not one of %s." % (name, field, ", ".join(DEFAULT[name])))
            out.setdefault(name, {})[field] = _one("%s.%s" % (name, field), got, problem)
    return out


def _one(path: str, value, problem):
    if path in PICKS:
        if path in ANYWHERE and not isinstance(value, str):
            at = spot(value)
            if at is None:
                raise problem("values.layout.%s is one of %s, or [x, y] from 0 to 1 of the free room." % (path, ", ".join(PICKS[path])))
            return at
        if value not in PICKS[path]:
            raise problem("values.layout.%s is one of %s." % (path, ", ".join(PICKS[path])))
        return value
    if path in SWITCHES:
        if not isinstance(value, bool):
            raise problem("values.layout.%s is true or false." % path)
        return value
    low, high = RANGES[path]
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not low <= value <= high or path in WHOLE and int(value) != value:
        raise problem("values.layout.%s is a%s number from %g to %g." % (path, " whole" if path in WHOLE else "", low, high))
    return int(value) if path in WHOLE else float(value)


def options() -> dict:
    out: dict = {}
    for name, value in DEFAULT.items():
        fields = value if isinstance(value, dict) else {None: value}
        for field, start in fields.items():
            path = name if field is None else "%s.%s" % (name, field)
            entry = {"default": start}
            if path in PICKS:
                entry["choices"] = list(PICKS[path])
                if path in ANYWHERE:
                    entry["anywhere"] = True
            elif path in RANGES:
                entry["from"], entry["to"] = RANGES[path]
                entry["whole"] = path in WHOLE
            else:
                entry["switch"] = True
            if field is None:
                out[name] = entry
            else:
                out.setdefault(name, {})[field] = entry
    return out


def plain(style: dict) -> dict:
    k = float(style.get("scale", 1.0))
    page = style.get("page") or (612.0, 792.0)
    small = min(page) < 400
    per = int(style.get("per_page", 1))
    out = copy.deepcopy(DEFAULT)
    out["parts"]["picture"] = round(54.0 * k * (0.8 if per > 1 else 1.0), 1)
    out["parts"]["count"] = max(7.0 if small else 9.0, round(12.0 * k, 1))
    out["number"]["size"] = round((44.0 if per == 1 else 30.0) * k, 1)
    for name in ("page_number", "title"):
        out[name]["size"] = max(6.5 if small else 8.0, round(9.0 * k, 1))
    for name in ("padding", "gap"):
        out[name] = 8.0 if small else 12.0
    if small:
        out["parts"]["padding"], out["notes"]["width"], out["notes"]["size"], out["details"]["label"] = 6.0, 100.0, 7.5, 7.0
    out["parts"]["place"] = CALLOUT.get(style.get("callout"), "top-left")
    return out


def of(style: dict) -> dict:
    return settled(merged(plain(style), style.get("layout")), style)


def settled(out: dict, style: dict) -> dict:
    for part in out.values():
        if isinstance(part, dict) and isinstance(part.get("place"), list):
            part["place"] = tuple(part["place"])
    if style.get("frame"):
        out["padding"] = max(FRAME_PADDING, float(out["padding"]))
    return out
