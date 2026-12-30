from __future__ import annotations

import weakref

import numpy as np

from app.cmd import anim_tools as tools
from app.cmd import args
from app.cmd.commands.anim import ANIMATION, _save
from app.cmd.registry import CommandError, Param, command
from app.doc import animations as anims
from app.doc import movement, transform
from app.doc.animations import STILL, AnimationProblem

OPTIONAL = Param("animation", "string", "The animation's name or id; a new one with the model standing still when left out.", False, tools.REF)
EASE = Param("ease", "string", "How they go there from the key before: %s. hold stays and jumps at the key, as in stop motion; linear when left out." % ", ".join(movement.EASES_HERE), False, 10)
_records: weakref.WeakKeyDictionary = weakref.WeakKeyDictionary()


def _found(doc, ref: str) -> dict:
    held = anims.animations_of(doc.model)
    at = anims.find(held, ref)
    if at < 0:
        raise CommandError("animation: the model has no animation called %s; anim.list names them." % anims.shown(ref))
    return held[at]


def _begin(doc, ref) -> dict:
    if ref is not None:
        return _found(doc, ref)
    made = tools.said(_save, doc, None, None, {"clips": [{"type": STILL, "length": 3.0}]}, None, False)
    return _found(doc, made["id"])


def _keep(doc, anim: dict, moves: list[dict], label: str) -> dict:
    out = tools.said(_save, doc, None, None, {k: v for k, v in anim.items() if k not in ("types", "submodel")} | {"moves": moves}, None, False)
    doc.label = label
    return out


def _track(moves: list[dict], ref: str) -> int:
    at = next((n for n, m in enumerate(moves) if m["id"] == ref), -1)
    if at < 0:
        raise CommandError("move: the animation has no movement %s; it has %s." % (anims.shown(ref), ", ".join(m["id"] for m in moves) or "none yet"))
    return at


@command(
    "anim.move_key",
    "Set Movement Key",
    "Say where parts are at a time of an animation: a key of a movement. shift is how far they are from where they stand in the model, and angle how far they are turned about an axis through a point, both from their place in the model and not from the key before. Between two keys the parts go from one to the other, and before the first they set out from their own place. Angles go on past a full turn, so 720 is a wheel that turns twice; two gears in mesh have angles in the ratio of their teeth, with opposite signs. A part that is in several movements is carried by the first and moves on it by the next, as a hand does on an arm. One undo step.",
    params=(
        OPTIONAL,
        Param("at", "number", "The time in seconds from the animation's start.", True),
        Param("move", "string", "The id of a movement to add the key to; the movement of exactly these parts, or a new one, when left out.", False, 40),
        args.ids_param("The placements that move together; the selection when move and ids are left out."),
        args.vector_param("shift", "How far they are from their place in the model, in LDraw axes and LDU; the key before's when left out.", False),
        args.vector_param("axis", "The axis they turn about, a direction in LDraw axes; the key before's when left out.", False),
        Param("angle", "number", "How far they are turned, in degrees, right-handed about the axis; the key before's when left out.", False),
        args.vector_param("about", "The point they turn about, in LDraw axes and LDU, for the whole movement; their pivot when left out for a new one.", False),
        EASE,
    ),
)
def move_key(doc, at: float, animation=None, move=None, ids=None, shift=None, axis=None, angle=None, about=None, ease=None) -> dict:
    from app.cmd.commands.part import centre_of, kept_pivot, pivot

    anim = _begin(doc, animation)
    moves = anim.get("moves") or []
    n = _track(moves, move) if move is not None else -1
    if n < 0:
        chosen = args.ids(doc, ids)
        n = next((i for i, m in enumerate(moves) if set(m["parts"]) == set(chosen)), -1)
        if n < 0:
            joint = pivot(doc, chosen) if about is None or axis is None else None
            spot = about if about is not None else kept_pivot(doc, chosen[-1]) or (joint["about"] if joint["kind"] in ("hinge", "ball") else centre_of(doc, chosen))
            moves.append({"parts": chosen, "about": list(spot), "keys": []})
            n = len(moves) - 1
            axis = axis if axis is not None else joint["axes"][0]["axis"] if joint["kind"] == "hinge" else None
    elif ids is not None:
        moves[n]["parts"] = args.ids(doc, ids)
    if about is not None:
        moves[n]["about"] = list(about)
    keys = moves[n]["keys"]
    before = next((k for k in reversed(keys) if k["at"] <= at + 1e-6), None) or {"shift": [0.0, 0.0, 0.0], "axis": movement.UP, "angle": 0.0}
    key = {"at": at, "shift": shift if shift is not None else before["shift"], "axis": axis if axis is not None else before["axis"], "angle": angle if angle is not None else before["angle"], "ease": ease or "linear"}
    moves[n]["keys"] = [k for k in keys if abs(k["at"] - at) > 1e-6] + [key]
    return _keep(doc, anim, moves, "Movement key at %g s" % at)


@command(
    "anim.move_remove",
    "Remove Movement",
    "Take a movement out of an animation, or one key of it, or all movements when move is left out. One undo step.",
    params=(ANIMATION, Param("move", "string", "The movement's id; every movement when left out.", False, 40), Param("at", "number", "The time of the key to remove, in seconds; the whole movement when left out.", False)),
)
def move_remove(doc, animation: str, move=None, at=None) -> dict:
    anim = _found(doc, animation)
    moves = anim.get("moves") or []
    if not moves:
        raise CommandError("move: this animation moves no parts by keys.")
    if move is None:
        return _keep(doc, anim, [], "Remove movements")
    n = _track(moves, move)
    if at is None:
        moves.pop(n)
    else:
        left = [k for k in moves[n]["keys"] if abs(k["at"] - at) > 5e-3]
        if len(left) == len(moves[n]["keys"]):
            raise CommandError("at: %s has no key at %g seconds." % (move, at))
        moves[n]["keys"] = left
        if not left:
            moves.pop(n)
    return _keep(doc, anim, moves, "Remove a movement key" if at is not None else "Remove a movement")


def _matrix(place) -> np.ndarray:
    out = np.eye(4)
    out[:3, :3] = np.array(place[1], dtype=float).reshape(3, 3)
    out[:3, 3] = place[0]
    return out


def _places(doc, key: str) -> dict:
    model = doc.model
    return {pid: (list(model.placement(pid)["position"]), list(model.placement(pid)["rotation"])) for pid in model.ids(key)}


def _put(doc, places: dict) -> int:
    model, count = doc.model, 0
    for pid, (where, turn) in places.items():
        now = model.placement(pid)
        if now is None or (list(now["position"]) == list(where) and list(now["rotation"]) == list(turn)):
            continue
        p = model.edit_placement(pid)
        p["position"], p["rotation"] = list(where), list(turn)
        count += 1
    return count


def _posed(base: tuple, by: np.ndarray) -> tuple:
    m = by @ _matrix(base)
    return transform.settle_place([float(c) for c in m[:3, 3]]), transform.settle([float(c) for c in m[:3, :3].ravel()])


def _recorded(doc) -> dict | None:
    """The recording under way, or None; another model opened in its place, or its animation taken away, ends it."""
    held = _records.get(doc)
    if held is None:
        return None
    if doc.model.submodel(held["submodel"]) is None or anims.find([{"id": a["id"], "name": ""} for a in anims.animations_of(doc.model)], held["animation"]) < 0:
        del _records[doc]
        return None
    return held


def _now(doc) -> dict:
    held = _recorded(doc)
    if held is None:
        raise CommandError("No movement is being recorded; anim.record_start begins one.")
    return held


def _told(doc, held: dict | None) -> dict:
    if held is None:
        return {"recording": False}
    return {"recording": True, "animation_id": held["animation"], "parts": len(held["history"]), "times": sorted({t for poses in held["history"].values() for t in poses})}


@command("anim.record_state", "Movement Recording", "Say whether a movement is being recorded, for which animation, how many parts move in it and at which times it has keys. Reads only.", kind="read")
def record_state(doc) -> dict:
    return _told(doc, _recorded(doc))


@command(
    "anim.record_start",
    "Record Movement",
    "Begin to record how parts move, as in stop motion: move and turn parts in the model with any tool, and anim.record_key keeps where they are as a key at a time; anim.record_stop puts every part back where it was. What the animation moved by keys before is taken up, and with at the parts are first put where they are at that time. The place of every part is remembered now, so parts that are added later are not recorded.",
    params=(OPTIONAL, Param("at", "number", "Put the parts where the animation has them at this time, in seconds; 0 when left out.", False)),
)
def record_start(doc, animation=None, at=None) -> dict:
    if _recorded(doc) is not None:
        raise CommandError("A movement is being recorded already; anim.record_stop ends it.")
    anim = _begin(doc, animation)
    if anims.home(doc.model, anim) != doc.editing:
        raise CommandError("animation: %s was made for another submodel; open that one first." % anim["name"])
    base = _places(doc, doc.editing)
    held = {"animation": anim["id"], "submodel": doc.editing, "base": base, "history": {}, "eases": {}, "seeds": {}, "expected": {}}
    moves = anim.get("moves") or []
    _put(doc, {pid: _posed(base[pid], _pose(moves, pid, at or 0.0)) for pid in {p for m in moves for p in m["parts"]} if pid in base})
    held["expected"] = _places(doc, doc.editing)
    _records[doc] = held
    doc.label = "Record movement"
    return _told(doc, held)


def _pose(moves: list[dict], pid: str, at: float) -> np.ndarray:
    """Where all movements together have a part at a time; the first carries the ones after it."""
    out = np.eye(4)
    for track in moves:
        if pid in track["parts"]:
            out = out @ movement.pose_at(track, at)
    return out


def _take_up(held: dict, moves: list[dict], pid: str) -> dict:
    """What a part did before it was moved by hand: one movement goes on as it is, several become one."""
    mine = [m for m in moves if pid in m["parts"]]
    if len(mine) == 1:
        held["seeds"][pid] = mine[0]
        return {}
    times = {k["at"]: k["ease"] for m in mine for k in m["keys"]}
    held["eases"].update(times)
    return {t: _pose(mine, pid, t) for t in times}


@command(
    "anim.record_key",
    "Keep Movement Key",
    "While a movement is recorded: keep where every part that was moved is now as a key at a time of the animation, in place of a key it already has there. Parts moved in an earlier key and left alone since stay where they are. One undo step.",
    params=(Param("at", "number", "The time in seconds from the animation's start.", True), EASE),
)
def record_key(doc, at: float, ease=None) -> dict:
    held = _now(doc)
    if doc.editing != held["submodel"]:
        raise CommandError("The submodel whose parts are recorded is not open; open it again to go on.")
    at = tools.said(anims.number, at, *anims.AT, "at")
    word = tools.said(anims.word, ease or "linear", movement.EASES_HERE, "ease")
    now = _places(doc, held["submodel"])
    anim = _found(doc, held["animation"])
    moves = anim.get("moves") or []
    there = {k["at"] for m in moves for k in m["keys"]}
    history = {pid: {t: m for t, m in poses.items() if t in there} for pid, poses in held["history"].items()}
    for pid, was in held["base"].items():
        if pid not in now:
            history.pop(pid, None)
            continue
        if pid not in history:
            if _same(now[pid], held["expected"][pid]):
                continue
            history[pid] = _take_up(held, moves, pid)
        history[pid][at] = _matrix(now[pid]) @ np.linalg.inv(_matrix(was))
    if not history:
        raise CommandError("Nothing has moved yet; move or turn a part first.")
    held["eases"][at] = word
    held["history"] = history
    kept = [t | {"parts": [p for p in t["parts"] if p not in history]} for t in moves]
    new = movement.tracks(history, {p: held["base"][p][0] for p in history}, held["eases"], held["seeds"])
    return _keep(doc, anim, [t for t in kept if t["parts"]] + new, "Movement key at %g s" % at) | _told(doc, held)


def _same(a: tuple, b: tuple) -> bool:
    return bool(np.allclose(a[0], b[0], atol=0.01) and np.allclose(a[1], b[1], atol=1e-4))


@command(
    "anim.record_stop",
    "Finish Recording Movement",
    "End the recording of a movement and put every part back where it stood when it began. The keys stay in the animation. One undo step.",
)
def record_stop(doc) -> dict:
    held = _now(doc)
    count = _put(doc, {pid: place for pid, place in held["base"].items() if doc.model.placement(pid) is not None})
    del _records[doc]
    doc.label = "Finish recording movement"
    return {"recording": False, "animation_id": held["animation"], "put_back": count}
