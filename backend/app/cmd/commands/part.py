from app.cmd import args, fitting
from app.cmd.registry import CommandError, Param, command
from app.doc import transform, views
from app.doc.model import new_placement


def _selected_if_editing(doc, key: str, new_ids: list[str]) -> None:
    if key == doc.editing:
        doc.view["selection"] = list(new_ids)


def _check_use(doc, part: str, key: str) -> None:
    inner = doc.model.find(part)
    if inner is not None and doc.model.reaches(inner, key):
        raise CommandError("part: %s holds %s, so a use of it there would hold itself." % (doc.model.name_of(inner), doc.model.name_of(key)))


@command(
    "part.place",
    "Place Part",
    "Place a part, or a use of a submodel, in a colour: at a position, seated on its connectors when snapping is on, or seated on another placement with on; it goes into the step shown and becomes the selection.",
    params=(
        Param("part", "string", "The part's file name, such as 3001.dat (3001 is read as 3001.dat), or a submodel's name.", True, args.NAME_MAX),
        args.colour_param(),
        args.vector_param("position", "Where the part's origin goes, in LDU on the LDraw axes (-Y is up); with snapping on it seats within reach or moves to the grid step. Not needed with on.", False),
        args.rotation_param(),
        args.submodel_param(),
        Param("step", "integer", "The step to put it in, from 1; one more than the last starts a new step. The step shown when left out.", False),
        fitting.on_param(),
        fitting.snap_param(),
    ),
)
def place(doc, part: str, colour: int, position: list | None = None, rotation: list | None = None, submodel: str | None = None, step: int | None = None, on: str | None = None, snap: bool | None = None) -> dict:
    key = args.submodel(doc, submodel)
    name = args.part_name(doc, part)
    _check_use(doc, name, key)
    turn = args.rotation(rotation)
    found = None
    if doc.model.find(name) is not None:
        if position is None:
            raise CommandError("position: a use of a submodel is placed at a position; on seats library parts only.")
        where = args.position(position)
    else:
        info = fitting.library_info(name)
        if position is not None:
            args.position(position)
        found = fitting.where(doc, key, info, turn, position=position, on=on, snap=snap)
        if found.blocked:
            raise CommandError(fitting.refusal(found))
        where, turn = args.position([float(v) for v in found.pose.translation]), [float(v) for v in found.pose.rotation]
    pid = put(doc, key, name, colour, where, turn, step)
    fitted = {} if found is None else {k: v for k, v in found.as_dict().items() if k in ("seated", "joined", "marks")}
    return {"placement": views.placement_json(doc.model, pid)} | fitted


def put(doc, key: str, name: str, colour: int, where: list, turn: list, step: int | None = None) -> str:
    record = new_placement(name, args.colour(colour), where, turn)
    if step is None:
        index = doc.target_step(key)
    else:
        index = args.step_number(doc, key, step, new=True) - 1
        if index == doc.model.step_count(key):
            doc.model.edit_submodel(key)["steps"].append({"name": None, "closed": False, "items": []})
    pid = doc.model.insert(key, index, record)
    _selected_if_editing(doc, key, [pid])
    doc.label = "Place %s" % name
    if doc.model.find(name) is None:
        _recent(name)
    return pid


def _recent(name: str) -> None:
    from app.core import settings
    from app.library.names import part_number

    number = part_number(name)
    held = settings.store()
    kept = [n for n in held.get()["recent_parts"] if n.lower() != number]
    held.update({"recent_parts": [number, *kept][: settings.RECENT_LIMIT]})


def _moved(doc, chosen: list[str]) -> dict:
    return {"placements": [views.placement_json(doc.model, pid) for pid in chosen]}


@command(
    "part.move",
    "Move",
    "Move placements by an offset in LDU, exactly, with no snapping.",
    params=(args.ids_param(), args.vector_param("delta", "The offset in LDU along X, Y and Z (-Y is up).")),
)
def move(doc, delta: list, ids: list | None = None) -> dict:
    chosen = args.ids(doc, ids)
    for pid in chosen:
        target = transform.add(args.placement(doc, pid)["position"], delta)
        args.position(target, "delta")
        doc.model.edit_placement(pid)["position"] = target
    doc.label = "Move %s" % args.count(len(chosen))
    return _moved(doc, chosen)


@command(
    "part.set_transform",
    "Set Position and Rotation",
    "Put one placement at an exact position, rotation or both, as the details panel does.",
    params=(
        Param("id", "string", "The placement's id, such as p12.", True, 40),
        args.vector_param("position", "The new position in LDU; unchanged when left out.", False),
        args.rotation_param(),
    ),
)
def set_transform(doc, id: str, position: list | None = None, rotation: list | None = None) -> dict:
    args.placement(doc, id)
    if position is None and rotation is None:
        raise CommandError("position or rotation: give at least one of them.")
    p = doc.model.edit_placement(id)
    if position is not None:
        p["position"] = args.position(position)
    if rotation is not None:
        p["rotation"] = args.rotation(rotation)
    doc.label = "Set position of %s" % id
    return _moved(doc, [id])


@command(
    "part.rotate",
    "Rotate",
    "Turn placements by quarter turns about the X, Y or Z axis through a point, by default the centre of their origins.",
    params=(
        args.ids_param(),
        Param("axis", "string", "x, y or z: the LDraw axis to turn about (y is the up and down axis).", True, 1),
        Param("quarter_turns", "integer", "How many quarter turns, right-handed about the positive axis; negative turns the other way.", True),
        args.vector_param("about", "The point to turn about, in LDU; the centre of the placements' origins when left out.", False),
    ),
)
def rotate(doc, axis: str, quarter_turns: int, ids: list | None = None, about: list | None = None) -> dict:
    chosen = args.ids(doc, ids)
    axis = axis.lower()
    if axis not in transform.AXES:
        raise CommandError("axis must be x, y or z, not %s." % axis)
    pivot = args.position(about, "about") if about is not None else transform.centre(args.placement(doc, pid)["position"] for pid in chosen)
    turn = transform.quarter_turn(axis, quarter_turns)
    for pid in chosen:
        p = args.placement(doc, pid)
        matrix, where = transform.turn_about(p["rotation"], p["position"], turn, pivot)
        args.position(where, "about")
        p = doc.model.edit_placement(pid)
        p["rotation"], p["position"] = matrix, where
    doc.label = "Rotate %s about %s" % (args.count(len(chosen)), axis.upper())
    return _moved(doc, chosen) | {"about": pivot}


@command(
    "part.recolour",
    "Recolour",
    "Give placements a colour; a use of a submodel in colour 16 passes it to its parts in colour 16.",
    params=(args.ids_param(), args.colour_param()),
)
def recolour(doc, colour: int, ids: list | None = None) -> dict:
    chosen = args.ids(doc, ids)
    code = args.colour(colour)
    for pid in chosen:
        if args.placement(doc, pid)["colour"] != code:
            doc.model.edit_placement(pid)["colour"] = code
    doc.label = "Recolour %s" % args.count(len(chosen))
    return _moved(doc, chosen)


@command(
    "part.duplicate",
    "Duplicate",
    "Copy placements, keeping colours and relative places, offset by delta; the copies go into the step shown and become the selection.",
    params=(args.ids_param(), args.vector_param("delta", "The copies' offset from the originals in LDU; none when left out.", False)),
)
def duplicate(doc, ids: list | None = None, delta: list | None = None) -> dict:
    chosen = args.ids(doc, ids)
    offset = delta or [0.0, 0.0, 0.0]
    made: list[str] = []
    for pid in chosen:
        key = doc.model.where(pid)[0]
        copy = dict(args.placement(doc, pid))
        copy["position"] = args.position(transform.add(copy["position"], offset), "delta")
        copy["rotation"] = list(copy["rotation"])
        copy["hidden"] = False
        made.append(doc.model.insert(key, doc.target_step(key), copy))
    keys = {doc.model.where(pid)[0] for pid in made}
    if doc.editing in keys:
        doc.view["selection"] = [pid for pid in made if doc.model.where(pid)[0] == doc.editing]
    doc.label = "Duplicate %s" % args.count(len(chosen))
    return {"placements": [views.placement_json(doc.model, pid) for pid in made], "from": chosen}


@command("part.delete", "Delete", "Remove placements from the model; deleting the last use of a submodel keeps the submodel.", params=(args.ids_param(),))
def delete(doc, ids: list | None = None) -> dict:
    chosen = args.ids(doc, ids)
    for pid in chosen:
        doc.model.take_out(pid)
    doc.label = "Delete %s" % args.count(len(chosen))
    return {"removed": chosen}


def _set_hidden(doc, chosen: list[str], hidden: bool) -> list[str]:
    changed = []
    for pid in chosen:
        if args.placement(doc, pid)["hidden"] != hidden:
            doc.model.edit_placement(pid)["hidden"] = hidden
            changed.append(pid)
    return changed


@command("part.hide", "Hide", "Hide placements: they stay in the model but are not drawn or picked, and the project file remembers it.", params=(args.ids_param(),))
def hide(doc, ids: list | None = None) -> dict:
    changed = _set_hidden(doc, args.ids(doc, ids), True)
    doc.label = "Hide %s" % args.count(len(changed))
    return {"hidden": changed}


@command("part.hide_others", "Hide Others", "Hide every placement of the submodel being edited except the given ones or the selection, to work on one area alone.", params=(args.ids_param(),))
def hide_others(doc, ids: list | None = None) -> dict:
    keep = set(args.ids(doc, ids))
    changed = _set_hidden(doc, [pid for pid in doc.model.ids(doc.editing) if pid not in keep], True)
    doc.label = "Hide %s" % args.count(len(changed))
    return {"hidden": changed}


@command("part.show", "Show", "Show hidden placements again; every hidden placement in the model when no ids are given (Show all).", params=(args.ids_param("Placement ids such as p12; every hidden placement when left out."),))
def show(doc, ids: list | None = None) -> dict:
    if ids:
        chosen = args.ids(doc, ids)
    else:
        chosen = [pid for pid in doc.model.all_ids() if doc.model.placement(pid)["hidden"]]
    changed = _set_hidden(doc, chosen, False)
    doc.label = "Show %s" % args.count(len(changed))
    return {"shown": changed}
