from app.cmd import args
from app.cmd.registry import CommandError, Param, command
from app.doc import views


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
    return _steps(doc, key)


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
    "Move placements of one submodel into another of its steps; one past the last step starts a new step at the end.",
    params=(args.ids_param(), Param("step", "integer", "The step to move them into, from 1.", True)),
)
def move_parts(doc, step: int, ids: list | None = None) -> dict:
    chosen = args.ids(doc, ids)
    key = args.one_submodel(doc, chosen)
    index = args.step_number(doc, key, step, new=True) - 1
    steps = doc.model.edit_submodel(key)["steps"]
    if index == len(steps):
        steps[-1]["closed"] = True
        steps.append({"name": None, "closed": False, "items": []})
    moving = set(chosen)
    for s in steps:
        s["items"] = [item for item in s["items"] if not isinstance(item, str) or item not in moving]
    steps[index]["items"].extend(chosen)
    doc.model.reindex()
    doc.label = "Move %s to step %d" % (args.count(len(chosen)), step)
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
