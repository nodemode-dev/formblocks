from __future__ import annotations

import copy
import json
import math

from app.ldraw.formblocks import ManualLine
from app.manual import arrange

from . import manual_parts
from .model import META

MODES = ("auto", "manual")
AXES = {"x": (1.0, 0.0, 0.0), "-x": (-1.0, 0.0, 0.0), "up": (0.0, -1.0, 0.0), "down": (0.0, 1.0, 0.0), "z": (0.0, 0.0, 1.0), "-z": (0.0, 0.0, -1.0)}
STEPS_MAX = 400
PER_PAGE_MAX = 6
DISTANCE_MAX = 2000.0
VIEWS = ("corner", "back-corner", "front", "back", "left", "right", "top", "step", "current")
PLACES = ("auto", "top-left", "top", "top-right", "left", "right", "bottom-left", "bottom", "bottom-right")
SHAPES = ("round", "square")
ZOOM_MIN, ZOOM_MAX = 0.4, 4.0
DETAIL_MIN, DETAIL_MAX = 1.5, 6.0
SIZE_MIN, SIZE_MAX = 10, 60
NOTE_MAX = 120
LABEL_MAX = 40
CALLOUTS_MAX = 8
SPOT_MAX = 1e6
TITLE_MAX = 120
LOOK_BYTES = 20000


def place_of(value):
    at = arrange.spot(value)
    return list(at) if at else value if value in PLACES else "auto"


def look_of(value) -> dict | None:
    if not isinstance(value, dict):
        return None
    out: dict = {}
    if isinstance(value.get("style"), str) and value["style"].strip():
        out["style"] = value["style"].strip().lower()[:40]
    title = " ".join(value["title"].split())[:TITLE_MAX] if isinstance(value.get("title"), str) else ""
    if title:
        out["title"] = title
    values = value.get("values")
    if isinstance(values, dict) and values and len(json.dumps(values, default=str)) <= LOOK_BYTES:
        out["values"] = copy.deepcopy(values)
    return out or None


def own_layout(value) -> dict:
    out: dict = {}
    for name in arrange.STEP_PARTS:
        part = value.get(name) if isinstance(value, dict) else None
        for field, got in (part.items() if isinstance(part, dict) else ()):
            try:
                clean = arrange.checked({name: {field: got}}, ValueError)[name][field]
            except (ValueError, TypeError):
                continue
            out.setdefault(name, {})[field] = list(clean) if isinstance(clean, tuple) else clean
    return out


def spot_of(value) -> list | None:
    if not isinstance(value, (list, tuple)) or len(value) != 3 or not all(_number(v, -SPOT_MAX, SPOT_MAX) is not None for v in value):
        return None
    return [round(float(v), 3) + 0.0 for v in value]


def angle_of(value) -> dict | None:
    if not isinstance(value, dict):
        return None
    out = {k: float(value[k]) for k, top in (("turn", 360.0), ("tilt", 90.0)) if _number(value.get(k), -top, top) is not None}
    return out or None


def detail_of(raw: dict, parts: list) -> dict | None:
    spot = spot_of(raw.get("spot"))
    if not parts and spot is None:
        return None
    size = _number(raw.get("size"), SIZE_MIN, SIZE_MAX)
    zoom = _number(raw.get("zoom"), DETAIL_MIN, DETAIL_MAX)
    return {
        "parts": [] if spot else parts, "spot": spot, "shape": raw.get("shape") if raw.get("shape") in SHAPES else None, "zoom": float(zoom) if zoom is not None else None,
        "place": place_of(raw.get("place")), "size": int(size) if size is not None else None,
        "label": " ".join(str(raw.get("label") or "").split())[:LABEL_MAX], "line": raw.get("line") is not False,
    }


def note_of(raw: dict, parts: list) -> dict | None:
    text = " ".join(str(raw.get("text") or "").split())[:NOTE_MAX]
    if not text:
        return None
    spot = spot_of(raw.get("spot"))
    return {"text": text, "parts": [] if spot else parts, "spot": spot, "place": place_of(raw.get("place")), "arrow": raw.get("arrow") is not False}


def _callouts(step: dict, alive: set) -> None:
    for field, clean in (("details", detail_of), ("notes", note_of)):
        kept = []
        for x in step.get(field) or []:
            parts = [p for p in x.get("parts") or [] if p in alive]
            if field == "notes" or parts or x.get("spot"):
                made = clean(x, parts)
                if made:
                    kept.append(made)
        step[field] = kept[:CALLOUTS_MAX]
    step["view"] = step.get("view") if step.get("view") in VIEWS else None
    step["angle"] = angle_of(step.get("angle"))
    step["flat"] = step.get("flat") if isinstance(step.get("flat"), bool) else None
    step["zoom"] = _number(step.get("zoom"), ZOOM_MIN, ZOOM_MAX)
    step["layout"] = own_layout(step.get("layout"))
    manual_parts.clean(step, alive)


def new_step(parts: list | None = None) -> dict:
    return {"parts": list(parts or []), "explode": [], "break": False, "per_page": None, "parts_list": True, "view": None, "angle": None, "flat": None, "zoom": None, "layout": {}, "details": [], "notes": []} | manual_parts.empty()


def _all(model) -> dict:
    found = (model.meta.get("project") or {}).get("manual")
    return found if isinstance(found, dict) else {}


def stored(model, key: str) -> dict | None:
    found = _all(model).get(key)
    return copy.deepcopy(found) if isinstance(found, dict) else None


def put(model, key: str, layout: dict | None) -> None:
    meta = model.writable(META)
    kept = {k: v for k, v in _all(model).items() if k != key and model.submodel(k) is not None}
    if layout is not None:
        kept[key] = layout
    meta["project"] = dict(meta.get("project") or {}) | {"manual": kept}


def look(model, key: str) -> dict:
    return look_of((stored(model, key) or {}).get("look")) or {}


def put_look(model, key: str, value: dict | None) -> None:
    layout = stored(model, key) or {"mode": "auto", "steps": [], "callouts": []}
    layout["look"] = look_of(value)
    put(model, key, layout if layout["look"] or layout.get("steps") or layout.get("callouts") else None)


def auto_steps(model, key: str) -> list[list[str]]:
    return [[i for i in step["items"] if isinstance(i, str)] for step in model.submodel(key)["steps"]]


def copied(layout: dict, ids: dict[str, str], keys: dict[str, str]) -> dict:
    """The layout of a submodel, pointing at the placements and submodels of its copy."""
    out = copy.deepcopy(layout)
    for step in out.get("steps") or []:
        for holder in [step, *(step.get("explode") or []), *(step.get("details") or []), *(step.get("notes") or [])]:
            holder["parts"] = [ids[p] for p in holder.get("parts") or [] if p in ids]
        manual_parts.copied(step, ids)
    out["callouts"] = [keys.get(k, k) for k in out.get("callouts") or []]
    return out


def uses(model, key: str) -> dict[str, list[str]]:
    out: dict[str, list[str]] = {}
    for pid in model.ids(key):
        inner = model.find(model.placement(pid)["part"])
        if inner is not None:
            out.setdefault(inner, []).append(pid)
    return out


def axis_of(value) -> tuple | None:
    if isinstance(value, str):
        return AXES.get(value.strip().lower())
    if isinstance(value, (list, tuple)) and len(value) == 3 and all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in value):
        size = math.sqrt(sum(float(v) * float(v) for v in value))
        return None if size < 1e-9 else tuple(round(float(v) / size, 6) + 0.0 for v in value)
    return None


def axis_name(axis) -> str | None:
    return next((name for name, v in AXES.items() if all(abs(v[i] - axis[i]) < 1e-6 for i in range(3))), None)


def reconcile(model, key: str, layout: dict | None) -> dict:
    out = copy.deepcopy(layout) if layout else {"mode": "auto", "steps": [], "callouts": []}
    auto = auto_steps(model, key)
    known = [pid for step in auto for pid in step]
    alive = set(known)
    if not out.get("steps"):
        out["steps"] = [new_step(s) for s in auto]
    placed: set[str] = set()
    for step in out["steps"]:
        step["parts"] = [p for p in dict.fromkeys(step.get("parts") or []) if p in alive and p not in placed]
        placed.update(step["parts"])
        here = set(step["parts"])
        groups = []
        for g in step.get("explode") or []:
            ids = [p for p in g.get("parts") or [] if p in here]
            if ids and g.get("axis"):
                groups.append({"parts": ids, "axis": list(g["axis"]), "distance": g.get("distance")})
        step["explode"] = groups
        step.setdefault("break", False)
        step.setdefault("per_page", None)
        step.setdefault("parts_list", True)
        _callouts(step, alive)
    for n, step in enumerate(auto):
        for pid in step:
            if pid not in placed:
                out["steps"][min(n, len(out["steps"]) - 1)]["parts"].append(pid)
                placed.add(pid)
    used = uses(model, key)
    out["callouts"] = [k for k in dict.fromkeys(out.get("callouts") or []) if k in used]
    out["mode"] = out.get("mode") if out.get("mode") in MODES else "auto"
    return out


def active(model, key: str) -> dict | None:
    found = stored(model, key)
    if not found or found.get("mode") != "manual":
        return None
    return reconcile(model, key, found)


def step_of(layout: dict, pid: str) -> int | None:
    return next((n for n, s in enumerate(layout["steps"]) if pid in s["parts"]), None)


def _number(value, low: float, high: float):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        return None
    return value if low <= value <= high else None


def _line(model, key: str, layout: dict) -> ManualLine:
    order = {pid: n for n, pid in enumerate(model.ids(key))}
    steps = []
    for s in layout["steps"]:
        made: dict = {"parts": [order[p] for p in s["parts"] if p in order]}
        groups = [{"parts": [order[p] for p in g["parts"] if p in order], "axis": [round(c, 6) + 0.0 for c in g["axis"]], "distance": g.get("distance")} for g in s.get("explode") or []]
        groups = [g for g in groups if g["parts"]]
        if groups:
            made["explode"] = groups
        if s.get("break"):
            made["break"] = True
        if s.get("per_page"):
            made["per_page"] = s["per_page"]
        if s.get("parts_list") is False:
            made["parts_list"] = False
        for field in ("view", "angle", "flat", "zoom"):
            if s.get(field) is not None:
                made[field] = s[field]
        if s.get("layout"):
            made["layout"] = s["layout"]
        for field in ("details", "notes"):
            rows = [{k: v for k, v in x.items() if k != "parts" and v not in (None, "") and not (k == "place" and v == "auto") and not (k in ("line", "arrow") and v is True)}
                    | ({"parts": [order[p] for p in x["parts"] if p in order]} if x.get("parts") else {}) for x in s.get(field) or []]
            if rows:
                made[field] = rows
        steps.append(made | manual_parts.line(s, order))
    body = {"submodel": model.name_of(key), "mode": layout.get("mode", "auto"), "steps": steps, "callouts": [model.name_of(k) for k in layout.get("callouts") or [] if model.submodel(k) is not None]}
    if look_of(layout.get("look")):
        body["look"] = look_of(layout["look"])
    return ManualLine(text=json.dumps(body, ensure_ascii=False, separators=(",", ":")))


def records(model) -> list[ManualLine]:
    out = []
    for key in model.keys():
        found = _all(model).get(key)
        if isinstance(found, dict):
            out.append(_line(model, key, _settled(model, key, found)))
    return out


def _settled(model, key: str, found: dict) -> dict:
    out = reconcile(model, key, found)
    if out["mode"] == "auto" and not found.get("steps"):
        out["steps"] = []
    return out


def _rows(raw: dict, field: str) -> list:
    found = raw.get(field)
    return found if isinstance(found, list) else []


def _read_one(model, raw: dict) -> tuple[str, dict] | None:
    name = raw.get("submodel")
    key = model.find(name) if isinstance(name, str) else None
    if key is None:
        return None
    ids = model.ids(key)
    pid = lambda n: ids[n] if isinstance(n, int) and not isinstance(n, bool) and 0 <= n < len(ids) else None
    steps = []
    for s in _rows(raw, "steps")[:STEPS_MAX]:
        if not isinstance(s, dict):
            continue
        step = new_step([p for p in (pid(n) for n in _rows(s, "parts")) if p])
        for g in _rows(s, "explode"):
            if not isinstance(g, dict):
                continue
            axis = axis_of(g.get("axis"))
            parts = [p for p in (pid(n) for n in _rows(g, "parts")) if p]
            if axis and parts:
                step["explode"].append({"parts": parts, "axis": list(axis), "distance": _number(g.get("distance"), 0.0, DISTANCE_MAX)})
        step["break"] = s.get("break") is True
        per = _number(s.get("per_page"), 1, PER_PAGE_MAX)
        step["per_page"] = int(per) if per is not None and float(per).is_integer() else None
        step["parts_list"] = s.get("parts_list") is not False
        for field in ("view", "angle", "flat", "zoom", "layout"):
            step[field] = s.get(field)
        for field in ("details", "notes"):
            step[field] = [dict(x, parts=[p for p in (pid(n) for n in _rows(x, "parts")) if p]) for x in _rows(s, field) if isinstance(x, dict)]
        step.update(manual_parts.read(s, pid))
        _callouts(step, set(ids))
        steps.append(step)
    callouts = [model.find(n) for n in _rows(raw, "callouts") if isinstance(n, str)]
    mode = raw.get("mode") if raw.get("mode") in MODES else "auto"
    return key, {"mode": mode, "steps": steps, "callouts": [k for k in callouts if k], "look": look_of(raw.get("look"))}


def from_records(model, lines) -> dict:
    out: dict = {}
    for line in lines:
        try:
            raw = json.loads(line.text)
        except (ValueError, RecursionError):
            continue
        got = _read_one(model, raw) if isinstance(raw, dict) else None
        if got and got[0] not in out:
            out[got[0]] = _settled(model, got[0], got[1])
    return out


def rename(model, old: str, new: str) -> None:
    found = _all(model)
    if old not in found and not any(old in (v.get("callouts") or []) for v in found.values() if isinstance(v, dict)):
        return
    moved = {}
    for k, v in found.items():
        v = copy.deepcopy(v)
        v["callouts"] = [new if c == old else c for c in v.get("callouts") or []]
        moved[new if k == old else k] = v
    meta = model.writable(META)
    meta["project"] = dict(meta.get("project") or {}) | {"manual": moved}
