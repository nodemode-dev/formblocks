from app.cmd.commands.camera import current, put
from app.cmd.registry import CommandError, Param, command
from app.doc import camera

NAME = Param("name", "string", "The saved view's name, compared without regard to capitals.", True, camera.NAME_MAX)


def _listed(views: list[dict]) -> list[dict]:
    return [{"place": i + 1, "name": v["name"], "projection": v["projection"], "fov": v["fov"], "position": v["position"], "focus": v["focus"], "up": v["up"]} for i, v in enumerate(views)]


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


@command("views.list", "Saved Views", "List the model's saved views in their order, each with its name and its camera in LDraw axes.", read_only=True)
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
        views[at] = kept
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
