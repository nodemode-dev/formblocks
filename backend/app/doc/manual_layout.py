from __future__ import annotations

import copy
import json
import math

from app.ldraw.formblocks import ManualLine

from .model import META

MODES = ("auto", "manual")
AXES = {"x": (1.0, 0.0, 0.0), "-x": (-1.0, 0.0, 0.0), "up": (0.0, -1.0, 0.0), "down": (0.0, 1.0, 0.0), "z": (0.0, 0.0, 1.0), "-z": (0.0, 0.0, -1.0)}
STEPS_MAX = 400
PER_PAGE_MAX = 6
DISTANCE_MAX = 2000.0


def new_step(parts: list | None = None) -> dict:
    return {"parts": list(parts or []), "explode": [], "break": False, "per_page": None, "parts_list": True}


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


def auto_steps(model, key: str) -> list[list[str]]:
    return [[i for i in step["items"] if isinstance(i, str)] for step in model.submodel(key)["steps"]]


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
        steps.append(made)
    body = {"submodel": model.name_of(key), "mode": layout.get("mode", "auto"), "steps": steps, "callouts": [model.name_of(k) for k in layout.get("callouts") or [] if model.submodel(k) is not None]}
    return ManualLine(text=json.dumps(body, ensure_ascii=False, separators=(",", ":")))


def records(model) -> list[ManualLine]:
    out = []
    for key in model.keys():
        found = _all(model).get(key)
        if isinstance(found, dict):
            out.append(_line(model, key, reconcile(model, key, found)))
    return out


def _read_one(model, raw: dict) -> tuple[str, dict] | None:
    name = raw.get("submodel")
    key = model.find(name) if isinstance(name, str) else None
    if key is None:
        return None
    ids = model.ids(key)
    pid = lambda n: ids[n] if isinstance(n, int) and not isinstance(n, bool) and 0 <= n < len(ids) else None
    steps = []
    for s in (raw.get("steps") or [])[:STEPS_MAX]:
        if not isinstance(s, dict):
            continue
        step = new_step([p for p in (pid(n) for n in s.get("parts") or []) if p])
        for g in s.get("explode") or []:
            if not isinstance(g, dict):
                continue
            axis = axis_of(g.get("axis"))
            parts = [p for p in (pid(n) for n in g.get("parts") or []) if p]
            if axis and parts:
                step["explode"].append({"parts": parts, "axis": list(axis), "distance": _number(g.get("distance"), 0.0, DISTANCE_MAX)})
        step["break"] = s.get("break") is True
        per = _number(s.get("per_page"), 1, PER_PAGE_MAX)
        step["per_page"] = int(per) if per is not None and float(per).is_integer() else None
        step["parts_list"] = s.get("parts_list") is not False
        steps.append(step)
    callouts = [model.find(n) for n in raw.get("callouts") or [] if isinstance(n, str)]
    mode = raw.get("mode") if raw.get("mode") in MODES else "auto"
    return key, {"mode": mode, "steps": steps, "callouts": [k for k in callouts if k]}


def from_records(model, lines) -> dict:
    out: dict = {}
    for line in lines:
        try:
            raw = json.loads(line.text)
        except ValueError:
            continue
        got = _read_one(model, raw) if isinstance(raw, dict) else None
        if got and got[0] not in out:
            out[got[0]] = reconcile(model, got[0], got[1])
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
