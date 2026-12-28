from app.cmd import args, fitting, placing
from app.cmd.commands.part import put
from app.cmd.registry import CommandError, Param, command
from app.doc import views
from app.services import connect_host, picking


@command(
    "part.place_at_ray",
    "Place Part at Pointer",
    "Place a library part where a pointer ray in the window's scene axes puts it, seated, on the grid or refused exactly as the placement preview answers, resting on what lies under its whole footprint when the place under the pointer would cut into another part; it goes into the step shown of the submodel being edited and becomes the selection.",
    params=(
        Param("part", "string", "The part's file name, such as 3001.dat (3001 is read as 3001.dat).", True, args.NAME_MAX),
        args.colour_param(),
        *placing.ray_params(),
        placing.scene_rotation_param(),
        placing.held_param(),
        Param("step", "integer", "The step to put it in, from 1; one more than the last starts a new step. The step shown when left out.", False),
        fitting.snap_param(),
    ),
)
def place_at_ray(doc, part: str, colour: int, origin: list, direction: list, rotation=None, held=None, step=None, snap=None) -> dict:
    key = doc.editing
    args.colour(colour)
    found = placing.attempt(doc, key, part, origin, direction, rotation, held, (), snap)
    if found.tried is None or found.tried.pose is None:
        raise CommandError("direction: the pointer ray meets no part and never reaches the ground, so there is nowhere to place it.")
    if found.blocked:
        raise CommandError(fitting.refusal(found.final))
    pose = found.tried.pose
    pid = put(doc, key, found.part, colour, args.position([float(v) for v in pose.translation]), [float(v) for v in pose.rotation], step)
    return {"placement": views.placement_json(doc.model, pid), "preview": placing.answer(found)}


@command(
    "part.move_at_ray",
    "Move Selection at Pointer",
    "Put down a dragged selection where a pointer ray in the window's scene axes takes the grabbed placement,"
    " seated, on the grid or refused exactly as the drag preview answers, resting on what lies under its footprint"
    " when the place under the pointer would cut into another part; the others keep their places relative to it."
    " Give held as the drag preview answered it so the part lands as previewed. One undo step.",
    params=(
        Param("grab", "string", "The placement the person pressed on, such as p12.", True, 40),
        *placing.ray_params(),
        placing.scene_rotation_param(),
        placing.held_param(),
        args.ids_param("The placements that move with it; the selection when the grabbed placement is in it, else that placement alone."),
        fitting.snap_param(),
    ),
)
def move_at_ray(doc, grab: str, origin: list, direction: list, rotation=None, held=None, ids=None, snap=None) -> dict:
    found = placing.drag(doc, doc.editing, grab, origin, direction, rotation, held, ids, snap)
    if not found.moves:
        raise CommandError("direction: the pointer ray meets no part and never reaches the ground, so there is nowhere to put the selection.")
    if found.blocked:
        pairs = list(found.found.final.overlaps if found.found.final is not None else ()) + list(found.clashes)
        raise CommandError("ids: the selection would overlap %s with the overlap check on, so it was not moved." % ", ".join("%s by %s LDU" % (o.b, round(o.depth, 1)) for o in pairs))
    for pid, pose in found.moves.items():
        p = doc.model.edit_placement(pid)
        p["position"] = args.position([float(v) for v in pose.translation])
        p["rotation"] = [float(v) for v in pose.rotation]
    doc.label = "Move %s" % args.count(len(found.moves))
    return {"placements": [views.placement_json(doc.model, pid) for pid in found.moves], "preview": placing.drag_answer(found)}


@command(
    "part.duplicate_at_ray",
    "Duplicate at Pointer",
    "Drop copies of a selection where a pointer ray in the window's scene axes takes the copy of the grabbed placement, seated, on the grid or refused as the drag preview with copy answers; the copies keep their colours and places relative to one another, go into the step shown and become the selection. One undo step.",
    params=(
        Param("grab", "string", "The placement whose copy is held under the pointer, such as p12.", True, 40),
        *placing.ray_params(),
        placing.scene_rotation_param(),
        placing.held_param(),
        args.ids_param("The placements copied with it; the selection when the grabbed placement is in it, else that placement alone."),
        fitting.snap_param(),
    ),
)
def duplicate_at_ray(doc, grab: str, origin: list, direction: list, rotation=None, held=None, ids=None, snap=None) -> dict:
    key = doc.editing
    found = placing.drag(doc, key, grab, origin, direction, rotation, held, ids, snap, copy=True)
    if not found.moves:
        raise CommandError("direction: the pointer ray meets no part and never reaches the ground, so there is nowhere to put the copies.")
    if found.blocked:
        pairs = list(found.found.final.overlaps if found.found.final is not None else ()) + list(found.clashes)
        raise CommandError("ids: the copies would overlap %s with the overlap check on, so none was made." % ", ".join("%s by %s LDU" % (o.b, round(o.depth, 1)) for o in pairs))
    made = []
    for pid, pose in found.moves.items():
        copy = dict(doc.model.placement(pid))
        copy["position"] = args.position([float(v) for v in pose.translation])
        copy["rotation"] = [float(v) for v in pose.rotation]
        copy["hidden"] = False
        copy.pop("frozen", None)
        made.append(doc.model.insert(key, doc.target_step(key), copy))
    doc.view["selection"] = list(made)
    doc.label = "Duplicate %s" % args.count(len(made))
    return {"placements": [views.placement_json(doc.model, pid) for pid in made], "from": list(found.moves), "preview": placing.drag_answer(found)}


@command(
    "part.pick",
    "Pick at Pointer",
    "Name the placement of the submodel being edited that a pointer ray in the window's scene axes meets first on its real triangles, with the point and the face's normal, or the ground; hidden parts are passed through.",
    params=(*placing.ray_params(), Param("ground", "boolean", "Answer the ground plane when no part is met; true when left out.", False)),
    kind="read",
)
def pick(doc, origin: list, direction: list, ground=None) -> dict:
    key = doc.editing
    stamp = fitting.stamp_of(doc)
    found = picking.pick(doc.model, key, origin, direction, skip=connect_host.hidden(doc.model, key, stamp), stamp=stamp, ground=ground is not False)
    return {"hit": None if found is None else found.as_dict()}
