from __future__ import annotations

from app.cmd import args
from app.cmd.commands.manual_layout import _ids, _key, _manual_step, _store, _working
from app.cmd.registry import CommandError, Param, command
from app.doc import manual_layout as ml
from app.manual import arrange, maker

STEP = Param("step", "integer", "The manual step, from 1.", True)
SHAPE = Param("shape", "string", "round or square; the style's own when left out.", False, 6)
WHERE = (
    args.ids_param("The placements it is about; the step's new parts when ids and spot are left out."),
    Param("spot", "array", "A place on the model as [x, y, z] in LDraw axes, in place of ids; manual.pick answers one for a point of a page.", False, 3, items="number", min_items=3),
)
AT = Param("at", "array", "Exactly where, in place of place: [x, y] from 0 to 1 of the room the step leaves free, 0, 0 at its top left and 1, 1 at its bottom right. It stays there, over the picture too.", False, 2, items="number", min_items=2)
DETAIL = (
    SHAPE,
    AT,
    Param("zoom", "number", "How many times larger than the step's picture, 1.5 to 6; 2.5 when left out. Drawn smaller when the parts would not fit.", False),
    Param("place", "string", "auto for the nearest free place (the default), or top-left, top, top-right, left, right, bottom-left, bottom or bottom-right of the step.", False, 12),
    Param("size", "integer", "How large, 10 to 60 percent of the step's shorter side; the style's own when left out.", False),
    Param("label", "string", "A few words under it, up to 40 letters.", False, ml.LABEL_MAX),
    Param("line", "boolean", "Draw the line from the ring on the picture to it; true when left out.", False),
)
NOTE = (
    AT,
    Param("place", "string", "auto for the nearest free place (the default), or top-left, top, top-right, left, right, bottom-left, bottom or bottom-right of the step.", False, 12),
    Param("arrow", "boolean", "Draw an arrow from the note to its parts or spot; true when left out.", False),
)
PLACE_NOW = Param("place", "string", "auto for the nearest free place, or top-left, top, top-right, left, right, bottom-left, bottom or bottom-right of the step. Not with at.", False, 12)
WHERE_NOW = (args.ids_param("The placements it is to be about instead, in place of any spot; as it is when left out."), WHERE[1])
DETAIL_NOW = (
    Param("shape", "string", "round or square.", False, 6),
    AT,
    Param("zoom", "number", "How many times larger than the step's picture, 1.5 to 6. Drawn smaller when the parts would not fit.", False),
    PLACE_NOW,
    Param("size", "integer", "How large, 10 to 60 percent of the step's shorter side.", False),
    Param("label", "string", "A few words under it, up to 40 letters; empty for none.", False, ml.LABEL_MAX),
    Param("line", "boolean", "Draw the line from the ring on the picture to it.", False),
)
NOTE_NOW = (AT, PLACE_NOW, Param("arrow", "boolean", "Draw an arrow from the note to its parts or spot.", False))


def _about(doc, key: str, step: dict, ids, spot) -> dict:
    if ids is not None and spot is not None:
        raise CommandError("ids and spot: give one of them, not both.")
    if spot is not None:
        at = ml.spot_of(spot)
        if at is None:
            raise CommandError("spot is [x, y, z] in LDU.")
        return {"parts": [], "spot": at}
    return {"parts": _ids(doc, key, ids) if ids is not None else list(step["parts"]), "spot": None}


def _picked(given: dict) -> dict:
    out = {}
    if given.get("shape") is not None:
        if given["shape"] not in ml.SHAPES:
            raise CommandError("shape is round or square.")
        out["shape"] = given["shape"]
    if given.get("place") is not None:
        if given["place"] not in ml.PLACES:
            raise CommandError("place is one of %s." % ", ".join(ml.PLACES))
        out["place"] = given["place"]
    if given.get("at") is not None:
        if given.get("place") is not None:
            raise CommandError("place and at: give one of them, not both.")
        if arrange.spot(given["at"]) is None:
            raise CommandError("at is [x, y], each from 0 to 1.")
        out["place"] = given["at"]
    for name, low, high in (("zoom", ml.DETAIL_MIN, ml.DETAIL_MAX), ("size", ml.SIZE_MIN, ml.SIZE_MAX)):
        if given.get(name) is not None:
            if not low <= given[name] <= high:
                raise CommandError("%s is from %g to %g." % (name, low, high))
            out[name] = given[name]
    for name in ("label", "line", "arrow"):
        if given.get(name) is not None:
            out[name] = given[name]
    return out


def _at(rows: list, number: int, word: str) -> int:
    if not rows:
        raise CommandError("%s: this step has none." % word)
    if not 1 <= number <= len(rows):
        raise CommandError("%s is from 1 to %d." % (word, len(rows)))
    return number - 1


def _room(rows: list, word: str) -> None:
    if len(rows) >= ml.CALLOUTS_MAX:
        raise CommandError("A step holds at most %d %s." % (ml.CALLOUTS_MAX, word))


def _open(doc, step: int, submodel) -> tuple:
    key = _key(doc, submodel)
    layout = _working(doc, key)
    return key, layout, layout["steps"][_manual_step(layout, step)]


@command(
    "manual.detail_add", "Add Detail Callout",
    "Add a detail callout to a step of the manual: a round or square magnified picture of chosen parts or of a spot, with a ring around it on the step's picture and a line between them. It is put where it covers neither the model nor another box unless place says where. Switches the layout to manual.",
    params=(STEP, *WHERE, *DETAIL, args.submodel_param()),
)
def detail_add(doc, step: int, ids=None, spot=None, submodel=None, **given) -> dict:
    key, layout, s = _open(doc, step, submodel)
    _room(s["details"], "detail callouts")
    about = _about(doc, key, s, ids, spot)
    s["details"].append(ml.detail_of(about | _picked(given), about["parts"]))
    return _store(doc, key, layout, "Add a detail to manual step %d" % step)


@command(
    "manual.detail_set", "Change Detail Callout",
    "Change a detail callout of a manual step: what it shows, its shape, zoom, place, size, label or line. Only what is given changes. Switches the layout to manual.",
    params=(STEP, Param("detail", "integer", "Which of the step's details, from 1.", True), *WHERE_NOW, *DETAIL_NOW, args.submodel_param()),
)
def detail_set(doc, step: int, detail: int, ids=None, spot=None, submodel=None, **given) -> dict:
    key, layout, s = _open(doc, step, submodel)
    n = _at(s["details"], detail, "detail")
    about = _about(doc, key, s, ids, spot) if ids is not None or spot is not None else {}
    changed = _picked(given)
    if not about and not changed:
        raise CommandError("Give what to change: ids, spot, shape, zoom, place, size, label or line.")
    made = s["details"][n] | about | changed
    s["details"][n] = ml.detail_of(made, made["parts"])
    return _store(doc, key, layout, "Change a detail of manual step %d" % step)


@command(
    "manual.detail_remove", "Remove Detail Callout", "Take a detail callout away from a manual step, or all of them when detail is left out.",
    params=(STEP, Param("detail", "integer", "Which of the step's details, from 1; all when left out.", False), args.submodel_param()),
)
def detail_remove(doc, step: int, detail=None, submodel=None) -> dict:
    key, layout, s = _open(doc, step, submodel)
    if detail is None:
        _at(s["details"], 1, "detail")
        s["details"] = []
    else:
        s["details"].pop(_at(s["details"], detail, "detail"))
    return _store(doc, key, layout, "Remove a detail from manual step %d" % step)


@command(
    "manual.note_add", "Add Manual Note",
    "Add a note to a step of the manual: a few words in a small box, with an arrow to chosen parts or to a spot. It is put where it covers neither the model nor another box unless place says where. Switches the layout to manual.",
    params=(STEP, Param("text", "string", "The note, up to 120 letters.", True, ml.NOTE_MAX), *WHERE, *NOTE, args.submodel_param()),
)
def note_add(doc, step: int, text: str, ids=None, spot=None, submodel=None, **given) -> dict:
    key, layout, s = _open(doc, step, submodel)
    _room(s["notes"], "notes")
    about = _about(doc, key, s, ids, spot)
    made = ml.note_of(about | _picked(given) | {"text": text}, about["parts"])
    if made is None:
        raise CommandError("text is what the note says.")
    s["notes"].append(made)
    return _store(doc, key, layout, "Add a note to manual step %d" % step)


@command(
    "manual.note_set", "Change Manual Note",
    "Change a note of a manual step: its text, what it points at, its place or its arrow. Only what is given changes. Switches the layout to manual.",
    params=(STEP, Param("note", "integer", "Which of the step's notes, from 1.", True), Param("text", "string", "The note, up to 120 letters.", False, ml.NOTE_MAX), *WHERE_NOW, *NOTE_NOW, args.submodel_param()),
)
def note_set(doc, step: int, note: int, text=None, ids=None, spot=None, submodel=None, **given) -> dict:
    key, layout, s = _open(doc, step, submodel)
    n = _at(s["notes"], note, "note")
    changed = _picked(given) | (_about(doc, key, s, ids, spot) if ids is not None or spot is not None else {}) | ({"text": text} if text is not None else {})
    if not changed:
        raise CommandError("Give what to change: text, ids, spot, place or arrow.")
    made = s["notes"][n] | changed
    clean = ml.note_of(made, made["parts"])
    if clean is None:
        raise CommandError("text is what the note says; manual.note_remove takes a note away.")
    s["notes"][n] = clean
    return _store(doc, key, layout, "Change a note of manual step %d" % step)


@command(
    "manual.note_remove", "Remove Manual Note", "Take a note away from a manual step, or all of them when note is left out.",
    params=(STEP, Param("note", "integer", "Which of the step's notes, from 1; all when left out.", False), args.submodel_param()),
)
def note_remove(doc, step: int, note=None, submodel=None) -> dict:
    key, layout, s = _open(doc, step, submodel)
    if note is None:
        _at(s["notes"], 1, "note")
        s["notes"] = []
    else:
        s["notes"].pop(_at(s["notes"], note, "note"))
    return _store(doc, key, layout, "Remove a note from manual step %d" % step)


@command(
    "manual.step_view", "View of a Manual Step",
    "Give a step of the manual its own view: a named view, an angle, straight on or slightly tilted, and how much larger or smaller than the manual would draw it; above the largest that fits, the picture closes in on the new parts. Only what is given changes; clear gives back the manual's own. Switches the layout to manual.",
    params=(
        STEP,
        Param("view", "string", "corner, back-corner, front, back, left, right, top, step for the step's own camera, or current.", False, 12),
        Param("angle", "object", "The angle in place of the view's own: turn (degrees around the model, 0 from the front, 90 from the right) and tilt (degrees above it).", False),
        Param("flat", "boolean", "Draw the view straight on, without its slight tilt.", False),
        Param("zoom", "number", "How many times the size the manual would draw it, 0.4 to 4; 1 is the manual's own.", False),
        Param("clear", "boolean", "Take the step's own view, angle and zoom away.", False),
        args.submodel_param(),
    ),
)
def step_view(doc, step: int, view=None, angle=None, flat=None, zoom=None, clear=None, submodel=None) -> dict:
    key, layout, s = _open(doc, step, submodel)
    if all(v is None for v in (view, angle, flat, zoom)) and not clear:
        raise CommandError("Give view, angle, flat or zoom to change, or clear.")
    if clear:
        s.update(view=None, angle=None, flat=None, zoom=None)
    if view is not None:
        s.update(view=maker.view_name(view), angle=None)
    if angle is not None:
        s["angle"] = maker.angle_of(angle)
    if flat is not None:
        s["flat"] = flat
    if zoom is not None:
        if not ml.ZOOM_MIN <= zoom <= ml.ZOOM_MAX:
            raise CommandError("zoom is from %g to %g." % (ml.ZOOM_MIN, ml.ZOOM_MAX))
        s["zoom"] = None if zoom == 1 else float(zoom)
    return _store(doc, key, layout, "View of manual step %d" % step)
