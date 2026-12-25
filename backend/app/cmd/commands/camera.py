from app.cmd import aiming, args, fitting
from app.cmd.registry import CommandError, Param, command
from app.doc import camera
from app.library import NoLibrary
from app.services import picking

SHIFT_MAX = 1e6
TURN_MAX = 3600.0


def _boxes(doc, ids: set[str] | None):
    try:
        held = picking.boxes(doc.model, doc.editing, fitting.stamp_of(doc))
    except (NoLibrary, OSError, ValueError):
        return None
    shown = set(doc.shows()["placements"])
    chosen = [i for i, item in enumerate(held.placed) if item.key in (ids if ids is not None else shown)]
    if ids is None:
        seen = [i for i in chosen if not (doc.model.placement(held.placed[i].key) or {}).get("hidden")]
        chosen = seen or chosen
    if not chosen:
        return None
    return held.lows[chosen].min(axis=0), held.highs[chosen].max(axis=0)


def box_of(doc, ids: set[str] | None = None):
    found = _boxes(doc, ids)
    if found is None and ids is not None:
        raise CommandError("selection: none of the selected parts has a shape to fit to.")
    return found or camera.PLATE


def current(doc) -> tuple[dict, bool]:
    held = camera.held(doc.model)
    if held is not None:
        return held, True
    low, high = box_of(doc)
    return camera.aimed("corner", low, high, None), False


def put(doc, cam: dict) -> dict:
    camera.store(doc.model, cam)
    doc.save()
    camera.announce(cam)
    return camera.answer(cam, True)


def _made(fn, *values):
    try:
        return fn(*values)
    except camera.CameraProblem as err:
        raise CommandError(str(err)) from None


def _fov(fov, lens):
    if fov is not None and lens is not None:
        raise CommandError("fov and lens: give one of them, not both.")
    return fov if lens is None else _made(camera.fov_of, lens)


def shaped(cam: dict, position=None, focus=None, up=None, fov=None, lens=None, projection=None, roll=None, axes=None) -> dict:
    if up is not None and roll is not None:
        raise CommandError("up and roll: give one of them, not both.")
    moved = position is not None or focus is not None
    position = aiming.placed(position, "position", axes) or cam["position"]
    focus = aiming.placed(focus, "focus", axes) or cam["focus"]
    if up is not None:
        up = _made(camera.ldraw, up) if (axes or "").strip().lower() == "scene" else up
    elif roll is not None or moved:
        up = _made(camera.rolled, position, focus, camera.roll_of(cam) if roll is None else roll)
    else:
        up = cam["up"]
    view = cam["fov"] if fov is None and lens is None else _fov(fov, lens)
    return _made(camera.make, position, focus, up, view, cam["projection"] if projection is None else projection, cam.get("aspect"))


def _within(value, field: str, low: float, high: float) -> float:
    if value is None:
        return 0.0
    if not low <= value <= high:
        raise CommandError("%s is %g to %g, not %g." % (field, low, high, value))
    return float(value)


@command("camera.get", "Camera", "Answer the camera of the open model: projection, field of view, lens, position, focus point, up direction, roll and distance in LDraw axes and LDU, whether it is stored, and the same pose in the window's scene axes.", read_only=True)
def get(doc) -> dict:
    cam, stored = current(doc)
    return camera.answer(cam, stored)


@command(
    "camera.set",
    "Set Camera",
    "Put the camera at a position looking at a focus point, with an up direction, a field of view and a projection; what is left out stays as it is. The window slides to it.",
    params=(
        args.vector_param("position", "Where the camera stands, in LDU; the current place when left out.", False),
        args.vector_param("focus", "The point it looks at and orbits about, in LDU; the current focus point when left out.", False),
        args.vector_param("up", "The direction that is up on the screen; LDraw's up, [0,-1,0], when left out, or the camera's own up when it looks straight up or down.", False),
        Param("fov", "number", "The field of view from top to bottom of the view, 10 to 100 degrees; not with lens.", False),
        Param("lens", "number", "The lens in millimetres on film 36 mm wide and 24 mm high, 10 to 138, instead of fov.", False),
        Param("projection", "string", "perspective or orthographic.", False, 12),
        Param("roll", "number", "How far the picture is turned on the screen, -180 to 180 degrees, clockwise when positive; 0 is level. Not with up.", False),
        Param("axes", "string", "ldraw for LDraw's axes, -Y up (the default), or scene for the window's axes, +Y up, as a pointer ray is given.", False, 8),
    ),
    kind="view",
)
def set_camera(doc, position=None, focus=None, up=None, fov=None, lens=None, projection=None, roll=None, axes=None) -> dict:
    space = (axes or "ldraw").strip().lower()
    if space not in ("ldraw", "scene"):
        raise CommandError("axes is ldraw or scene, not %s." % axes)
    turn = camera.ldraw if space == "scene" else (lambda v: v)
    cam, _ = current(doc)
    if roll is not None or up is None and position is None and focus is None:
        return put(doc, shaped(cam, position, focus, up, fov, lens, projection, roll, axes))
    position = cam["position"] if position is None else _made(turn, position)
    focus = cam["focus"] if focus is None else _made(turn, focus)
    fov = cam["fov"] if fov is None and lens is None else _fov(fov, lens)
    projection = cam["projection"] if projection is None else projection
    if up is None:
        try:
            return put(doc, camera.make(position, focus, (0.0, -1.0, 0.0), fov, projection, cam.get("aspect")))
        except camera.CameraProblem:
            up = cam["up"]
    else:
        up = _made(turn, up)
    return put(doc, _made(camera.make, position, focus, up, fov, projection, cam.get("aspect")))


@command(
    "camera.view",
    "Preset View",
    "Look at the parts drawn in the step shown from the corner, the front, back, left, right, top or bottom, fitted to them; the corner view looks down at the front left corner.",
    params=(Param("name", "string", "corner, front, back, left, right, top or bottom.", True, 12),),
    kind="view",
)
def view(doc, name: str) -> dict:
    chosen = str(name).strip().lower()
    if chosen not in camera.VIEWS:
        raise CommandError("name is one of %s." % ", ".join(camera.VIEWS))
    cam, stored = current(doc)
    low, high = box_of(doc)
    return put(doc, _made(camera.aimed, chosen, low, high, cam if stored else None))


@command(
    "camera.fit",
    "Fit",
    "Move the camera nearer or farther, keeping its direction, until the parts drawn in the step shown, or the selection, fill the view; an empty model frames a 32 by 32 stud plate at the origin.",
    params=(Param("what", "string", "all for every part drawn (the default), or selection.", False, 12),),
    kind="view",
)
def fit(doc, what=None) -> dict:
    chosen = (what or "all").strip().lower()
    if chosen not in ("all", "selection"):
        raise CommandError("what is all or selection, not %s." % what)
    ids = None
    if chosen == "selection":
        ids = set(doc.selection())
        if not ids:
            raise CommandError("selection: nothing is selected, so there is nothing to fit to.")
    cam, _ = current(doc)
    low, high = box_of(doc, ids)
    return put(doc, _made(camera.refit, cam, low, high))


@command(
    "camera.orbit",
    "Orbit",
    "Turn the camera about its focus point: yaw about the up axis, pitch over the top or under; the camera never turns past looking straight down or straight up.",
    params=(
        Param("yaw", "number", "Degrees about the up axis; positive turns the camera to the right round the model.", False),
        Param("pitch", "number", "Degrees up or down; positive raises the camera so it looks down more.", False),
    ),
    kind="view",
)
def orbit(doc, yaw=None, pitch=None) -> dict:
    a = _within(yaw, "yaw", -TURN_MAX, TURN_MAX)
    b = _within(pitch, "pitch", -TURN_MAX, TURN_MAX)
    cam, _ = current(doc)
    return put(doc, _made(camera.orbit, cam, a, b))


@command(
    "camera.zoom",
    "Zoom",
    "Move the camera along its line of sight towards or away from the focus point by a factor; it stops 4 LDU short of the focus point.",
    params=(Param("factor", "number", "0.01 to 100: 2 halves the distance to the focus point, 0.5 doubles it."),),
    kind="view",
)
def zoom(doc, factor: float) -> dict:
    k = _within(factor, "factor", 0.01, 100.0)
    if k == 0:
        raise CommandError("factor is 0.01 to 100, not 0.")
    cam, _ = current(doc)
    return put(doc, _made(camera.zoom, cam, k))


@command(
    "camera.pan",
    "Pan",
    "Slide the camera and its focus point together across the screen, in LDU.",
    params=(
        Param("right", "number", "LDU to the right on the screen; negative goes left.", False),
        Param("up", "number", "LDU up on the screen; negative goes down.", False),
    ),
    kind="view",
)
def pan(doc, right=None, up=None) -> dict:
    a = _within(right, "right", -SHIFT_MAX, SHIFT_MAX)
    b = _within(up, "up", -SHIFT_MAX, SHIFT_MAX)
    cam, _ = current(doc)
    return put(doc, _made(camera.pan, cam, a, b))


@command(
    "camera.projection",
    "Projection",
    "Draw the view in perspective, where far parts look smaller, or orthographic, where every part keeps its size.",
    params=(Param("projection", "string", "perspective or orthographic.", True, 12),),
    kind="view",
)
def projection(doc, projection: str) -> dict:
    cam, _ = current(doc)
    return put(doc, _made(camera.make, cam["position"], cam["focus"], cam["up"], cam["fov"], projection, cam.get("aspect")))
