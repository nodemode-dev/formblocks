import numpy as np

from app.cmd import args, fitting, placing
from app.cmd.registry import CommandError, Param, command
from app.doc import transform, views
from app.doc.model import new_placement
from app.mesh import to_scene
from app.services import connect_host, picking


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


def _refuse_overlap(doc, moves: dict, field: str, verb: str) -> None:
    clashes = placing.overlaps_after(doc, moves, fitting.stamp_of(doc))
    if clashes:
        raise CommandError("%s: it would overlap %s with the overlap check on, so nothing was %s." % (field, ", ".join("%s with %s by %s LDU" % (o.a, o.b, round(o.depth, 1)) for o in clashes), verb))


def _moved(doc, chosen: list[str]) -> dict:
    return {"placements": [views.placement_json(doc.model, pid) for pid in chosen]}


@command(
    "part.move",
    "Move",
    "Move placements by an offset in LDU, exactly, with no snapping; with the overlap check on, a move into a part that does not move is refused, except that a part already overlapping another may move so long as it cuts no deeper into it and into nothing new.",
    params=(args.ids_param(), args.vector_param("delta", "The offset in LDU along X, Y and Z (-Y is up).")),
)
def move(doc, delta: list, ids: list | None = None) -> dict:
    chosen = args.ids(doc, ids)
    targets = {}
    for pid in chosen:
        targets[pid] = transform.add(args.placement(doc, pid)["position"], delta)
        args.position(targets[pid], "delta")
    _refuse_overlap(doc, {pid: (doc.model.placement(pid)["rotation"], where) for pid, where in targets.items()}, "ids", "moved")
    for pid, target in targets.items():
        doc.model.edit_placement(pid)["position"] = target
    doc.label = "Move %s" % args.count(len(chosen))
    return _moved(doc, chosen)


@command(
    "part.set_transform",
    "Set Position and Rotation",
    "Put one placement at an exact position, rotation or both, as the details panel does; with the overlap check on, a place inside another part is refused.",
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
    now = doc.model.placement(id)
    where = args.position(position) if position is not None else now["position"]
    turn = args.rotation(rotation) if rotation is not None else now["rotation"]
    _refuse_overlap(doc, {id: (turn, where)}, "position" if position is not None else "rotation", "moved")
    p = doc.model.edit_placement(id)
    p["position"], p["rotation"] = where, turn
    doc.label = "Set position of %s" % id
    return _moved(doc, [id])


AXIS_VECTORS = {"x": [1.0, 0.0, 0.0], "y": [0.0, 1.0, 0.0], "z": [0.0, 0.0, 1.0]}


def _axis(axis: str | None, axis_vector: list | None) -> tuple[list, str]:
    if (axis is None) == (axis_vector is None):
        raise CommandError("axis: give axis (x, y or z) or axis_vector (a direction), one of them.")
    if axis is not None:
        name = axis.lower()
        if name not in transform.AXES:
            raise CommandError("axis must be x, y or z, not %s." % axis)
        return AXIS_VECTORS[name], name.upper()
    try:
        unit = transform.unit(axis_vector)
    except ValueError:
        raise CommandError("axis_vector needs a direction that is not zero.") from None
    named = next((sign + k.upper() for k, v in AXIS_VECTORS.items() for sign, w in (("", v), ("-", [-c + 0.0 for c in v])) if w == unit), None)
    return unit, named or "(%s)" % ", ".join("%g" % round(v, 4) for v in unit)


def _angle(quarter_turns: int | None, angle: float | None) -> float:
    if (quarter_turns is None) == (angle is None):
        raise CommandError("angle: give quarter_turns or angle in degrees, one of them.")
    degrees = 90.0 * quarter_turns if quarter_turns is not None else float(angle)
    if abs(degrees) > transform.ANGLE_LIMIT:
        raise CommandError("angle must be within %d degrees either way." % int(transform.ANGLE_LIMIT))
    return degrees


def centre_of(doc, chosen: list) -> list:
    box = placing.pivot_box(doc, chosen)
    if box is None:
        return transform.centre(args.placement(doc, pid)["position"] for pid in chosen)
    seat = placing.seat_centre(doc, chosen, box)
    return transform.settle_place(seat if seat is not None else [(box[0][i] + box[1][i]) / 2 for i in range(3)])


@command(
    "part.rotate",
    "Rotate",
    "Turn placements about an axis through a point: by whole quarter turns, or by an angle in degrees, about X, Y, Z or any direction in LDraw axes, about the last placement's kept pivot, or else its own pivot, when no point is given."
    " What turned is lifted straight up when it would end below the ground, and with the overlap check on a turn into a part that does not turn is refused. One undo step.",
    params=(
        args.ids_param(),
        Param("axis", "string", "x, y or z: the LDraw axis to turn about (y is the up and down axis). Give this or axis_vector.", False, 1),
        Param("quarter_turns", "integer", "How many quarter turns, right-handed about the positive axis; negative turns the other way. Give this or angle.", False),
        Param("angle", "number", "The angle in degrees, right-handed about the axis; negative turns the other way. Give this or quarter_turns.", False),
        args.vector_param("axis_vector", "A direction in LDraw axes to turn about, such as a hinge's axis, in place of axis.", False),
        args.vector_param("about", "The point to turn about, in LDU; the last placement's kept pivot, or else its own pivot, when left out.", False),
    ),
)
def rotate(doc, axis: str | None = None, quarter_turns: int | None = None, ids: list | None = None, about: list | None = None, angle: float | None = None, axis_vector: list | None = None) -> dict:
    chosen = args.ids(doc, ids)
    direction, named = _axis(axis, axis_vector)
    degrees = _angle(quarter_turns, angle)
    pivot = args.position(about, "about") if about is not None else (kept_pivot(doc, chosen[-1]) or centre_of(doc, chosen[-1:]))
    found = placing.turn(doc, chosen, direction, degrees, pivot, fitting.stamp_of(doc))
    ground = next((o for o in found.clashes if o.b == "ground"), None)
    if ground is not None:
        raise CommandError("ids: %s turns on its hinge or ball joint and would go %s LDU into the ground, which a joint cannot be lifted off, so nothing was turned." % (ground.a, round(ground.depth, 1)))
    if found.limits:
        raise CommandError("ids: %s Nothing was turned." % found.limits[0])
    if found.blocked:
        raise CommandError("ids: the turn would overlap %s with the overlap check on, so nothing was turned." % ", ".join("%s with %s by %s LDU" % (o.a, o.b, round(o.depth, 1)) for o in found.clashes))
    for pid, (matrix, where) in found.moves.items():
        args.position(where, "about")
    for pid, (matrix, where) in found.moves.items():
        p = doc.model.edit_placement(pid)
        p["rotation"], p["position"] = matrix, where
    doc.label = "Rotate %s about %s" % (args.count(len(chosen)), named)
    return _moved(doc, chosen) | {"about": pivot, "angle": degrees, "axis": direction, "lifted": found.lifted}


CONNECTOR_REACH = 8.0


def _on_connector(doc, pid: str | None, point: list) -> list:
    record = doc.model.placement(pid) if pid else None
    if record is None or doc.model.find(record["part"]) is not None:
        return point
    pose = connect_host.pose_of(record)
    near = [pose.point(c.position) for c in connect_host.service().info(record["part"]).connectors]
    best = min(near, key=lambda c: float(np.linalg.norm(np.subtract(c, point))), default=None)
    return list(best) if best is not None and float(np.linalg.norm(np.subtract(best, point))) <= CONNECTOR_REACH else point


JOINTS = (("pin", ("pin", "pin_friction")), ("axle", ("axle",)), ("bar", ("bar", "clip")), ("turntable", ("turntable_4_top", "turntable_4_base", "turntable_2_top", "turntable_2_base", "turntable_flat_4_top", "turntable_flat_4_base")))


def _joint(doc, ids: list) -> str:
    from app.connect import hinge_axes

    key = doc.model.where(ids[0])[0]
    found = hinge_axes(connect_host.hash_of(doc.model, key, fitting.stamp_of(doc)), ids[0])
    kinds = {kind for h in found for kind in (h.kind, h.partner_kind)}
    return next((name for name, members in JOINTS if kinds.intersection(members)), "hinge")


def _scene(vector: list) -> list:
    return [round(float(v), 6) + 0.0 for v in to_scene(np.asarray([vector], dtype=np.float64))[0]]


@command(
    "part.pivot",
    "Pivot",
    "Say what placements turn about when the pivot dial turns them, decided by the last of them: its kept pivot (part.pivot_set) when it has one (kind point, kept true); else the centre of the box around its shape with the X, Y and Z axes, its X and Z over the studs it stands on when it stands on any; for a part joined by a hinge, the hinge's point and axis alone, with what it turns about (joint: pin, axle, bar or hinge);"
    " the X, Y and Z axes are the model's, or the last placement's own when transform.space is relative;"
    " for parts hung on one ball joint, the ball's centre with X, Y and Z (kind: ball); with a pointer ray, the point where it meets a part of the submodel being edited (or the connector within 8 LDU of it), with X, Y and Z, and as without a ray when it meets none;"
    " with at, that point itself, as when the dial's centre is dragged. Each point and axis in LDraw's axes and in the window's scene axes, with how far the box reaches from the point.",
    params=(
        args.ids_param(),
        args.vector_param("origin", "A pointer ray's start in the window's scene axes (+Y up, LDU), to turn about the point it meets on a part.", False),
        args.vector_param("direction", "That pointer ray's direction in the window's scene axes.", False),
        args.vector_param("at", "A point in LDraw's axes (LDU, -Y up) to turn about, in place of a ray.", False),
    ),
    kind="read",
)
def pivot(doc, ids: list | None = None, origin: list | None = None, direction: list | None = None, at: list | None = None) -> dict:
    chosen = args.ids(doc, ids)
    lead = [chosen[-1]]
    box = placing.pivot_box(doc, chosen)
    reach = 0.0 if box is None else round(float(np.linalg.norm(np.subtract(box[1], box[0]))) / 2, 3)
    if (origin is None) != (direction is None):
        raise CommandError("origin: give a pointer ray as origin and direction, both or neither.")
    if at is not None and origin is not None:
        raise CommandError("at: give a point or a pointer ray, not both.")
    found = None if origin is None else picking.pick(doc.model, doc.editing, origin, direction, skip=connect_host.hidden(doc.model, doc.editing, fitting.stamp_of(doc)), stamp=fitting.stamp_of(doc), ground=False)
    kept = None if found is not None or at is not None else kept_pivot(doc, lead[0])
    hinge = None if found is not None or at is not None or kept is not None else placing.hinge_of(doc, lead)
    ball = None if found is not None or at is not None or kept is not None or hinge is not None else placing.ball_of(doc, lead)
    free_axes = space_axes(doc, lead[0])
    if found is not None or at is not None or kept is not None:
        point = kept if kept is not None else transform.settle_place(args.position(at, "at") if at is not None else _on_connector(doc, found.key, list(found.ldraw().point)))
        out = {"ids": chosen, "kind": "point", "about": point, "scene": _scene(point), "axes": free_axes, "reach": _reach(box, point, reach), "kept": kept is not None}
        if found is not None:
            out["on"] = found.key
        return out
    if ball is not None:
        point = transform.settle_place(ball)
        return {"ids": chosen, "kind": "ball", "about": point, "scene": _scene(point), "axes": free_axes, "reach": _reach(box, point, reach)}
    if hinge is not None:
        point, axis = transform.settle_place(hinge[0]), transform.unit(hinge[1])
        axes = [{"name": "hinge", "axis": axis, "joint": _joint(doc, lead), "scene": _scene(axis)}]
    else:
        point, axes = centre_of(doc, lead), free_axes
    return {"ids": chosen, "kind": "hinge" if hinge is not None else "centre", "about": point, "scene": _scene(point), "axes": axes, "reach": _reach(box, point, reach) if len(chosen) > 1 else reach}


def _reach(box, point: list, reach: float) -> float:
    if box is None:
        return reach
    lo, hi = box
    return round(max(float(np.linalg.norm(np.subtract((x, y, z), point))) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])), 3)


def space_axes(doc, pid: str) -> list:
    from app.core import settings

    relative = settings.store().get().get("transform_space") == "relative"
    r = args.placement(doc, pid)["rotation"] if relative else transform.IDENTITY
    out = []
    for i, name in enumerate(("x", "y", "z")):
        axis = transform.unit([float(r[i]), float(r[3 + i]), float(r[6 + i])])
        out.append({"name": name, "axis": axis, "scene": _scene(axis)})
    return out


def kept_pivot(doc, pid: str) -> list | None:
    p = args.placement(doc, pid)
    if not p.get("pivot"):
        return None
    r, local = p["rotation"], p["pivot"]
    return transform.settle_place([p["position"][i] + sum(r[3 * i + k] * local[k] for k in range(3)) for i in range(3)])


@command(
    "part.pivot_set",
    "Set Pivot",
    "Keep a pivot with the last of the given placements: the point, in LDraw's axes (LDU, -Y up), that the pivot dial, R, T and Y and the move handles turn and move about whenever it is selected, alone or last of several. It is kept in the placement's own axes, so it turns and moves with it, and it goes into the file, its copies, duplicates and pasted copies. One undo step.",
    params=(args.ids_param(), args.vector_param("at", "The point in LDraw's axes (LDU, -Y up).")),
)
def pivot_set(doc, at: list, ids: list | None = None) -> dict:
    chosen = args.ids(doc, ids)
    pid = chosen[-1]
    p = args.placement(doc, pid)
    point = args.position(at, "at")
    r, offset = p["rotation"], [point[i] - p["position"][i] for i in range(3)]
    local = transform.settle_place([sum(r[3 * k + i] * offset[k] for k in range(3)) for i in range(3)])
    doc.model.edit_placement(pid)["pivot"] = local
    doc.label = "Set Pivot"
    return pivot(doc, chosen)


@command(
    "part.pivot_reset",
    "Reset Pivot",
    "Forget the kept pivot of placements, so they turn about their own pivot again (the hinge, the ball, or the middle of the studs they stand on). One undo step; nothing changes for a placement with no kept pivot.",
    params=(args.ids_param(),),
)
def pivot_reset(doc, ids: list | None = None) -> dict:
    chosen = args.ids(doc, ids)
    cleared = [pid for pid in chosen if args.placement(doc, pid).get("pivot")]
    if not cleared:
        raise CommandError("None of these parts has a pivot of its own to forget.")
    for pid in cleared:
        doc.model.edit_placement(pid).pop("pivot", None)
    doc.label = "Reset Pivot"
    return pivot(doc, chosen) | {"reset": cleared}


@command(
    "angle.step",
    "Angle Step",
    "Choose the angle step a turn with the pointer moves in and Alt with R, T or Y turns by: 90, 45, 22.5, 15, 5 or 1 degrees. Kept as the person's setting.",
    params=(Param("step", "number", "90, 45, 22.5, 15, 5 or 1."),),
    kind="view",
)
def angle_step(doc, step: float) -> dict:
    from app.core import settings

    try:
        now = settings.store().update({"angle_step": step})
    except settings.SettingsError as exc:
        raise CommandError(str(exc).replace("angle_step", "step", 1)) from None
    return {"angle_step": now["angle_step"]}


@command(
    "part.recolour",
    "Recolour",
    "Give placements a colour. For a use of a submodel (a group), inside (true unless given false) gives the colour to every part inside the submodel, to any depth, and sets the use to colour 16, so a group of coloured bricks changes colour; uses are linked, so every other use of that submodel changes too (others answers how many; submodel.independent first keeps them). With inside false, a use's colour reaches only its parts in colour 16.",
    params=(args.ids_param(), args.colour_param(), Param("inside", "boolean", "Recolour the parts inside the selected uses of submodels; true when left out.", False)),
)
def recolour(doc, colour: int, ids: list | None = None, inside: bool | None = None) -> dict:
    chosen = args.ids(doc, ids)
    code = args.colour(colour)
    groups: list[str] = []
    for pid in chosen:
        record = args.placement(doc, pid)
        key = doc.model.find(record["part"])
        if key is not None and inside is not False:
            if record["colour"] != 16:
                doc.model.edit_placement(pid)["colour"] = 16
            groups.append(key)
        elif record["colour"] != code:
            doc.model.edit_placement(pid)["colour"] = code
    reached: set[str] = set()
    while groups:
        key = groups.pop()
        if key in reached:
            continue
        reached.add(key)
        for step in doc.model.submodel(key)["steps"]:
            for item in step["items"]:
                if not isinstance(item, str):
                    continue
                inner = doc.model.placement(item)
                nested = doc.model.find(inner["part"])
                if nested is not None:
                    groups.append(nested)
                elif inner["colour"] != code:
                    doc.model.edit_placement(item)["colour"] = code
    others = sum(1 for k in doc.model.keys() if k not in reached for s in doc.model.submodel(k)["steps"] for i in s["items"] if isinstance(i, str) and i not in chosen and doc.model.find(doc.model.placement(i)["part"]) in reached)
    doc.label = "Recolour %s" % args.count(len(chosen))
    return _moved(doc, chosen) | ({"groups": sorted(doc.model.name_of(k) for k in reached), "others": others} if reached else {})


@command(
    "part.duplicate",
    "Duplicate",
    "Copy placements, keeping colours and relative places, offset by delta; with no delta the copies stand exactly on the originals, overlapping them even with the overlap check on (Duplicate in Place), and a later move or turn may take them off the originals since a part may always leave an overlap it is already in. The copies go into the step shown and become the selection.",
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
        if copy.get("pivot"):
            copy["pivot"] = list(copy["pivot"])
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


@command("part.hidden", "Hidden Parts", "List every hidden placement of the whole model, each with its id, part, colour and submodel, and how many there are; the count is the number on the window's Show all button.", read_only=True)
def hidden(doc) -> dict:
    out = []
    for key in doc.model.keys():
        name = doc.model.name_of(key)
        for pid in doc.model.ids(key):
            p = doc.model.placement(pid)
            if p["hidden"]:
                out.append({"id": pid, "part": p["part"], "colour": p["colour"], "submodel": name})
    return {"count": len(out), "placements": out}
