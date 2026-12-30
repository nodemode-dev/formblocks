from __future__ import annotations

import numpy as np

from app.cmd import args
from app.cmd.registry import CommandError, Param, command
from app.doc import manual_layout as ml
from app.doc import manual_parts, views
from app.mesh import scene
from app.services.model_info import Labels

AXIS_WORDS = "x, -x, up, down, z or -z (LDraw axes, up is -Y), or vector as [x, y, z]"


def _key(doc, submodel) -> str:
    return args.submodel(doc, submodel)


def _working(doc, key: str) -> dict:
    layout = ml.reconcile(doc.model, key, ml.stored(doc.model, key))
    layout["mode"] = "manual"
    return layout


def _manual_step(layout: dict, value: int, field: str = "step", new: bool = False) -> int:
    top = len(layout["steps"]) + (1 if new else 0)
    if not 1 <= value <= top:
        raise CommandError("%s is a manual step from 1 to %d." % (field, top))
    return value - 1


def _ids(doc, key: str, given) -> list[str]:
    chosen = args.ids(doc, given)
    inside = set(doc.model.ids(key))
    stray = [pid for pid in chosen if pid not in inside]
    if stray:
        raise CommandError("ids: %s %s not in %s." % (", ".join(stray), "is" if len(stray) == 1 else "are", doc.model.name_of(key)))
    return chosen


def _drop_empty(layout: dict) -> None:
    layout["steps"] = [s for s in layout["steps"] if s["parts"]] or [ml.new_step()]


def _told(doc, key: str, x: dict, number: int) -> dict:
    out = {"number": number} | x
    if x["spot"]:
        chain = list(doc.view["editing"])
        turn, move = np.eye(3), np.zeros(3)
        path = chain if chain[-1] == key else chain + [key]
        for outer, inner in zip(path, path[1:]):
            found = ml.uses(doc.model, outer).get(inner)
            if not found:
                break
            p = doc.model.placement(found[0])
            move = turn @ np.array(p["position"], dtype=float) + move
            turn = turn @ np.array(p["rotation"], dtype=float).reshape(3, 3)
        at = scene.to_scene(np.array([turn @ np.array(x["spot"], dtype=float) + move]))[0]
        out["scene"] = [round(float(c), 3) + 0.0 for c in at]
    return out


def describe(doc, key: str) -> dict:
    m = doc.model
    found = ml.stored(m, key)
    layout = ml.reconcile(m, key, found)
    labels = Labels()
    used = ml.uses(m, key)

    def part(pid: str, marks: dict) -> dict:
        p = m.placement(pid)
        inner = m.find(p["part"])
        mark = marks.get(pid)
        known = labels.part(p["part"]) if inner is None else {"description": views.title_of(m.submodel(inner)), "number": m.name_of(inner)}
        return {"id": pid, "part": p["part"], "number": known["number"], "description": known["description"] or known["number"], "colour": p["colour"],
                "colourValue": labels.colour(p["colour"])["colourValue"], "submodel": inner is not None, "callout": inner in layout["callouts"],
                "exploded": None if mark is None else {"axis": ml.axis_name(mark["axis"]) or mark["axis"], "distance": mark.get("distance")}}

    steps = []
    for n, s in enumerate(layout["steps"], 1):
        marks = {pid: g for g in s["explode"] for pid in g["parts"]}
        steps.append({"number": n, "parts": [part(pid, marks) for pid in s["parts"]], "break": s["break"], "per_page": s["per_page"], "parts_list": s["parts_list"],
                      "view": s["view"], "angle": s["angle"], "flat": s["flat"], "zoom": s["zoom"], "layout": s["layout"], **{f: s[f] for f in (*manual_parts.FIELDS, "auto_arrows")},
                      "details": [_told(doc, key, x, i) for i, x in enumerate(s["details"], 1)], "notes": [_told(doc, key, x, i) for i, x in enumerate(s["notes"], 1)]})
    callouts = []
    for sub, ids in used.items():
        at = ml.step_of(layout, ids[0])
        callouts.append({"submodel": m.name_of(sub), "title": views.title_of(m.submodel(sub)), "on": sub in layout["callouts"], "at": None if at is None else at + 1,
                         "uses": ids, "steps": m.step_count(sub)})
    return {"submodel": m.name_of(key), "mode": layout["mode"], "stored": found is not None, "auto_steps": m.step_count(key), "steps": steps, "callouts": callouts, "axes": list(ml.AXES)}


def _store(doc, key: str, layout: dict, label: str) -> dict:
    ml.put(doc.model, key, layout)
    doc.label = label
    return describe(doc, key)


@command("manual.layout", "Manual Layout", "Read the building manual's layout for a submodel: automatic (the manual follows the model's own steps) or manual, and in manual mode its steps with their parts, the parts drawn exploded (axis and distance), each step's page choices (break, per_page, parts_list), its own view, angle and zoom, what it places and sizes for itself (layout), its detail callouts and notes, and the submodels used here with whether each gets its own pages and the step it goes in at. Reads only.",
         params=(args.submodel_param(),), kind="read")
def layout(doc, submodel=None) -> dict:
    return describe(doc, _key(doc, submodel))


@command(
    "manual.layout_mode",
    "Manual Layout Mode",
    "Choose how the building manual of a submodel is laid out: auto follows the model's own steps with insertion arrows and sub-assemblies found from the joins, as before; manual uses the layout kept in the model, which starts as a copy of the model's steps the first time. The layout is kept when switching back to auto. Changes only the manual layout, never the model's steps.",
    params=(Param("mode", "string", "auto or manual.", True, 6), args.submodel_param()),
)
def layout_mode(doc, mode: str, submodel=None) -> dict:
    key = _key(doc, submodel)
    if mode not in ml.MODES:
        raise CommandError("mode is auto or manual.")
    layout = ml.reconcile(doc.model, key, ml.stored(doc.model, key))
    if layout["mode"] == mode and ml.stored(doc.model, key) is not None:
        raise CommandError("mode: the manual of %s is already %s." % (doc.model.name_of(key), mode))
    layout["mode"] = mode
    return _store(doc, key, layout, "Manual layout %s" % mode)


@command(
    "manual.layout_reset",
    "Reset Manual Layout",
    "Start a submodel's manual layout again from the model's own steps: every part back in its step, the exploded parts and page choices cleared. The submodels with their own pages are kept. The layout is then manual.",
    params=(args.submodel_param(),),
)
def layout_reset(doc, submodel=None) -> dict:
    key = _key(doc, submodel)
    old = ml.stored(doc.model, key) or {}
    fresh = ml.reconcile(doc.model, key, {"mode": "manual", "steps": [], "callouts": old.get("callouts") or [], "look": old.get("look")})
    return _store(doc, key, fresh, "Reset the manual layout")


@command(
    "manual.layout_move",
    "Move Parts in the Manual",
    "Move placements to another step of the manual layout without changing the model's own steps: to a manual step, or with new to a new step put at that number. A manual step left empty is removed. Switches the layout to manual, starting from the model's steps.",
    params=(
        args.ids_param(),
        Param("to", "integer", "The manual step, from 1; with new, the number the new step gets, up to one past the last.", True),
        Param("new", "boolean", "Put the placements in a new step at to.", False),
        args.submodel_param(),
    ),
)
def layout_move(doc, to: int, ids=None, new=None, submodel=None) -> dict:
    key = _key(doc, submodel)
    chosen = _ids(doc, key, ids)
    layout = _working(doc, key)
    index = _manual_step(layout, to, "to", bool(new))
    moving = set(chosen)
    target = ml.new_step() if new else layout["steps"][index]
    for s in layout["steps"]:
        if s is target:
            continue
        s["parts"] = [p for p in s["parts"] if p not in moving]
        for g in s["explode"]:
            g["parts"] = [p for p in g["parts"] if p not in moving]
        s["explode"] = [g for g in s["explode"] if g["parts"]]
    target["parts"] = [p for p in target["parts"] if p not in moving] + chosen
    if new:
        layout["steps"].insert(index, target)
    _drop_empty(layout)
    number = next(n for n, s in enumerate(layout["steps"], 1) if s is target)
    return _store(doc, key, layout, "Move %s to manual step %d" % (args.count(len(chosen)), number))


@command(
    "manual.layout_reorder",
    "Move Manual Step",
    "Move a step of the manual layout to another number; the steps between close up. The model's own steps do not change. Switches the layout to manual.",
    params=(Param("step", "integer", "The manual step to move, from 1.", True), Param("to", "integer", "The number it gets, from 1.", True), args.submodel_param()),
)
def layout_reorder(doc, step: int, to: int, submodel=None) -> dict:
    key = _key(doc, submodel)
    layout = _working(doc, key)
    index = _manual_step(layout, step)
    target = _manual_step(layout, to, "to")
    if index == target:
        raise CommandError("to: manual step %d is already number %d." % (step, to))
    layout["steps"].insert(target, layout["steps"].pop(index))
    return _store(doc, key, layout, "Move manual step %d to %d" % (step, to))


@command(
    "manual.layout_explode",
    "Explode Parts in the Manual",
    "Draw placements, parts or uses of a submodel, pulled out of place in their manual step along an axis by a distance, with an arrow and a dashed guide line to where they go in. The placements marked in one call move together. With off, the marks are taken away. A manual step with marks shows only them; one without keeps the automatic insertion arrows when the style has them. Switches the layout to manual.",
    params=(
        args.ids_param(),
        Param("axis", "string", "The direction they are pulled out along: x, -x, up, down, z or -z, in LDraw axes (up is -Y); up when left out.", False, 20),
        Param("vector", "array", "The direction as [x, y, z] in LDraw axes, in place of axis.", False, 3, items="number", min_items=3),
        Param("distance", "number", "How far, in LDU (a stud is 20); about one and a half times their size along the axis when left out.", False),
        Param("off", "boolean", "Take the marks away instead.", False),
        args.submodel_param(),
    ),
)
def layout_explode(doc, ids=None, axis=None, vector=None, distance=None, off=None, submodel=None) -> dict:
    key = _key(doc, submodel)
    chosen = _ids(doc, key, ids)
    direction = ml.axis_of(vector if vector is not None else (axis or "up"))
    if direction is None:
        raise CommandError("axis is %s." % AXIS_WORDS)
    if distance is not None and not 0 < distance <= ml.DISTANCE_MAX:
        raise CommandError("distance is above 0 and at most %d LDU." % ml.DISTANCE_MAX)
    layout = _working(doc, key)
    moving = set(chosen)
    for s in layout["steps"]:
        for g in s["explode"]:
            g["parts"] = [p for p in g["parts"] if p not in moving]
        s["explode"] = [g for g in s["explode"] if g["parts"]]
    if off:
        return _store(doc, key, layout, "Draw %s in place in the manual" % args.count(len(chosen)))
    by_step: dict[int, list[str]] = {}
    for pid in chosen:
        by_step.setdefault(ml.step_of(layout, pid), []).append(pid)
    for n, pids in by_step.items():
        layout["steps"][n]["explode"].append({"parts": pids, "axis": list(direction), "distance": float(distance) if distance is not None else None})
    return _store(doc, key, layout, "Explode %s in the manual" % args.count(len(chosen)))


@command(
    "manual.layout_callout",
    "Submodel Pages in the Manual",
    "Give a submodel used in this one its own run of pages in the manual (a callout): its steps are built first on pages of their own, and the step at which it goes into this submodel shows it finished, ready to put in. at moves its first use to that manual step. With on false it is built in place again. Switches the layout to manual.",
    params=(
        Param("name", "string", "The submodel used here, by name.", True, args.NAME_MAX),
        Param("on", "boolean", "Give it its own pages; true when left out.", False),
        Param("at", "integer", "The manual step where it goes in; where its first use is when left out.", False),
        args.submodel_param(),
    ),
)
def layout_callout(doc, name: str, on=None, at=None, submodel=None) -> dict:
    key = _key(doc, submodel)
    inner = args.submodel(doc, name, "name")
    used = ml.uses(doc.model, key)
    if inner not in used:
        raise CommandError("name: %s is not used in %s." % (doc.model.name_of(inner), doc.model.name_of(key)))
    layout = _working(doc, key)
    wanted = on is not False
    layout["callouts"] = [k for k in layout["callouts"] if k != inner] + ([inner] if wanted else [])
    if at is not None:
        index = _manual_step(layout, at, "at")
        first = used[inner][0]
        for s in layout["steps"]:
            s["parts"] = [p for p in s["parts"] if p != first]
            for g in s["explode"]:
                g["parts"] = [p for p in g["parts"] if p != first]
            s["explode"] = [g for g in s["explode"] if g["parts"]]
        target = layout["steps"][index]
        target["parts"].append(first)
        _drop_empty(layout)
    label = "Give %s its own manual pages" % doc.model.name_of(inner) if wanted else "Build %s in place in the manual" % doc.model.name_of(inner)
    return _store(doc, key, layout, label)


@command(
    "manual.layout_page",
    "Manual Page Choices",
    "Set the page choices of a manual step: break starts a new page at it, per_page sets how many steps go on a page from it on (0 gives back the style's own), and parts_list shows or hides its parts box. Only the choices given change. Switches the layout to manual.",
    params=(
        Param("step", "integer", "The manual step, from 1.", True),
        Param("break", "boolean", "Start a new page at this step.", False),
        Param("per_page", "integer", "Steps a page from this step on, 1 to 6; 0 for the style's own.", False),
        Param("parts_list", "boolean", "Show this step's parts box.", False),
        args.submodel_param(),
    ),
)
def layout_page(doc, step: int, per_page=None, parts_list=None, submodel=None, **given) -> dict:
    key = _key(doc, submodel)
    brk = given.get("break")
    if brk is None and per_page is None and parts_list is None:
        raise CommandError("Give break, per_page or parts_list to change.")
    if per_page is not None and not 0 <= per_page <= ml.PER_PAGE_MAX:
        raise CommandError("per_page is from 1 to %d, or 0 for the style's own." % ml.PER_PAGE_MAX)
    layout = _working(doc, key)
    s = layout["steps"][_manual_step(layout, step)]
    if brk is not None:
        s["break"] = brk
    if per_page is not None:
        s["per_page"] = per_page or None
    if parts_list is not None:
        s["parts_list"] = parts_list
    return _store(doc, key, layout, "Page choices of manual step %d" % step)
