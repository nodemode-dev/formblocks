from app.cmd import args, fitting, placing
from app.cmd.commands.part import put
from app.cmd.registry import CommandError, Param, command
from app.doc import views
from app.services import picking


@command(
    "part.place_at_ray",
    "Place Part at Pointer",
    "Place a library part where a pointer ray in the window's scene axes puts it, seated, on the grid or refused exactly as the placement preview answers; it goes into the step shown of the submodel being edited and becomes the selection.",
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
    "part.pick",
    "Pick at Pointer",
    "Name the placement of the submodel being edited that a pointer ray in the window's scene axes meets first on its real triangles, with the point and the face's normal, or the ground; hidden parts are passed through.",
    params=(*placing.ray_params(), Param("ground", "boolean", "Answer the ground plane when no part is met; true when left out.", False)),
    kind="read",
)
def pick(doc, origin: list, direction: list, ground=None) -> dict:
    key = doc.editing
    hidden = [pid for pid in doc.model.ids(key) if doc.model.placement(pid)["hidden"]]
    found = picking.pick(doc.model, key, origin, direction, skip=hidden, stamp=fitting.stamp_of(doc), ground=ground is not False)
    return {"hit": None if found is None else found.as_dict()}
