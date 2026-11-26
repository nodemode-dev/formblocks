from app.cmd import args
from app.cmd.registry import CommandError, Param, command
from app.doc import transform, views
from app.doc.model import PLACE, SUB, key_of, new_placement, new_submodel

GRID = 20.0


def _origin(points: list) -> list[float]:
    middle = transform.centre(points)
    return transform.vec([round(middle[0] / GRID) * GRID, max(p[1] for p in points), round(middle[2] / GRID) * GRID])


@command(
    "submodel.create",
    "Pack",
    "Pack placements of one submodel into a new submodel and put one use of it in their place.",
    params=(args.ids_param(), Param("name", "string", "The new submodel's name; .ldr is added when it has no extension.", True, args.NAME_MAX)),
)
def create(doc, name: str, ids: list | None = None) -> dict:
    m = doc.model
    chosen = args.ids(doc, ids)
    parent = args.one_submodel(doc, chosen)
    block = args.submodel_name(doc, name)
    inner = key_of(block)
    origin = _origin([m.placement(pid)["position"] for pid in chosen])
    order = sorted(chosen, key=lambda pid: m.where(pid)[1:])
    by_step: dict[int, list[str]] = {}
    for pid in order:
        by_step.setdefault(m.where(pid)[1], []).append(pid)
    sub = new_submodel(block, block.rsplit(".", 1)[0])
    sub["steps"] = [{"name": None, "closed": False, "items": list(group)} for _, group in sorted(by_step.items())]
    first = order[0]
    use = m.new_id()
    m.put(PLACE + use, new_placement(block, 16, origin))
    moving = set(chosen)
    steps = m.edit_submodel(parent)["steps"]
    for step in steps:
        step["items"] = [use if item == first else item for item in step["items"] if not isinstance(item, str) or item not in moving or item == first]
    for pid in chosen:
        p = dict(m.placement(pid))
        p["position"] = transform.sub(p["position"], origin)
        m.put(PLACE + pid, p)
    m.put(SUB + inner, sub)
    m.add_block(inner)
    if parent == doc.editing:
        doc.view["selection"] = [use]
    doc.label = "Pack %s into %s" % (args.count(len(chosen)), block)
    return {"submodel": views.submodel_json(m, inner), "use": views.placement_json(m, use)}


@command(
    "submodel.dissolve",
    "Unpack",
    "Put a use's parts back into its parent at the same places, in the use's step; the submodel goes when its last use is unpacked.",
    params=(Param("id", "string", "The use of a submodel to unpack, such as p12; the one selected use when left out.", False, 40),),
)
def dissolve(doc, id: str | None = None) -> dict:
    m = doc.model
    if id is None:
        chosen = doc.selection()
        if len(chosen) != 1:
            raise CommandError("id: give the use to unpack, or select exactly one use.")
        id = chosen[0]
    use = args.placement(doc, id)
    inner = m.find(use["part"])
    if inner is None:
        raise CommandError("id: %s is a part, not a use of a submodel." % id)
    parent, step, at = m.where(id)
    last = len(m.uses(inner)) == 1
    made: list[str] = []
    for pid in m.ids(inner):
        q = m.placement(pid)
        p = dict(q)
        p["rotation"] = transform.mat_mul(use["rotation"], q["rotation"])
        p["position"] = transform.add(transform.mat_vec(use["rotation"], q["position"]), use["position"])
        if q["colour"] == 16:
            p["colour"] = use["colour"]
        if last:
            m.put(PLACE + pid, p)
            made.append(pid)
        else:
            made.append(m.new_id())
            m.put(PLACE + made[-1], p)
    items = m.edit_submodel(parent)["steps"][step]["items"]
    items[at : at + 1] = made
    m.remove(PLACE + id)
    if last:
        m.drop_block(inner)
    m.reindex()
    if parent == doc.editing:
        doc.view["selection"] = list(made)
    doc.label = "Unpack %s" % use["part"]
    return {"placements": [views.placement_json(m, pid) for pid in made], "removedSubmodel": use["part"] if last else None}
