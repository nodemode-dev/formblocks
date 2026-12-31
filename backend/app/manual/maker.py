from __future__ import annotations

import copy
import hashlib
import json
import os
import shutil
import threading
from collections import OrderedDict
from pathlib import Path

import numpy as np

from app.cmd.registry import CommandError
from app.cmd.commands.picture import _unlocked
from app.doc import camera, events, manual_layout, manual_parts, partslist, views
from app.manual import arrange, drawing, explode, geometry
from app.manual.book import Manual, Row, Step
from app.manual.pages import paginate
from app.mesh import scene
from app.services import library_host, model_info
from app.services.picture import PictureProblem, broker

STEPS_MAX = 400
CREDIT = "Building instructions made with FormBlocks"
PROJECTIONS = ("orthographic", "perspective")
VIEWS = ("corner", "back-corner", "front", "back", "left", "right", "top", "step", "current")
POSED = ("step", "current")
FINALS = {"corner": ("back-corner", "top"), "back-corner": ("corner", "top"), "top": ("corner", "back-corner")}
ASPECT = 1.5
NEAR_COLOUR = 0.30
UNIT = 3.0
_lock = threading.RLock()
_stamps: dict = {}
_bodies: OrderedDict = OrderedDict()
_books: OrderedDict = OrderedDict()
_laid: OrderedDict = OrderedDict()


def _kept(store: OrderedDict, key, make, most: int):
    with _lock:
        if key in store:
            store.move_to_end(key)
            return store[key]
    made = make()
    with _lock:
        store[key] = made
        while len(store) > most:
            store.popitem(last=False)
    return made


def library_key() -> str:
    from app.services import connect_host

    try:
        return str(connect_host.service().library_key())
    except (ValueError, OSError, RuntimeError):
        return ""


def stamp(doc) -> str:
    at = (id(doc.model), doc.revision)
    with _lock:
        if _stamps.get("at") == at:
            return _stamps["stamp"]
    m = doc.model
    body = [library_key()]
    for key in m.keys():
        body.append([m.name_of(key), views.title_of(m.submodel(key))])
        for step in m.submodel(key)["steps"]:
            row = [step.get("camera")]
            for pid in step["items"]:
                if isinstance(pid, str):
                    p = m.placement(pid)
                    row.append([pid, p["part"], p["colour"], p["position"], p["rotation"], bool(p["hidden"])])
            body.append(row)
    made = hashlib.sha256(json.dumps(body, separators=(",", ":"), default=list).encode("utf-8")).hexdigest()[:24]
    with _lock:
        _stamps.update(at=at, stamp=made)
    return made


def body(doc, chain: list[str]) -> geometry.Body:
    return _kept(_bodies, (stamp(doc), tuple(chain)), lambda: geometry.Body(doc, chain), 12)


def angle_of(value, field: str = "angle") -> dict | None:
    if value is None:
        return None
    if not isinstance(value, dict) or set(value) - {"turn", "tilt"} or not value:
        raise CommandError("%s is an object with turn (degrees around the model, 0 from the front, 90 from the right) and tilt (degrees above it, -90 to 90)." % field)
    out = {}
    for name, low, high in (("turn", -360, 360), ("tilt", -90, 90)):
        got = value.get(name)
        if got is None:
            continue
        if isinstance(got, bool) or not isinstance(got, (int, float)) or not low <= got <= high:
            raise CommandError("%s: %s is from %d to %d degrees." % (field, name, low, high))
        out[name] = float(got)
    return out


def view_name(value, field: str = "view") -> str | None:
    if value is None:
        return None
    text = str(value).strip().lower()
    if text not in VIEWS:
        raise CommandError("%s is one of %s." % (field, ", ".join(VIEWS)))
    return text


def turned(name: str, angle: dict | None, flat: bool) -> tuple[float, float]:
    turn, tilt = (geometry.FLAT if flat else geometry.PRESETS).get(name, geometry.PRESETS["corner"])
    if angle:
        turn, tilt = angle.get("turn", turn), angle.get("tilt", tilt)
    return turn, tilt


class Look:
    def __init__(self, doc, own: geometry.Body, name: str, angle: dict | None, flat: bool, orthographic: bool) -> None:
        self.doc, self.name, self.angle, self.flat, self.orthographic = doc, name, angle, flat, orthographic
        self.held: dict = {}

    def view(self, own: geometry.Body, step: int | None, along=None, name=None, angle=None, flat=None) -> geometry.View:
        set_here = name is not None or angle is not None or flat is not None
        name = name or (self.name if self.name not in POSED or not set_here else "corner")
        angle = angle if set_here else self.angle
        flat = self.flat if flat is None else flat
        if name in POSED and (own.uses[len(self.doc.view["editing"]) - 1:] or angle):
            name = "corner"
        if name in POSED:
            return self._kept((id(own), name, step), lambda: self._posed(own, name, step))
        if name == "corner" and not angle and not flat and along is not None:
            back, _up = geometry.aim(*geometry.PRESETS["corner"])
            if abs(float(np.dot(scene.to_scene(np.array([along], dtype=float))[0], back))) > 0.9:
                name = "back-corner"
        turn, tilt = turned(name, angle, flat)
        return self._kept((id(own), name, turn, tilt), lambda: own.view(turn, tilt, self.orthographic, name))

    def _kept(self, key, make):
        if key not in self.held:
            self.held[key] = make()
        return self.held[key]

    def _posed(self, own, name: str, step: int | None) -> geometry.View:
        cam = None
        if name == "step" and step is not None:
            steps = self.doc.model.submodel(self.doc.editing)["steps"]
            cam = steps[min(step, len(steps)) - 1].get("camera") if steps else None
        if not isinstance(cam, dict):
            cam = camera.held(self.doc.model)
        if not isinstance(cam, dict):
            return own.view(*geometry.PRESETS["corner"], self.orthographic, "corner")
        view = own.posed(camera.scene_pose(cam), float(cam["fov"]), self.orthographic, name)
        view.framed = (view.framed, float(cam.get("aspect") or ASPECT))
        return view


def _row(r: dict, library, key: str) -> Row:
    value = r.get("colourValue") or "#999999"
    return Row(int(r.get("count", 1)), r["part"], str(r.get("number") or r["part"]).removesuffix(".dat"), r.get("description") or r["part"], r.get("colourName") or "",
               value if str(value).startswith("#") else "#" + str(value), int(r.get("colour", 16)), geometry.part_size(library, key, r["part"]) if not r.get("submodel") else (60.0, 46.0))


def _rows_of(model, key: str, pids: list, whole: set, library, stamped: str) -> list[Row]:
    found: dict = {}

    def add(name: str, colour: int, holder: str, use) -> None:
        entry = found.setdefault((name.lower(), colour), partslist.Tally(use=use))
        entry.count += 1
        entry.holders[holder] = None

    for pid in pids:
        p = model.placement(pid)
        inner = model.find(p["part"])
        if inner is None:
            add(p["part"], p["colour"], pid, None)
        elif inner in whole:
            add(model.name_of(inner), p["colour"], pid, inner)
        else:
            for part, colour in partslist.names(model, inner, p["colour"], (key,)):
                add(part, colour, pid, None)
    return [_row(r, library, stamped) for r in partslist.rows(model, found, model_info.Labels())]


def _placed(plan, own: geometry.Body):
    if plan is None or len(own.uses) == 0:
        return plan
    turn = lambda v: _in_scene(own.turn @ scene.from_scene(np.array([v], dtype=float))[0])
    move = lambda v: _in_scene(own.turn @ scene.from_scene(np.array([v], dtype=float))[0] + own.move)
    out = explode.Plan({k: turn(v) for k, v in plan.offsets.items()}, [a | {"from": move(a["from"]), "to": move(a["to"])} for a in plan.arrows], tuple(own.turn @ np.array(plan.along)) if plan.along else None, None)
    if plan.sub:
        out.sub = {"only": plan.sub["only"], "offsets": {k: turn(v) for k, v in plan.sub["offsets"].items()}, "arrows": [a | {"from": move(a["from"]), "to": move(a["to"])} for a in plan.sub["arrows"]]}
    return out


def _in_scene(v) -> list:
    return [round(float(c), 3) + 0.0 for c in scene.to_scene(np.array([v], dtype=float))[0]]


def _marked(own: geometry.Body, marks: list) -> tuple:
    plan = explode.Plan()
    guides = []
    for g in marks:
        axis = np.array(g["axis"], dtype=float)
        found = [own.box(pid) for pid in g["parts"] if pid in own.leaves]
        if not found:
            continue
        low = np.min([b[0] for b in found], axis=0)
        high = np.max([b[1] for b in found], axis=0)
        dist = float(g.get("distance") or explode._reach((tuple(low), tuple(high)), tuple(axis)))
        shift = axis * dist
        tip = (low + high) / 2 - axis * 0.5 * float(np.abs(axis) @ (high - low))
        for pid in g["parts"]:
            plan.offsets[pid] = _in_scene(own.turn @ shift)
        at = lambda k: _in_scene(own.turn @ (tip + shift * k) + own.move)
        plan.arrows.append({"from": at(0.85), "to": at(0.1), "parts": list(g["parts"])})
        guides.append({"from": at(1.0), "to": at(0.0), "parts": list(g["parts"])})
        plan.along = plan.along or tuple(own.turn @ axis)
    return plan, guides


def _by_hand(own: geometry.Body, step: dict, plan, guides: list) -> tuple:
    """The plan of a step with what a person moved on its picture in place of what was found for those parts."""
    moved, plain = step.get("moved") or [], step.get("auto_arrows") is not False
    if not moved and plain:
        return plan, guides
    made = explode.Plan(dict(plan.offsets), list(plan.arrows), plan.along, copy.deepcopy(plan.sub)) if plan else explode.Plan()
    guides = list(guides)
    for where in manual_parts.WHERE:
        groups = [g for g in moved if g["where"] == where]
        if not groups or where == "sub" and not made.sub:
            continue
        taken = {p for g in groups for p in g["parts"]}
        left = lambda rows: [a for a in rows if not a.get("parts") or not taken.issuperset(a["parts"])]
        offsets, arrows = (made.offsets, left(made.arrows)) if where == "picture" else (made.sub["offsets"], left(made.sub["arrows"]))
        if where == "picture":
            guides = left(guides)
        for g in groups:
            size = float(np.linalg.norm(g["by"]))
            got, lines = _marked(own, [{"parts": g["parts"], "axis": [c / size for c in g["by"]], "distance": size}])
            offsets.update(got.offsets)
            if g["arrow"]:
                arrows += got.arrows
                guides += lines if where == "picture" else []
        if where == "picture":
            made.arrows = arrows
        else:
            made.sub["arrows"] = arrows
    if not plain:
        made.arrows, guides = [], []
        if made.sub:
            made.sub["arrows"] = []
    return made, guides


def _recipes(doc) -> tuple[list[dict], set, int]:
    m, key = doc.model, doc.editing
    layout = manual_layout.active(m, key)
    if layout is None:
        steps, shown, out = manual_layout.auto_steps(m, key), [], []
        for n, fresh in enumerate(steps, 1):
            shown += fresh
            out.append({"sub": None, "number": n, "index": n, "shown": list(shown), "fresh": list(fresh), "step": manual_layout.new_step(fresh), "camera": n, "inset": None})
        return out, set(), len(steps)
    used, whole = manual_layout.uses(m, key), set(layout["callouts"])
    out, shown, number = [], [], 0
    for at, s in enumerate(layout["steps"], 1):
        if not s["parts"]:
            continue
        for sub in layout["callouts"]:
            if used[sub][0] not in s["parts"]:
                continue
            inner = manual_layout.active(m, sub)
            runs = [(n, x) for n, x in enumerate(inner["steps"] if inner else [manual_layout.new_step(p) for p in manual_layout.auto_steps(m, sub)], 1) if x["parts"]]
            seen: list[str] = []
            for j, (n, x) in enumerate(runs, 1):
                seen += x["parts"]
                out.append({"sub": sub, "number": j, "index": n, "shown": list(seen), "fresh": list(x["parts"]), "step": x, "camera": min(j, m.step_count(sub)), "inset": None})
        number += 1
        shown += s["parts"]
        inset = next((sub for sub in layout["callouts"] if used[sub][0] in s["parts"]), None)
        out.append({"sub": None, "number": number, "index": at, "shown": list(shown), "fresh": list(s["parts"]), "step": s, "camera": number, "inset": inset})
    if not out:
        raise CommandError("The manual layout of %s has no parts in any step." % m.name_of(key))
    return out, whole, number


def _plans(doc, recipes: list[dict]) -> dict:
    from app.cmd.commands import build
    from app.services import connect_host

    edges, everyone = build._joins(doc)
    boxes = {pid: connect_host._box_of(p.shape.bounds, p.pose) for pid, p in everyone.items()}
    out = {}
    for i, r in enumerate(recipes):
        if r["sub"] is None and not r["step"]["explode"]:
            fresh = set(r["fresh"])
            out[i] = explode.plan_step(edges, everyone, boxes, [p for p in r["fresh"] if p in everyone], {p for p in r["shown"] if p not in fresh})
    return out


def options(style: dict, view=None, angle=None, flat=None, projection=None, outline=None, explode_=None, final_views=None, part_pictures=None) -> dict:
    if projection is not None and projection not in PROJECTIONS:
        raise CommandError("projection is orthographic or perspective.")
    chosen = view_name(view) or style.get("view") or "corner"
    turn = angle_of(angle) if angle is not None else (style.get("angle") if view is None else None)
    return {
        "view": chosen, "angle": turn, "flat": bool(style.get("flat", False) if flat is None else flat),
        "orthographic": (projection or style.get("projection", "orthographic")) == "orthographic",
        "outline": bool(style.get("outline", True) if outline is None else outline),
        "explode": bool(style.get("explode", True) if explode_ is None else explode_),
        "final_views": bool(style.get("final_views", True) if final_views is None else final_views),
        "part_pictures": part_pictures is not False,
    }


def title_for(doc, title: str | None) -> str:
    return " ".join((title or views.title_of(doc.model.submodel(doc.editing)) or doc.model.name_of(doc.editing)).split())[:120] or "Untitled"


def book(doc, opts: dict) -> Manual:
    chain = list(doc.view["editing"])
    layouts = json.dumps([{f: v for f, v in (manual_layout.stored(doc.model, k) or {}).items() if f != "look"} for k in doc.model.keys()], sort_keys=True, default=list)
    cam = camera.held(doc.model) if opts["view"] == "current" or opts["view"] == "step" else None
    key = (stamp(doc), tuple(chain), hashlib.sha256(layouts.encode("utf-8")).hexdigest(), json.dumps([cam, *[opts[k] for k in ("view", "angle", "flat", "orthographic", "explode", "part_pictures")]], default=list))
    return _kept(_books, key, lambda: _book(doc, chain, opts), 6)


def _book(doc, chain: list[str], opts: dict) -> Manual:
    m, key = doc.model, doc.editing
    recipes, whole, number = _recipes(doc)
    if len(recipes) > STEPS_MAX:
        raise CommandError("This manual has %d steps; a manual holds at most %d." % (len(recipes), STEPS_MAX))
    if not recipes:
        raise CommandError("The submodel being edited has no steps to put in a manual.")
    library, lib_key = library_host.service(), library_key()
    own = body(doc, chain)
    look = Look(doc, own, opts["view"], opts["angle"], opts["flat"], opts["orthographic"])
    plans = _plans(doc, recipes) if opts["explode"] else {}
    used = manual_layout.uses(m, key)
    made, before = [], {}
    finished: dict = {}

    def sub_body(sub: str):
        return body(doc, chain + [sub])

    def finished_shot(sub: str, view_of: Look):
        if sub not in finished:
            inner = sub_body(sub)
            ids = list(m.ids(sub))
            finished[sub] = geometry.Shot(inner, view_of.view(inner, None), ids, [], within=inner.uses[-1])
        return finished[sub]

    for i, r in enumerate(recipes):
        s, sub = r["step"], r["sub"]
        here = own if sub is None else sub_body(sub)
        within = None if sub is None else here.uses[-1]
        plan, guides = None, []
        if s["explode"]:
            plan, guides = _marked(here, s["explode"])
        elif sub is None:
            plan = _placed(plans.get(i), own)
        view = look.view(here, r["camera"], plan.along if plan else None, s.get("view"), s.get("angle"), s.get("flat"))
        plan, guides = _by_hand(here, s, plan, guides)
        ends = lambda rows_: [{"from": a["from"], "to": a["to"]} for a in rows_]
        put = lambda v: _in_scene(here.turn @ np.array(v, dtype=float) + here.move)
        drawn = [{"from": put(a["from"]), "to": put(a["to"])} for a in s.get("arrows") or []]
        gone = set(s.get("hidden") or [])
        seen = lambda pids: [p for p in pids if p not in gone]
        shot = geometry.Shot(here, view, seen(r["shown"]), seen(r["fresh"]), plan.offsets if plan else None, (ends(plan.arrows) if plan else []) + drawn, ends(guides), within, before.get(sub))
        shot.marks = [{"parts": seen(x["parts"]), "colour": x["colour"]} for x in s.get("marked") or [] if seen(x["parts"])]
        own_picture = (s.get("layout") or {}).get("picture") or {}
        shot.edges, shot.worn = own_picture.get("edges"), own_picture.get("materials")
        before[sub] = shot
        inner_whole = whole if sub is None else set()
        rows = _rows_of(m, sub or key, r["fresh"], inner_whole, library, lib_key) if s["parts_list"] else []
        for row in rows:
            row.pictured = opts["part_pictures"]
            target = m.find(row.part)
            if target is not None:
                row.shot = finished_shot(target, Look(doc, own, "corner", None, False, opts["orthographic"]))
                row.size = row.shot.size
        side, count = None, 1
        if r["inset"]:
            side = finished_shot(r["inset"], Look(doc, own, "corner", None, False, opts["orthographic"]))
            count = sum(1 for pid in used[r["inset"]] if pid in r["fresh"])
        elif plan is not None and plan.sub:
            side = geometry.Shot(own, view if view.framed is None else own.view(*geometry.PRESETS["corner"], opts["orthographic"], "corner"), seen(plan.sub["only"]), [], plan.sub["offsets"], ends(plan.sub["arrows"]))
        spots = lambda rows_: [dict(x, scene=_in_scene(here.turn @ np.array(x["spot"], dtype=float) + here.move) if x.get("spot") else None) for x in rows_ or []]
        name = None if sub is None else views.title_of(m.submodel(sub)) or m.name_of(sub)
        made.append(Step(r["number"], shot, rows, side, count, name, s["break"], s["per_page"], s.get("zoom"), spots(s.get("details")), spots(s.get("notes")), None if sub is None else m.name_of(sub), r["index"], s.get("layout") or {}, drawn))
    bom = [_row(x, library, lib_key) for x in model_info.rows_for(m, key, 0, None)]
    for row in bom:
        row.pictured = opts["part_pictures"]
    total = sum(r.count for r in bom)
    every = list(m.ids(key))
    first = look.view(own, m.step_count(key))
    ends = [first] + [own.view(*geometry.PRESETS[n], opts["orthographic"], n) for n in FINALS.get(first.name if not opts["angle"] and not opts["flat"] else "", ("corner", "back-corner"))]
    finals = [geometry.Shot(own, v, every, []) for v in ends]
    steps_word = "%d step%s" % (number, "" if number == 1 else "s")
    parts_word = "%d part%s" % (total, "" if total == 1 else "s")
    return Manual("", "Building instructions · %s · %s" % (steps_word, parts_word), made, bom, total, CREDIT, finals[0], finals)


def laid(doc, style: dict, opts: dict, title: str) -> dict:
    found = book(doc, opts)
    used = {k: v for k, v in style.items() if k not in ("name", "description")}
    key = (id(found), title, opts["final_views"], json.dumps(used, sort_keys=True, default=list))

    def make() -> dict:
        titled = copy.copy(found)
        titled.title = title
        if not opts["final_views"]:
            titled.finals = []
        out = paginate(titled, style | {"final_views": opts["final_views"]})
        out["steps"] = len(found.steps)
        out["held"] = found
        return out

    return _kept(_laid, key, make, 12)


def _rgb(value: str) -> tuple:
    text = str(value or "#999999").lstrip("#")
    return tuple(int(text[i:i + 2], 16) / 255 for i in (0, 2, 4)) if len(text) == 6 else (0.6, 0.6, 0.6)


def _apart(a: tuple, b: tuple) -> float:
    r = (a[0] + b[0]) / 2
    return (((2 + r) * (a[0] - b[0]) ** 2 + 4 * (a[1] - b[1]) ** 2 + (3 - r) * (a[2] - b[2]) ** 2) / 9) ** 0.5


class Artist:
    def __init__(self, doc, style: dict, opts: dict, unit: float) -> None:
        self.style, self.opts, self.unit = style, opts, unit
        self.stamp = stamp(doc)
        placed = arrange.of(style)
        self.lay, self.edges, self.worn = placed["outline"], placed["picture"]["edges"], placed["picture"]["materials"]
        self.library = library_key()
        self.labels = model_info.Labels()
        self.halos: dict = {}
        self.inks: dict = {}
        self.ink = style.get("highlight", "#e3000b")

    def _colour(self, code: int) -> tuple:
        if code not in self.inks:
            self.inks[code] = _rgb(self.labels.colour(code)["colourValue"])
        return self.inks[code]

    def halo(self, shot) -> str | None:
        if self.lay["halo"] == "off":
            return None
        ink = _rgb(self.ink)
        light = 0.299 * ink[0] + 0.587 * ink[1] + 0.114 * ink[2] < 0.55
        if self.lay["halo"] == "auto":
            codes = frozenset(c for pid in shot.shown for c in shot.body.colours.get(pid, ()))
            if codes not in self.halos:
                self.halos[codes] = any(_apart(ink, self._colour(c)) < NEAR_COLOUR for c in codes)
            if not self.halos[codes]:
                return None
        return "#ffffff" if light else "#000000"

    def size(self, rect) -> tuple[int, int]:
        w, h = max(1.0, rect[2] * self.unit), max(1.0, rect[3] * self.unit)
        k = min(1.0, drawing.SIDE_MAX / max(w, h))
        return max(drawing.SIDE_MIN, round(w * k)), max(drawing.SIDE_MIN, round(h * k))

    def job(self, item: dict) -> tuple[str, dict] | None:
        if item["kind"] != "image":
            return None
        if item.get("part"):
            name, code = item["part"]
            side = drawing.PART_SIDE
            return drawing.key_of("part", self.library, name.lower(), code, side), {"part": name, "colour": code, "width": side, "height": side, "trim": True}
        shot = item.get("shot")
        if shot is None:
            return None
        x0, y0, x1, y1 = item["plane"] or shot.bounds
        width, height = self.size(item["rect"])
        main, close = bool(item.get("main")), item["el"] == "detail"
        lined = self.opts["outline"] and bool(shot.fresh) and (main or close)
        faded = bool(self.style.get("fade")) and bool(shot.fresh) and (main or close)
        halo = self.halo(shot) if lined or shot.arrows or shot.marks else None
        look = {
            "orthographic": shot.view.orthographic, "flat": self.style.get("look") == "flat", "paper": self.style["palette"]["paper"],
            "outline": self.ink if lined else None, "ink": self.ink, "halo": halo, "line": self.lay["width"], "unit": round(width / item["rect"][2], 4),
            "dim": faded, "arrows_on": not close, "marks": shot.marks if main or close else [], "edges": self.edges if shot.edges is None else shot.edges,
            "materials": self.worn if shot.worn is None else shot.worn,
            "rect": [round(v, 3) + 0.0 for v in (x0, y0, x1, y1)],
        }
        if not hasattr(shot, "digest"):
            shot.digest = drawing.key_of(shot.view.key(), shot.shown, shot.fresh, shot.offsets, shot.arrows, shot.guides, shot.within, shot.body.key)
        white = self.style.get("background") == "white" and self.style["palette"]["paper"].lower() != "#ffffff"
        pid = drawing.key_of("scene", self.stamp, shot.digest, look, white, width, height)
        return pid, {"shot": shot, "look": look, "width": width, "height": height, "white": white}


def spec_of(job: dict, submodel: str) -> dict:
    if "shot" not in job:
        return dict(job)
    shot, look = job["shot"], job["look"]
    fresh = set(shot.fresh)
    far = shot.body.radius + max((sum(c * c for c in v) ** 0.5 for v in shot.offsets.values()), default=0.0)
    eye = shot.view.target + shot.view.back * shot.view.reach
    middle = float(np.dot(eye - shot.body.centre, shot.view.back))
    frame = shot.view.answer() | {"rect": look["rect"], "near": round(max(0.5, middle - far * 1.1), 3), "far": round(max(middle + far * 1.1, 10.0), 3)}
    manual = {k: look[k] for k in ("orthographic", "flat", "paper", "outline", "ink", "halo", "line", "unit", "marks", "edges", "materials")} | {
        "frame": frame, "shown": shot.shown, "fresh": shot.fresh, "within": shot.within, "dim": [p for p in shot.shown if p not in fresh] if look["dim"] else None,
        "offsets": shot.offsets, "arrows": shot.arrows if look["arrows_on"] else [], "guides": shot.guides if look["arrows_on"] else [],
    }
    return {"width": job["width"], "height": job["height"], "scale": 1, "background": "white" if job["white"] else "transparent", "ground": False, "view": "corner", "fade": False,
            "alone": True, "see": [], "pose": None, "submodel": submodel, "step": "all", "manual": manual}



class Press:
    def __init__(self, doc, where, laid: list) -> None:
        self.doc, self.where = doc, where
        self.stamp = stamp(doc)
        self.held: dict = {}
        self.total = 0
        self.stopped = _stops["count"]
        seen = set()
        for style, opts, pages in laid:
            artist = Artist(doc, style, opts, UNIT)
            for page in pages["pages"]:
                for item in page["items"]:
                    got = artist.job(item)
                    if got:
                        seen.add(got[0])
        self.total = len(seen)

    def full(self, style: dict, opts: dict, laid_: dict, out) -> tuple[dict, list]:
        artist = Artist(self.doc, style, opts, UNIT)
        pages, slots = [], []
        for page in laid_["pages"]:
            items = [dict(i) for i in page["items"] if not i.get("pick_only")]
            for n, item in enumerate(items):
                got = artist.job(item)
                if got is None:
                    continue
                path = self._path(item, got, page["number"])
                if path is None:
                    if n + 1 < len(items) and items[n + 1].get("fd_only"):
                        items[n + 1] = {k: v for k, v in items[n + 1].items() if k != "fd_only"}
                    continue
                item["src"] = Path(os.path.relpath(path, out)).as_posix()
                if item.get("slot") and not item["html_only"]:
                    slots.append(path)
            pages.append(page | {"items": items})
        return laid_ | {"pages": pages}, slots

    def _path(self, item: dict, got: tuple, number: int):
        pid, job = got
        if pid in self.held:
            return self.held[pid]
        part = "part" in job
        target = self.where / "parts" / ("%s-%d.png" % (Path(job["part"].replace("\\", "/")).stem, job["colour"])) if part else self.where / "pictures" / ("page-%03d-%s-%s.png" % (number, item["el"], pid[:6]))
        try:
            with _unlocked(self.doc):
                drawn = drawing.draw(pid, spec_of(job, self.doc.model.name_of(self.doc.editing)), self.doc.revision)
        except PictureProblem as err:
            if part and broker.window_open():
                self.held[pid] = None
                return None
            raise CommandError(str(err)) from None
        if self.stopped != _stops["count"]:
            raise CommandError("The manual was stopped before it was finished; the pictures drawn so far are in %s." % self.where)
        if stamp(self.doc) != self.stamp:
            raise CommandError("The model changed while its manual was being made; make it again.")
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(drawn, target)
        self.held[pid] = target
        events.to_windows({"type": "manual", "making": True, "done": len(self.held), "of": self.total, "finished": len(self.held) >= self.total})
        return target


_stops = {"count": 0}


def stop_making() -> None:
    _stops["count"] += 1
