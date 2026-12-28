from app.cmd import args
from app.cmd.registry import command


def _set(doc, chosen: list[str], on: bool) -> list[str]:
    changed = [pid for pid in chosen if bool(args.placement(doc, pid).get("frozen")) != on]
    for pid in changed:
        placement = doc.model.edit_placement(pid)
        if on:
            placement["frozen"] = True
        else:
            placement.pop("frozen", None)
    return changed


@command(
    "part.freeze",
    "Freeze",
    "Freeze placements: they stay in view in a colour of their own and parts still join them, but a click, a box or a selection goes past them, so what stands before or behind them can be worked on alone. The project file remembers it. One undo step.",
    params=(args.ids_param(),),
)
def freeze(doc, ids: list | None = None) -> dict:
    changed = _set(doc, args.ids(doc, ids), True)
    doc.label = "Freeze %s" % args.count(len(changed))
    return {"frozen": changed}


@command(
    "part.unfreeze",
    "Unfreeze",
    "Let frozen placements be selected again; every frozen placement in the model when no ids are given (Unfreeze all). One undo step.",
    params=(args.ids_param("Placement ids such as p12; every frozen placement when left out."),),
)
def unfreeze(doc, ids: list | None = None) -> dict:
    chosen = args.ids(doc, ids) if ids else [pid for pid in doc.model.all_ids() if doc.model.placement(pid).get("frozen")]
    changed = _set(doc, chosen, False)
    doc.label = "Unfreeze %s" % args.count(len(changed))
    return {"unfrozen": changed}


@command(
    "part.frozen",
    "Frozen Parts",
    "List every frozen placement of the whole model, each with its id, part, colour and submodel, and how many there are.",
    read_only=True,
)
def frozen(doc) -> dict:
    out = []
    for key in doc.model.keys():
        name = doc.model.name_of(key)
        for pid in doc.model.ids(key):
            p = doc.model.placement(pid)
            if p.get("frozen"):
                out.append({"id": pid, "part": p["part"], "colour": p["colour"], "submodel": name})
    return {"count": len(out), "placements": out}
