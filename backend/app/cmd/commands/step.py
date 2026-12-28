from app.cmd import args
from app.cmd.commands.camera import current, put
from app.cmd.registry import CommandError, Param, command
from app.doc import camera, views


def _steps(doc, key: str) -> dict:
    sub = views.submodel_json(doc.model, key, placements=False)
    return {"submodel": sub["name"], "steps": sub["steps"], "shown": doc.shown(key)}


@command(
    "step.break_after",
    "New Step",
    "Start a new step after a placement, moving the placements after it in its step into the new step; with no id, add an empty step after the step shown and show it.",
    params=(Param("id", "string", "The placement the step ends after, such as p12.", False, 40),),
)
def break_after(doc, id: str | None = None) -> dict:
    if id is None:
        key = doc.editing
        index = doc.shown(key) - 1
        steps = doc.model.edit_submodel(key)["steps"]
        steps.insert(index + 1, {"name": None, "closed": steps[index]["closed"], "items": []})
        steps[index]["closed"] = True
        doc.view["shown"][key] = index + 2
        doc.label = "New step %d" % (index + 2)
        return _steps(doc, key)
    args.placement(doc, id)
    key, index, at = doc.model.where(id)
    steps = doc.model.edit_submodel(key)["steps"]
    step = steps[index]
    rest, step["items"] = step["items"][at + 1 :], step["items"][: at + 1]
    steps.insert(index + 1, {"name": None, "closed": step["closed"], "items": rest})
    step["closed"] = True
    doc.label = "New step after %s" % id
    return _steps(doc, key)


@command(
    "step.goto",
    "Show Step",
    "Show a step of the submodel being edited, by number or as first, previous, next or last: every placement of steps 1 to it is drawn, later ones are hidden, and new parts go into it.",
    params=(
        Param("index", "integer", "The step number, from 1; give this or to.", False),
        Param("to", "string", "first, previous, next or last, instead of a number; previous stops at the first step and next at the last.", False, 10),
    ),
    kind="view",
)
def goto(doc, index: int | None = None, to: str | None = None) -> dict:
    key = doc.editing
    if (index is None) == (to is None):
        raise CommandError("step.goto takes a step number in index or one of first, previous, next, last in to, not both or neither.")
    if to is not None:
        count = doc.model.step_count(key)
        shown = doc.shown(key)
        moves = {"first": 1, "previous": max(1, shown - 1), "next": min(count, shown + 1), "last": count}
        chosen = to.strip().lower()
        if chosen not in moves:
            raise CommandError("to is first, previous, next or last, not %s." % to)
        index = moves[chosen]
    doc.view["shown"][key] = args.step_number(doc, key, index, field="index")
    cam = doc.model.submodel(key)["steps"][doc.view["shown"][key] - 1].get("camera")
    if isinstance(cam, dict):
        held, _ = current(doc)
        put(doc, cam | {"aspect": held.get("aspect", cam.get("aspect"))})
    return _steps(doc, key) | {"camera": isinstance(cam, dict)}


@command(
    "step.camera_set",
    "Set Step Camera",
    "Give a step its own camera: the camera as it is now, or one given by position and focus in LDraw axes. Showing that step then moves the view there, in the window and for an agent, and the step's picture in a booklet uses it. Kept in the file with the step. One undo step.",
    params=(
        Param("step", "integer", "The step number, from 1; the step shown when left out.", False),
        args.submodel_param(),
        args.vector_param("position", "Where the camera is, in LDU in LDraw axes; with focus. The camera as it is now when left out.", False),
        args.vector_param("focus", "The point the camera looks at; with position.", False),
        args.vector_param("up", "Which way is up on the screen; LDraw's up (0, -1, 0) when left out.", False),
        Param("fov", "number", "The field of view in degrees, 10 to 100.", False),
        Param("projection", "string", "perspective or orthographic.", False, 20),
    ),
)
def camera_set(doc, step=None, submodel=None, position=None, focus=None, up=None, fov=None, projection=None) -> dict:
    key = args.submodel(doc, submodel)
    number = args.step_number(doc, key, step if step is not None else doc.shown(key))
    if (position is None) != (focus is None):
        raise CommandError("position and focus: give both, or neither for the camera as it is now.")
    held, _ = current(doc)
    try:
        cam = held if position is None else camera.make(position, focus, up, fov if fov is not None else held["fov"], projection or held["projection"], held.get("aspect"))
    except camera.CameraProblem as err:
        raise CommandError(str(err)) from None
    doc.model.edit_submodel(key)["steps"][number - 1]["camera"] = dict(cam)
    doc.label = "Set camera of step %d" % number
    return _steps(doc, key) | {"step": number}


@command(
    "step.camera_clear",
    "Clear Step Camera",
    "Take a step's own camera away, so showing it leaves the view where it is. One undo step.",
    params=(Param("step", "integer", "The step number, from 1; the step shown when left out.", False), args.submodel_param()),
)
def camera_clear(doc, step=None, submodel=None) -> dict:
    key = args.submodel(doc, submodel)
    number = args.step_number(doc, key, step if step is not None else doc.shown(key))
    held = doc.model.edit_submodel(key)["steps"][number - 1]
    if "camera" not in held:
        raise CommandError("step: step %d has no camera of its own." % number)
    del held["camera"]
    doc.label = "Clear camera of step %d" % number
    return _steps(doc, key) | {"step": number}


@command(
    "step.rename",
    "Rename Step",
    "Name a step, or clear its name with an empty name; the name is kept in the file as the step's first line.",
    params=(
        Param("step", "integer", "The step number, from 1.", True),
        Param("name", "string", "The step's name; empty clears it. A line break becomes a space.", True, 200),
        args.submodel_param(),
    ),
)
def rename(doc, step: int, name: str, submodel: str | None = None) -> dict:
    key = args.submodel(doc, submodel)
    index = args.step_number(doc, key, step) - 1
    clean = " ".join(name.split()) or None
    doc.model.edit_submodel(key)["steps"][index]["name"] = clean
    doc.label = "Rename step %d" % step if clean else "Clear name of step %d" % step
    return _steps(doc, key)


@command(
    "step.move_parts",
    "Move to Step",
    "Move placements of one submodel into another of its steps, or to another place in their own step; one past the last step starts a new step at the end. With before, a placement of that step, they go just before it, in the order given; without it, to the end of the step. The order of placements in a step is the building order Play Build and manuals follow. Give step, or by to move each one on or back from its own step.",
    params=(args.ids_param(), Param("step", "integer", "The step to move them into, from 1.", False), Param("before", "string", "A placement in that step to put them just before; the end of the step when left out.", False, 64), Param("by", "integer", "In place of step: 1 moves each placement one step on from its own, -1 one step back, stopping at step 1.", False)),
)
def move_parts(doc, step: int | None = None, ids: list | None = None, before: str | None = None, by: int | None = None) -> dict:
    chosen = args.ids(doc, ids)
    key = args.one_submodel(doc, chosen)
    if (step is None) == (by is None):
        raise CommandError("Give step or by, one of the two.")
    if by is not None:
        if by not in (-1, 1) or before is not None:
            raise CommandError("by is 1 or -1, and is given without before.")
        return _shift(doc, key, chosen, by)
    index = args.step_number(doc, key, step, new=True) - 1
    steps = doc.model.edit_submodel(key)["steps"]
    if before is not None and (index >= len(steps) or before not in steps[index]["items"]):
        raise CommandError("before: %s is not a placement of step %d." % (before, step))
    if before in chosen:
        raise CommandError("before: %s is one of the placements being moved." % before)
    if index == len(steps):
        steps[-1]["closed"] = True
        steps.append({"name": None, "closed": False, "items": []})
    moving = set(chosen)
    for s in steps:
        s["items"] = [item for item in s["items"] if not isinstance(item, str) or item not in moving]
    items = steps[index]["items"]
    at = items.index(before) if before is not None else len(items)
    items[at:at] = chosen
    doc.model.reindex()
    doc.label = "Move %s to step %d" % (args.count(len(chosen)), step)
    return _steps(doc, key)


def _shift(doc, key: str, chosen: list, by: int) -> dict:
    steps = doc.model.edit_submodel(key)["steps"]
    last = len(steps)
    moving = set(chosen)
    moves = [(item, max(0, i + by)) for i, s in enumerate(steps) for item in s["items"] if isinstance(item, str) and item in moving and max(0, i + by) != i]
    if any(to == last for _, to in moves):
        steps[-1]["closed"] = True
        steps.append({"name": None, "closed": False, "items": []})
    gone = {item for item, _ in moves}
    for s in steps:
        s["items"] = [item for item in s["items"] if not isinstance(item, str) or item not in gone]
    for item, to in moves:
        steps[to]["items"].append(item)
    doc.model.reindex()
    doc.label = "Move %s a step %s" % (args.count(len(chosen)), "on" if by > 0 else "back")
    return _steps(doc, key)


@command(
    "step.delete",
    "Delete Step",
    "Delete a step; its placements move to the start of the next step, or to the end of the step before when it is the last.",
    params=(Param("step", "integer", "The step number, from 1.", True), args.submodel_param()),
)
def delete(doc, step: int, submodel: str | None = None) -> dict:
    key = args.submodel(doc, submodel)
    index = args.step_number(doc, key, step) - 1
    steps = doc.model.edit_submodel(key)["steps"]
    if len(steps) == 1:
        raise CommandError("step: %s has one step, which cannot be deleted." % doc.model.name_of(key))
    gone = steps.pop(index)
    if index < len(steps):
        steps[index]["items"] = gone["items"] + steps[index]["items"]
    else:
        steps[-1]["items"].extend(gone["items"])
        steps[-1]["closed"] = gone["closed"]
    doc.model.reindex()
    shown = doc.view["shown"].get(key)
    if shown is not None and shown > index + 1:
        doc.view["shown"][key] = shown - 1
    doc.label = "Delete step %d" % step
    return _steps(doc, key)


@command("step.list", "Steps", "Read the steps of a submodel: each step's number, name and placement ids, and which step is shown.", params=(args.submodel_param(),), kind="read")
def list_steps(doc, submodel: str | None = None) -> dict:
    return _steps(doc, args.submodel(doc, submodel))
