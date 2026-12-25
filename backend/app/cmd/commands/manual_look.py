from __future__ import annotations

from app.cmd import args
from app.cmd.commands.manual_details import STEP, _open
from app.cmd.commands.manual_layout import _key, _store
from app.cmd.registry import CommandError, Param, command
from app.doc import manual_layout as ml
from app.manual import arrange, custom


def _answer(doc, key: str) -> dict:
    held = ml.look(doc.model, key)
    used = custom.kept(held)
    return {"submodel": doc.model.name_of(key), "style": used["id"], "values": held.get("values") or {}, "title": held.get("title") or "", "stored": bool(held),
            "missing": held["style"] if held.get("style") and custom.get(held["style"]) is None else None}


@command(
    "manual.look", "Manual Look",
    "Read the look the open model keeps for its building manual: the style, the values changed on top of it and the title. manual.preview and manual.make use it when no style is given. Reads only.",
    params=(args.submodel_param(),), kind="read",
)
def look(doc, submodel=None) -> dict:
    return _answer(doc, _key(doc, submodel))


@command(
    "manual.look_set", "Change Manual Look",
    "Keep the look of the building manual in the model: a style of manual.styles, values changed on top of it as manual.style_save takes them, and the title. What is given replaces what was kept; an empty title gives back the submodel's own, and reset clears the look. Changes neither the style itself nor the model's parts.",
    params=(
        Param("style", "string", "A style id from manual.styles.", False, 40),
        Param("values", "object", "All values changed on top of the style; an empty object for none.", False),
        Param("title", "string", "The manual's title.", False, ml.TITLE_MAX),
        Param("reset", "boolean", "Forget the look: the first style, nothing changed.", False),
        args.submodel_param(),
    ),
)
def look_set(doc, style=None, values=None, title=None, reset=None, submodel=None) -> dict:
    key = _key(doc, submodel)
    if style is None and values is None and title is None and not reset:
        raise CommandError("Give style, values or title to keep, or reset.")
    held = {} if reset else ml.look(doc.model, key)
    if style is not None:
        held["style"] = style.strip().lower()
    if values is not None:
        held["values"] = values
    if title is not None:
        held["title"] = title
    try:
        custom.looked(held.get("style") if style is not None or custom.get(held.get("style")) else None, held.get("values"))
    except custom.StyleProblem as err:
        raise CommandError(str(err)) from None
    if held.get("values") and "values" not in (ml.look_of(held) or {}):
        raise CommandError("values: too much to keep.")
    ml.put_look(doc.model, key, held)
    doc.label = "Look of the manual"
    return _answer(doc, key)


@command(
    "manual.step_layout", "Place and Size in a Manual Step",
    "Place or size the picture, the parts box, the step number or the sub-assembly of one manual step for itself, over what the style says for every step. layout takes the fields of picture, parts, number and sub that manual.layout_options lists; a place is also [x, y] from 0 to 1: of the room left free for a box, of the whole room for the middle of the picture. Only what is given changes; clear gives an element, or all of them, back to the style. Switches the layout to manual.",
    params=(
        STEP,
        Param("layout", "object", "What changes, such as {\"parts\": {\"place\": \"right\", \"size\": 30}}.", False),
        Param("clear", "string", "picture, parts, number, sub or all: take the step's own away first.", False, 8),
        args.submodel_param(),
    ),
)
def step_layout(doc, step: int, layout=None, clear=None, submodel=None) -> dict:
    if not layout and clear is None:
        raise CommandError("Give layout to change, or clear.")
    if clear is not None and clear not in (*arrange.STEP_PARTS, "all"):
        raise CommandError("clear is one of %s, or all." % ", ".join(arrange.STEP_PARTS))
    key, held, s = _open(doc, step, submodel)
    stray = [name for name in layout or {} if name not in arrange.STEP_PARTS]
    if stray:
        raise CommandError("layout: a step places %s; %s belongs to the style." % (", ".join(arrange.STEP_PARTS), ", ".join(stray)))
    own = {} if clear == "all" else {k: v for k, v in s["layout"].items() if k != clear}
    s["layout"] = ml.own_layout(arrange.merged(own, arrange.checked(layout, CommandError) if layout else None))
    return _store(doc, key, held, "Place in manual step %d" % step)
