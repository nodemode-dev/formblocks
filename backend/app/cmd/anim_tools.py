from __future__ import annotations

import re

import numpy as np

from app.cmd.commands import camera as camera_commands
from app.cmd.registry import CommandError
from app.doc import animations, camera
from app.services import anim_library

SMALLEST = 40.0
REF = animations.NAME_MAX


def said(fn, *values, **named):
    try:
        return fn(*values, **named)
    except animations.AnimationProblem as err:
        raise CommandError(str(err)) from None


def box(doc) -> tuple[list[float], float]:
    """The middle of the submodel being edited, in LDraw axes, and half its size across corners."""
    ids = doc.model.ids(doc.editing)
    low, high = camera.PLATE
    if ids:
        try:
            low, high = camera_commands.box_of(doc, set(ids))
        except CommandError:
            places = np.asarray([camera.scene(doc.model.placement(p)["position"]) for p in ids])
            low, high = places.min(axis=0) - 20.0, places.max(axis=0) + 20.0
    middle = camera.ldraw((np.asarray(low) + np.asarray(high)) / 2)
    return [round(float(v), 3) + 0.0 for v in middle], max(SMALLEST, float(np.linalg.norm(np.asarray(high) - np.asarray(low))) / 2)


def chosen(doc, kind, animation, check_kind):
    """What to play: a kind's id, or a saved animation as the whole sequence a window needs."""
    if animation is None:
        return check_kind(kind)
    if kind is not None:
        raise CommandError("Give kind or animation, not both.")
    return said(anim_library.sequence, doc.model, doc.editing, animation)


def kind_or_animation(doc, text: str, check_kind):
    """manual.make names either in one field: a kind first, then a saved animation."""
    try:
        return check_kind(text)
    except CommandError as err:
        held = animations.animations_of(doc.model)
        if animations.find(held, text) < 0:
            raise CommandError("%s Or name an animation saved in the model." % err) from None
        return chosen(doc, None, text, check_kind)


def play_spec(what, at: float) -> dict:
    return {"kind": what, "at": at} if isinstance(what, str) else {"kind": "animation", "at": at, "sequence": what}


def label(what) -> dict:
    return {"kind": what} if isinstance(what, str) else {"kind": "animation", "animation": what["animation"]["name"]}


def stem(what) -> str:
    if isinstance(what, str):
        return what
    name = re.sub(r"[^\w-]+", "-", what["animation"]["name"], flags=re.ASCII).strip("-_").lower()
    return name[:60] or what["animation"]["id"]
