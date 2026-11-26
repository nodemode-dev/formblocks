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
    "Show a step of the submodel being edited: every placement of steps 1 to it is drawn, and new parts go into it.",
    params=(Param("index", "integer", "The step number, from 1.", True),),
    kind="view",
)
def goto(doc, index: int) -> dict:
    key = doc.editing
    doc.view["shown"][key] = args.step_number(doc, key, index, field="index")
    return _steps(doc, key)
