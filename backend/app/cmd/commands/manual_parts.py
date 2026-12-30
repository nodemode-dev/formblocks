from __future__ import annotations

import numpy as np

from app.cmd import args
from app.cmd.commands.manual_details import STEP, _at, _open
from app.cmd.commands.manual_layout import _ids, _store
from app.cmd.commands.manual_preview import LOOK, _laid, _span
from app.cmd.registry import CommandError, Param, command
from app.doc import manual_layout as ml
from app.doc import manual_parts as mp
from app.manual import custom
from app.mesh import scene

ALIGNED = 0.966
SHORT = 0.25
SCREEN = "[across, up] in LDU as the page shows it: to the right and up are positive"
POINT = "[x, y, z] in the LDraw axes of the step's submodel"


def _shown(doc, key: str, step: int, sub: bool = False):
    name = None if key == doc.editing else doc.model.name_of(key)
    found = next((s for s in _laid(doc, {})[2]["held"].steps if (s.index or s.number) == step and s.submodel == name), None)
    shot = None if found is None else found.sub if sub else found.shot
    if shot is None:
        raise CommandError("screen: manual step %d has no %s." % (step, "sub-assembly box" if sub else "picture"))
    return shot


def _pair(value, field: str) -> np.ndarray:
    if len(value) != 2 or any(abs(v) > mp.REACH_MAX for v in value):
        raise CommandError("%s is %s." % (field, SCREEN))
    return np.array(value, dtype=float)


def _local(shot, by: np.ndarray) -> np.ndarray:
    """A step across the page as a move in the axes of the step's submodel."""
    return scene.from_scene(np.array([shot.view.right * by[0] + shot.view.up * by[1]]))[0] @ shot.body.turn


def _along(shot, by: np.ndarray) -> np.ndarray:
    """The same, along the axis of the model that runs the way the drag went, when one does."""
    best, most = None, ALIGNED
    size = float(np.linalg.norm(by))
    for axis in np.concatenate((np.eye(3), -np.eye(3))):
        way = scene.to_scene(np.array([shot.body.turn @ axis]))[0]
        flat = np.array((float(way @ shot.view.right), float(way @ shot.view.up)))
        long = float(np.linalg.norm(flat))
        if long < SHORT or not size:
            continue
        close = float(flat @ by) / long / size
        if close > most:
            best, most = axis * (float(by @ flat) / long / long), close
    return _local(shot, by) if best is None else best


def _vector(value, field: str, most: float = mp.REACH_MAX) -> list:
    got = mp.spot(value, most)
    if got is None:
        raise CommandError("%s is %s, each within %d." % (field, POINT, most))
    return got


@command(
    "manual.part_move", "Move Parts on a Manual Page",
    "Move placements on the picture of one manual step for that step alone, as in an exploded view: any placement the picture shows, not only the new ones, and in the box of a sub-assembly with where. by is how far from their place in the model; screen adds to where the page draws them now, and runs along an axis of the model when it goes nearly that way unless loose. They get an insertion arrow and a dashed guide line unless arrow is false, in place of the automatic one. off puts them back. The model itself does not change. Switches the layout to manual.",
    params=(
        STEP, args.ids_param("The placements to move; the selection when left out."),
        Param("by", "array", "How far from their place in the model, " + POINT + ", in LDU.", False, 3, items="number", min_items=3),
        Param("screen", "array", "How far from where the page draws them, " + SCREEN + ".", False, 2, items="number", min_items=2),
        Param("loose", "boolean", "Take screen exactly, not along an axis of the model.", False),
        Param("arrow", "boolean", "Draw an arrow and a guide line to where they go in; true when left out.", False),
        Param("where", "string", "picture for the step's picture (the default) or sub for its sub-assembly box.", False, 8),
        Param("off", "boolean", "Put them back.", False),
        args.submodel_param(),
    ),
)
def part_move(doc, step: int, ids=None, by=None, screen=None, loose=None, arrow=None, where=None, off=None, submodel=None) -> dict:
    where = where or "picture"
    if where not in mp.WHERE:
        raise CommandError("where is picture or sub.")
    if (by is not None) + (screen is not None) + bool(off) > 1 or not (by is not None or screen is not None or off or arrow is not None):
        raise CommandError("Give by, screen, arrow or off.")
    key, layout, s = _open(doc, step, submodel)
    chosen = _ids(doc, key, ids)
    now = {p: x for x in s["moved"] if x["where"] == where for p in x["parts"]}
    placed: dict = {}
    if by is not None:
        placed = {p: np.array(_vector(by, "by")) for p in chosen}
    elif screen is not None:
        shot = _shown(doc, key, step, where == "sub")
        shift = (_local if loose else _along)(shot, _pair(screen, "screen"))
        for p in chosen:
            at = scene.from_scene(np.array([shot.offsets.get(p, (0.0, 0.0, 0.0))], dtype=float))[0] @ shot.body.turn
            placed[p] = np.round(at + shift)
    elif not off:
        placed = {p: np.array(now[p]["by"]) for p in chosen if p in now}
        if not placed:
            raise CommandError("arrow: none of these placements is moved on this step.")
    s["moved"] = mp.without(s["moved"], set(chosen) if off or placed else set(), where)
    groups: dict = {}
    for p, way in placed.items():
        line = arrow is not False if arrow is not None else now[p]["arrow"] if p in now else True
        groups.setdefault((tuple(float(c) + 0.0 for c in way), line), []).append(p)
    s["moved"] += [{"parts": pids, "by": list(way), "arrow": line, "where": where} for (way, line), pids in groups.items()]
    mp.clean(s, set(doc.model.ids(key)))
    return _store(doc, key, layout, "Move %s on manual step %d" % (args.count(len(chosen)), step))


@command(
    "manual.part_places", "Where Parts Are on a Manual Page",
    "Answer the room placements take on a manual page, in points from its top left corner, where the step's picture or its sub-assembly box draws them, with the points to an LDU there. A placement that the page does not draw is left out. Reads only.",
    params=(Param("page", "integer", "The page, from 1.", True), Param("ids", "array", "Placement ids such as p12.", True, 2000, items="string"), *LOOK),
    kind="read",
)
def part_places(doc, page: int, ids: list, **given) -> dict:
    _st, _opts, laid, _title = _laid(doc, given)
    first, _last = _span(laid, page, None)
    out = []
    for item in laid["pages"][first - 1]["items"]:
        shot = item.get("shot")
        if item["kind"] != "image" or shot is None or not (item.get("main") or item.get("el") == "sub"):
            continue
        left, top, w, _h = item["rect"]
        x0, _y0, x1, y1 = item["plane"]
        k = w / (x1 - x0)
        for pid in ids:
            box = shot.around([pid])
            if box:
                out.append({"id": pid, "step": item.get("step"), "submodel": item.get("submodel"), "where": "sub" if item.get("el") == "sub" else "picture", "scale": round(k, 5),
                            "around": [round(v, 2) for v in (left + (box[0] - x0) * k, top + (y1 - box[3]) * k, (box[2] - box[0]) * k, (box[3] - box[1]) * k)]})
    return {"page": first, "places": out}


@command(
    "manual.part_mark", "Outline Parts on a Manual Page",
    "Outline chosen placements on the picture of one manual step, whether they are new there or not, in a colour of their own or the style's. off takes the outline away. Switches the layout to manual.",
    params=(
        STEP, args.ids_param("The placements to outline; the selection when left out."),
        Param("colour", "string", "A colour like #1f6feb; the colour of the style's own outline when left out.", False, 7),
        Param("off", "boolean", "Take the outline away.", False),
        args.submodel_param(),
    ),
)
def part_mark(doc, step: int, ids=None, colour=None, off=None, submodel=None) -> dict:
    if colour is not None and not mp.HEX.match(colour):
        raise CommandError("colour is like #1f6feb.")
    key, layout, s = _open(doc, step, submodel)
    chosen = _ids(doc, key, ids)
    s["marked"] = mp.without(s["marked"], set(chosen))
    if not off:
        same = next((x for x in s["marked"] if x["colour"] == (colour.lower() if colour else None)), None)
        if same:
            same["parts"] += chosen
        else:
            s["marked"].append({"parts": chosen, "colour": colour.lower() if colour else None})
    return _store(doc, key, layout, "Outline %s on manual step %d" % (args.count(len(chosen)), step))


@command(
    "manual.part_hide", "Leave Parts Out of a Manual Page",
    "Leave placements out of the picture of one manual step, so that what is behind them shows; the model, the other steps and the parts boxes do not change. With only, everything but them is left out, which shows them alone. off draws them again, or everything when ids is left out. Switches the layout to manual.",
    params=(
        STEP, args.ids_param("The placements to leave out; the selection when left out."),
        Param("only", "boolean", "Leave out everything else instead.", False),
        Param("off", "boolean", "Draw them again; everything when ids is left out.", False),
        args.submodel_param(),
    ),
)
def part_hide(doc, step: int, ids=None, only=None, off=None, submodel=None) -> dict:
    key, layout, s = _open(doc, step, submodel)
    if off and ids is None:
        s["hidden"] = []
        return _store(doc, key, layout, "Draw every part of manual step %d" % step)
    chosen = _ids(doc, key, ids)
    if off:
        s["hidden"] = [p for p in s["hidden"] if p not in chosen]
    else:
        shown = [p for x in layout["steps"][:step] for p in x["parts"]]
        gone = [p for p in shown if p not in chosen] if only else list(dict.fromkeys([*s["hidden"], *chosen]))
        if not set(shown) - set(gone):
            raise CommandError("ids: nothing would be left on this page.")
        s["hidden"] = gone
    word = "Draw %s again on manual step %d" if off else "Show only %s on manual step %d" if only else "Leave %s out of manual step %d"
    return _store(doc, key, layout, word % (args.count(len(chosen)), step))


@command(
    "manual.arrow_add", "Add Manual Arrow",
    "Draw an arrow of your own on the picture of a manual step, from a tail to a tip on the model. It lies in the model, so it turns with the step's view. Give tail, or screen for where the tail is from the tip. Switches the layout to manual.",
    params=(
        STEP, Param("tip", "array", "What it points at, " + POINT + ", in LDU; manual.pick answers one for a point of a page.", True, 3, items="number", min_items=3),
        Param("tail", "array", "Where it starts, " + POINT + ", in LDU.", False, 3, items="number", min_items=3),
        Param("screen", "array", "Where it starts from the tip, " + SCREEN + ".", False, 2, items="number", min_items=2),
        args.submodel_param(),
    ),
)
def arrow_add(doc, step: int, tip, tail=None, screen=None, submodel=None) -> dict:
    if (tail is None) == (screen is None):
        raise CommandError("Give tail or screen, one of them.")
    key, layout, s = _open(doc, step, submodel)
    if len(s["arrows"]) >= mp.ARROWS_MAX:
        raise CommandError("A step holds at most %d arrows of its own." % mp.ARROWS_MAX)
    at = _vector(tip, "tip", mp.SPOT_MAX)
    start = _vector(tail, "tail", mp.SPOT_MAX) if tail is not None else mp.spot([a + b for a, b in zip(at, _local(_shown(doc, key, step), _pair(screen, "screen")))])
    if start == at:
        raise CommandError("tail: an arrow needs some length.")
    s["arrows"].append({"from": start, "to": at})
    return _store(doc, key, layout, "Add an arrow to manual step %d" % step)


@command(
    "manual.arrow_set", "Change Manual Arrow",
    "Move an arrow of your own on a manual step, or one of its ends. tip and tail are places on the model; tip_by and tail_by move an end from where the page shows it. Switches the layout to manual.",
    params=(
        STEP, Param("arrow", "integer", "Which of the step's own arrows, from 1.", True),
        Param("tip", "array", "What it points at, " + POINT + ", in LDU.", False, 3, items="number", min_items=3),
        Param("tail", "array", "Where it starts, " + POINT + ", in LDU.", False, 3, items="number", min_items=3),
        Param("tip_by", "array", "How far the tip moves, " + SCREEN + ".", False, 2, items="number", min_items=2),
        Param("tail_by", "array", "How far the tail moves, " + SCREEN + ".", False, 2, items="number", min_items=2),
        args.submodel_param(),
    ),
)
def arrow_set(doc, step: int, arrow: int, tip=None, tail=None, tip_by=None, tail_by=None, submodel=None) -> dict:
    if all(v is None for v in (tip, tail, tip_by, tail_by)):
        raise CommandError("Give tip, tail, tip_by or tail_by to change.")
    key, layout, s = _open(doc, step, submodel)
    held = s["arrows"][_at(s["arrows"], arrow, "arrow")]
    made = dict(held)
    for end, place, by, word in (("to", tip, tip_by, "tip"), ("from", tail, tail_by, "tail")):
        if place is not None:
            made[end] = _vector(place, word, mp.SPOT_MAX)
        elif by is not None:
            made[end] = mp.spot([a + b for a, b in zip(held[end], _local(_shown(doc, key, step), _pair(by, word + "_by")))])
    if made["from"] == made["to"]:
        raise CommandError("tail: an arrow needs some length.")
    held.update(made)
    return _store(doc, key, layout, "Move an arrow of manual step %d" % step)


@command(
    "manual.arrow_remove", "Remove Manual Arrow", "Take an arrow of your own away from a manual step, or all of them when arrow is left out.",
    params=(STEP, Param("arrow", "integer", "Which of the step's own arrows, from 1; all when left out.", False), args.submodel_param()),
)
def arrow_remove(doc, step: int, arrow=None, submodel=None) -> dict:
    key, layout, s = _open(doc, step, submodel)
    if arrow is None:
        _at(s["arrows"], 1, "arrow")
        s["arrows"] = []
    else:
        s["arrows"].pop(_at(s["arrows"], arrow, "arrow"))
    return _store(doc, key, layout, "Remove an arrow from manual step %d" % step)


@command(
    "manual.arrows_own", "Automatic Arrows of a Manual Step",
    "Take over the arrows a manual step was given by itself, so that each can be moved or removed: on makes them arrows of your own and draws no automatic ones on that step, and with keep false they are only left out. on false gives the automatic arrows back and keeps your own. Switches the layout to manual.",
    params=(
        STEP, Param("on", "boolean", "Your own arrows only; true when left out.", False),
        Param("keep", "boolean", "Start with the automatic ones as your own; true when left out.", False),
        args.submodel_param(),
    ),
)
def arrows_own(doc, step: int, on=None, keep=None, submodel=None) -> dict:
    key, layout, s = _open(doc, step, submodel)
    if on is False:
        s["auto_arrows"] = True
        return _store(doc, key, layout, "Automatic arrows on manual step %d" % step)
    if not s["auto_arrows"]:
        raise CommandError("on: manual step %d has only arrows of its own already." % step)
    if keep is not False:
        shot = _shown(doc, key, step)
        found = shot.arrows[: len(shot.arrows) - len(s["arrows"])]
        s["arrows"] = ([{"from": shot.body.from_scene(a["from"]), "to": shot.body.from_scene(a["to"])} for a in found] + s["arrows"])[: mp.ARROWS_MAX]
    s["auto_arrows"] = False
    return _store(doc, key, layout, "Own arrows on manual step %d" % step)


@command(
    "manual.page_steps", "Steps on a Manual Page",
    "Put a number of steps together on one manual page, from the step given on; the pages after it go on as they were. Switches the layout to manual.",
    params=(STEP, Param("count", "integer", "How many steps, 1 to 6.", True), args.submodel_param()),
)
def page_steps(doc, step: int, count: int, submodel=None) -> dict:
    if not 1 <= count <= ml.PER_PAGE_MAX:
        raise CommandError("count is from 1 to %d." % ml.PER_PAGE_MAX)
    key, layout, s = _open(doc, step, submodel)
    steps = layout["steps"]
    running = int(custom.kept(ml.look(doc.model, doc.editing))["per_page"])
    for x in steps[: step + count]:
        running = x["per_page"] or running
    if step - 1 + count < len(steps):
        steps[step - 1 + count].update({"break": True, "per_page": running})
    s.update({"break": True, "per_page": count})
    for x in steps[step:step - 1 + count]:
        x.update({"break": False, "per_page": None})
    return _store(doc, key, layout, "%d steps on the page of manual step %d" % (count, step) if count > 1 else "Manual step %d on a page of its own" % step)
