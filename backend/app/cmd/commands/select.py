from app.cmd import args
from app.cmd.registry import CommandError, Param, command
from app.doc import transform, views
from app.doc.model import key_of


def _visible(doc) -> list[str]:
    m = doc.model
    return [pid for pid in doc.shows()["placements"] if not m.placement(pid)["hidden"] and not m.placement(pid).get("frozen")]


def _pickable(doc, given: list, field: str = "ids") -> list[str]:
    out: list[str] = []
    for pid in given:
        p = args.placement(doc, pid, field)
        if doc.model.where(pid)[0] != doc.editing:
            raise CommandError("%s: %s is not in %s, the submodel being edited." % (field, pid, doc.model.name_of(doc.editing)))
        if p["hidden"]:
            raise CommandError("%s: %s is hidden; show it before selecting it." % (field, pid))
        if p.get("frozen"):
            raise CommandError("%s: %s is frozen; unfreeze it before selecting it." % (field, pid))
        if pid not in out:
            out.append(pid)
    return out


def _answer(doc) -> dict:
    chosen = doc.selection()
    colours = {doc.model.placement(pid)["colour"] for pid in chosen}
    return {"selection": chosen, "count": len(chosen), "colours": len(colours)}


IDS = Param("ids", "array", "Placement ids such as p12, in the submodel being edited.", True, args.ID_MAX, items="string", min_items=0)
ADD = Param("add", "boolean", "true to add what this finds to the selection instead of replacing it.", False)


def choose(doc, found: list[str], add: bool | None) -> None:
    if add:
        was = doc.selection()
        found = was + [pid for pid in found if pid not in was]
    doc.view["selection"] = found


@command("select.set", "Select", "Make the selection exactly these placements; an empty list clears it.", params=(IDS,), kind="view")
def select_set(doc, ids: list) -> dict:
    doc.view["selection"] = _pickable(doc, ids)
    return _answer(doc)


@command("select.add", "Add to Selection", "Add placements to the selection.", params=(IDS,), kind="view")
def select_add(doc, ids: list) -> dict:
    doc.view["selection"] = doc.selection() + [pid for pid in _pickable(doc, ids) if pid not in doc.selection()]
    return _answer(doc)


@command("select.remove", "Remove from Selection", "Let go of placements without touching the rest of the selection.", params=(IDS,), kind="view")
def select_remove(doc, ids: list) -> dict:
    for pid in ids:
        args.placement(doc, pid, "ids")
    gone = set(ids)
    doc.view["selection"] = [pid for pid in doc.selection() if pid not in gone]
    return _answer(doc)


@command("select.clear", "Select None", "Clear the selection.", kind="view")
def select_clear(doc) -> dict:
    doc.view["selection"] = []
    return _answer(doc)


@command("select.all", "Select All", "Select every visible placement of the submodel being edited.", kind="view")
def select_all(doc) -> dict:
    doc.view["selection"] = _visible(doc)
    return _answer(doc)


@command("select.invert", "Invert Selection", "Select every visible placement that was not selected and let go of the rest.", kind="view")
def select_invert(doc) -> dict:
    was = set(doc.selection())
    doc.view["selection"] = [pid for pid in _visible(doc) if pid not in was]
    return _answer(doc)


@command(
    "select.by_colour",
    "Select Same Colour",
    "Select every visible placement in a colour, or in the colours of the selection when no colour is given.",
    params=(args.colour_param(False), ADD),
    kind="view",
)
def select_by_colour(doc, colour: int | None = None, add: bool | None = None) -> dict:
    if colour is not None:
        wanted = {args.colour(colour)}
    else:
        wanted = {doc.model.placement(pid)["colour"] for pid in doc.selection()}
        if not wanted:
            raise CommandError("colour: give a colour code, or select a part first.")
    choose(doc, [pid for pid in _visible(doc) if doc.model.placement(pid)["colour"] in wanted], add)
    return _answer(doc)


@command(
    "select.by_part",
    "Select Same Part",
    "Select every visible placement of a part, or of the parts of the selection when no part is given; a printed part is a different part.",
    params=(Param("part", "string", "The part's file name, such as 3001.dat, or a submodel's name.", False, args.NAME_MAX), ADD),
    kind="view",
)
def select_by_part(doc, part: str | None = None, add: bool | None = None) -> dict:
    if part is not None:
        wanted = {key_of(args.part_name(doc, part))}
    else:
        wanted = {key_of(doc.model.placement(pid)["part"]) for pid in doc.selection()}
        if not wanted:
            raise CommandError("part: give a part name, or select a part first.")
    choose(doc, [pid for pid in _visible(doc) if key_of(doc.model.placement(pid)["part"]) in wanted], add)
    return _answer(doc)


@command("select.get", "Selection", "Read the selection: the placements, how many, in how many colours, and the centre of their origins.", kind="read")
def select_get(doc) -> dict:
    chosen = doc.selection()
    out = _answer(doc) | {"placements": [views.placement_json(doc.model, pid) for pid in chosen]}
    out["centre"] = transform.centre(doc.model.placement(pid)["position"] for pid in chosen) if chosen else None
    return out
