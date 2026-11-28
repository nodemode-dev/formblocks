from app.cmd import args
from app.cmd.commands.step import _steps
from app.cmd.registry import CommandError, Param, command


def _close(steps: list, last_closed: bool) -> None:
    for s in steps[:-1]:
        s["closed"] = True
    steps[-1]["closed"] = last_closed


@command(
    "step.reorder",
    "Move Step",
    "Move a step with everything in it to another place in its submodel's order; the steps between close up and are numbered again. The step shown stays the same step.",
    params=(
        Param("step", "integer", "The step to move, from 1.", True),
        Param("to", "integer", "The number it gets, from 1.", True),
        args.submodel_param(),
    ),
)
def reorder(doc, step: int, to: int, submodel: str | None = None) -> dict:
    key = args.submodel(doc, submodel)
    index = args.step_number(doc, key, step) - 1
    target = args.step_number(doc, key, to, field="to") - 1
    if index == target:
        raise CommandError("to: step %d is already number %d; nothing moved." % (step, to))
    steps = doc.model.edit_submodel(key)["steps"]
    shown = doc.view["shown"].get(key)
    held = steps[shown - 1] if shown is not None and 1 <= shown <= len(steps) else None
    last_closed = steps[-1]["closed"]
    steps.insert(target, steps.pop(index))
    _close(steps, last_closed)
    doc.model.reindex()
    if held is not None:
        doc.view["shown"][key] = next(i for i, s in enumerate(steps) if s is held) + 1
    doc.label = "Move step %d to %d" % (step, to)
    return _steps(doc, key)


@command(
    "step.move_to_new",
    "Move to New Step",
    "Put placements of one submodel into a new step right after the step shown, and show it.",
    params=(args.ids_param(),),
)
def move_to_new(doc, ids: list | None = None) -> dict:
    chosen = args.ids(doc, ids)
    key = args.one_submodel(doc, chosen)
    steps = doc.model.edit_submodel(key)["steps"]
    index = min(doc.shown(key), len(steps))
    last_closed = steps[-1]["closed"]
    moving = set(chosen)
    for s in steps:
        s["items"] = [item for item in s["items"] if not isinstance(item, str) or item not in moving]
    steps.insert(index, {"name": None, "closed": True, "items": list(chosen)})
    _close(steps, last_closed)
    doc.model.reindex()
    doc.view["shown"][key] = index + 1
    doc.label = "Move %s to a new step %d" % (args.count(len(chosen)), index + 1)
    return _steps(doc, key)
