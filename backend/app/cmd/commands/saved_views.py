from app.cmd import aiming, args
from app.cmd.commands.camera import current, put, shaped
from app.cmd.registry import CommandError, Param, command
from app.doc import camera
from app.doc.lights import free_name

NAME = Param("name", "string", "The saved view's name, compared without regard to capitals.", True, camera.NAME_MAX)
CAMERA = Param("name", "string", "The camera's name, compared without regard to capitals; every saved view is a camera.", True, camera.NAME_MAX)
CAMERA_FIELDS = (
    args.vector_param("position", "Where the camera stands, in LDU.", False),
    args.vector_param("focus", "The point it looks at, in LDU.", False),
    args.vector_param("up", "The direction that is up on the screen; not with roll.", False),
    Param("fov", "number", "The field of view from top to bottom of the picture, 10 to 100 degrees; not with lens.", False),
    Param("lens", "number", "The lens in millimetres on film 36 mm wide and 24 mm high, 10 to 138: 24 is wide, 50 is natural, 100 brings far things close; not with fov.", False),
    Param("projection", "string", "perspective or orthographic.", False, 12),
    Param("roll", "number", "How far the picture is turned on the screen, -180 to 180 degrees, clockwise when positive; 0 is level.", False),
    Param("aperture", "number", "The lens opening as an f-number for Render Image, 0.7 to 128: smaller blurs more in front of and behind the focus; 0 keeps everything sharp.", False),
    Param("focus_distance", "number", "How far from the camera things are sharp, in LDU, 4 to 200000; 0 for the point it looks at.", False),
    Param("aspect", "string", "The picture's shape: free, 16:9, 9:16, 1:1, 4:3 or page.", False, 8),
    aiming.axes_param(),
)


def _listed(views: list[dict]) -> list[dict]:
    return [{"place": i + 1} | camera.view_answer(v) for i, v in enumerate(views)]


def _at(views: list[dict], name: str) -> int:
    at = camera.find(views, name)
    if at < 0:
        known = ", ".join(v["name"] for v in views) or "none yet"
        raise CommandError("name: there is no saved view called %s; the saved views are %s." % (" ".join(str(name).split()), known))
    return at


def _name(text: str, field: str) -> str:
    try:
        return camera.clean_name(text, field)
    except camera.CameraProblem as err:
        raise CommandError(str(err)) from None


def _kept(cam: dict, name: str) -> dict:
    return {"name": name} | {k: cam[k] for k in ("projection", "fov", "position", "focus", "up")}


@command("views.list", "Saved Views", "List the model's saved views, which are its cameras, in their order, each with its name and its camera in LDraw axes; cameras.list answers the window's axes as well.", read_only=True)
def list_views(doc) -> dict:
    views = camera.views_of(doc.model)
    return {"views": _listed(views), "count": len(views), "most": camera.VIEWS_MAX}


@command(
    "views.save",
    "Save This View",
    "Keep the camera as it is under a name, in the project file with the model: View 1, View 2 and so on when no name is given. One undo step.",
    params=(
        Param("name", "string", "The name, 1 to %d characters; the next free View n when left out." % camera.NAME_MAX, False, camera.NAME_MAX),
        Param("replace", "boolean", "Overwrite a saved view of the same name; without it that name is refused.", False),
    ),
)
def save(doc, name=None, replace=None) -> dict:
    views = camera.views_of(doc.model)
    chosen = camera.next_name(views) if name is None or not str(name).strip() else _name(name, "name")
    at = camera.find(views, chosen)
    if at >= 0 and not replace:
        raise CommandError("name: a saved view is already called %s; give another name, or replace true to overwrite it." % views[at]["name"])
    if at < 0 and len(views) >= camera.VIEWS_MAX:
        raise CommandError("A model holds at most %d saved views; delete one first." % camera.VIEWS_MAX)
    cam, _ = current(doc)
    kept = _kept(cam, chosen)
    if at >= 0:
        views[at] = camera.with_extras(kept, {k: views[at][k] for k in camera.MORE if k in views[at]})
    else:
        views.append(kept)
    camera.set_views(doc.model, views)
    doc.label = "Save view %s" % chosen
    return {"saved": chosen, "place": (at if at >= 0 else len(views) - 1) + 1, "views": _listed(views)}


@command("views.goto", "Go to Saved View", "Move the camera to a saved view; the window slides to it. Changes only the view.", params=(NAME,), kind="view")
def goto(doc, name: str) -> dict:
    views = camera.views_of(doc.model)
    view = views[_at(views, name)]
    cam, _ = current(doc)
    try:
        made = camera.make(view["position"], view["focus"], view["up"], view["fov"], view["projection"], cam.get("aspect"))
    except camera.CameraProblem as err:
        raise CommandError(str(err)) from None
    return put(doc, made) | {"view": view["name"]}


@command(
    "views.rename",
    "Rename Saved View",
    "Give a saved view a new name. One undo step.",
    params=(NAME, Param("to", "string", "The new name, 1 to %d characters." % camera.NAME_MAX, True, camera.NAME_MAX)),
)
def rename(doc, name: str, to: str) -> dict:
    views = camera.views_of(doc.model)
    at = _at(views, name)
    new = _name(to, "to")
    other = camera.find(views, new)
    if other >= 0 and other != at:
        raise CommandError("to: a saved view is already called %s." % views[other]["name"])
    old = views[at]["name"]
    if old == new:
        return {"renamed": old, "to": new, "views": _listed(views)}
    views[at] = views[at] | {"name": new}
    camera.set_views(doc.model, views)
    doc.label = "Rename view %s to %s" % (old, new)
    return {"renamed": old, "to": new, "views": _listed(views)}


@command("views.delete", "Delete Saved View", "Remove a saved view from the model. One undo step.", params=(NAME,))
def delete(doc, name: str) -> dict:
    views = camera.views_of(doc.model)
    gone = views.pop(_at(views, name))
    camera.set_views(doc.model, views)
    doc.label = "Delete view %s" % gone["name"]
    return {"deleted": gone["name"], "views": _listed(views)}


@command(
    "views.move",
    "Move Saved View",
    "Put a saved view at another place in the list, counted from 1. One undo step.",
    params=(NAME, Param("to", "integer", "The place it moves to, from 1 to the number of saved views.")),
)
def move(doc, name: str, to: int) -> dict:
    views = camera.views_of(doc.model)
    at = _at(views, name)
    if not 1 <= to <= len(views):
        raise CommandError("to is 1 to %d, the places of the saved views, not %d." % (len(views), to))
    if at == to - 1:
        return {"moved": views[at]["name"], "place": to, "views": _listed(views)}
    view = views.pop(at)
    views.insert(to - 1, view)
    camera.set_views(doc.model, views)
    doc.label = "Move view %s to place %d" % (view["name"], to)
    return {"moved": view["name"], "place": to, "views": _listed(views)}


def _extras(view: dict, given: dict) -> dict:
    asked = {"aperture": given.pop("aperture", None), "focus_distance": given.pop("focus_distance", None), "shape": given.pop("aspect", None)}
    try:
        return camera.with_extras(view, asked)
    except camera.CameraProblem as err:
        raise CommandError(str(err)) from None


def _unused(views: list[dict], text: str, field: str, at: int = -1) -> str:
    name = _name(text, field)
    if camera.find(views, name) not in (-1, at):
        raise CommandError("%s: a camera is already called %s." % (field, name))
    return name


def _room(views: list[dict]) -> None:
    if len(views) >= camera.VIEWS_MAX:
        raise CommandError("A model holds at most %d cameras; delete one first." % camera.VIEWS_MAX)


def _changed(doc, views: list[dict], at: int, made: dict, label: str) -> dict:
    if made != views[at]:
        views[at] = made
        camera.set_views(doc.model, views)
        doc.label = label % made["name"]
    return {"camera": camera.view_answer(made), "place": at + 1}


def _added(doc, views: list[dict], made: dict, label: str) -> dict:
    camera.set_views(doc.model, views + [made])
    doc.label = label
    return {"camera": camera.view_answer(made), "place": len(views) + 1, "cameras": len(views) + 1}


@command("cameras.list", "Cameras", "List the model's cameras, which are its saved views: place, name, projection, field of view and lens, position, focus, up and roll, aperture, focus distance and picture shape, in LDraw axes and in the window's axes.", read_only=True)
def list_cameras(doc) -> dict:
    views = camera.views_of(doc.model)
    return {"cameras": _listed(views), "count": len(views), "most": camera.VIEWS_MAX}


@command(
    "cameras.add",
    "Add Camera",
    "Add a camera to the model: a copy of the view as it is now, changed by what is given. It is a saved view as well, so views.goto looks through it, views.move orders it and views.delete removes it. One undo step.",
    params=(Param("name", "string", "The camera's name; the next free Camera n when left out.", False, camera.NAME_MAX), *CAMERA_FIELDS),
)
def add_camera(doc, name=None, **given) -> dict:
    views = camera.views_of(doc.model)
    chosen = camera.next_name(views, "Camera") if name is None or not str(name).strip() else _unused(views, name, "name")
    _room(views)
    extras = {k: given.pop(k, None) for k in ("aperture", "focus_distance", "aspect")}
    cam, _ = current(doc)
    made = _extras(_kept(shaped(cam, **given), chosen), extras)
    return _added(doc, views, made, "Add camera %s" % chosen)


@command(
    "cameras.set",
    "Change Camera",
    "Change a camera of the model; only what is given changes, so position alone moves it and keeps what it looks at. The view itself does not move. One undo step.",
    params=(CAMERA, Param("rename", "string", "A new name.", False, camera.NAME_MAX), *CAMERA_FIELDS),
)
def set_one(doc, name: str, rename=None, **given) -> dict:
    views = camera.views_of(doc.model)
    at = _at(views, name)
    new = views[at]["name"] if rename is None else _unused(views, rename, "rename", at)
    held = _extras(views[at], given)
    made = {k: v for k, v in held.items() if k in camera.MORE} | _kept(shaped(held, **given), new)
    return _changed(doc, views, at, made, "Change camera %s")


@command("cameras.aim", "Aim Camera", "Turn a camera of the model to look at a part, at the middle of the selection, or at a place; it stays where it stands and keeps its roll. One undo step.", params=(CAMERA, *aiming.aim_params("the camera looks")))
def aim_camera(doc, name: str, part=None, point=None, selection=None, axes=None) -> dict:
    views = camera.views_of(doc.model)
    at = _at(views, name)
    focus, what = aiming.aimed_at(doc, part, point, selection, axes)
    made = views[at] | _kept(shaped(views[at], focus=focus), views[at]["name"])
    return _changed(doc, views, at, made, "Aim camera %s") | {"aimed": what}


@command(
    "cameras.duplicate",
    "Duplicate Camera",
    "Copy a camera of the model under a new name. One undo step.",
    params=(CAMERA, Param("to", "string", "The copy's name; the first name with the next free number when left out.", False, camera.NAME_MAX)),
)
def duplicate_camera(doc, name: str, to=None) -> dict:
    views = camera.views_of(doc.model)
    first = views[_at(views, name)]
    _room(views)
    new = free_name(views, first["name"]) if to is None else _unused(views, to, "to")
    return _added(doc, views, first | {"name": new}, "Duplicate camera %s" % first["name"])
