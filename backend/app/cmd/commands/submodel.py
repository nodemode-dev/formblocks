from app.cmd import args
from app.cmd.registry import CommandError, Param, command
from app.doc import animations, manual_layout, transform, views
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
    inside = [item for each in m.submodel(inner)["steps"] for item in each["items"]]
    if any(not isinstance(item, str) and item["line"].split()[:1] in (["2"], ["3"], ["4"], ["5"]) for item in inside):
        raise CommandError("id: %s holds shapes of its own, which Unpack cannot move yet, so it was left as it is." % m.name_of(inner))
    made: list[str] = []
    moved: list = []
    for pid in inside:
        if not isinstance(pid, str):
            moved.append(dict(pid))
            continue
        q = m.placement(pid)
        p = dict(q)
        p["rotation"] = transform.mat_mul(use["rotation"], q["rotation"])
        p["position"] = transform.add(transform.mat_vec(use["rotation"], q["position"]), use["position"])
        if q["colour"] == 16:
            p["colour"] = use["colour"]
        if use.get("glow", 0) > q.get("glow", 0):
            p["glow"], p["glow_colour"] = use["glow"], use.get("glow_colour", "")
        if use.get("material") and not q.get("material"):
            p["material"] = use["material"]
        if last:
            m.put(PLACE + pid, p)
            made.append(pid)
        else:
            made.append(m.new_id())
            m.put(PLACE + made[-1], p)
        moved.append(made[-1])
    items = m.edit_submodel(parent)["steps"][step]["items"]
    items[at : at + 1] = moved
    m.remove(PLACE + id)
    if last:
        m.drop_block(inner)
    m.reindex()
    if parent == doc.editing:
        doc.view["selection"] = list(made)
    doc.label = "Unpack %s" % use["part"]
    return {"placements": [views.placement_json(m, pid) for pid in made], "removedSubmodel": use["part"] if last else None}


def _path_to(m, target: str) -> list[str]:
    paths = {m.main: [m.main]}
    todo = [m.main]
    while todo:
        key = todo.pop(0)
        if key == target:
            return paths[key]
        for pid in m.ids(key):
            inner = m.find(m.placement(pid)["part"])
            if inner is not None and inner not in paths:
                paths[inner] = paths[key] + [inner]
                todo.append(inner)
    return [m.main, target]


def _where(doc) -> dict:
    return {"editing": [doc.model.name_of(k) for k in doc.view["editing"]], "submodel": doc.model.name_of(doc.editing), "step": doc.step}


@command(
    "submodel.enter",
    "Edit in Place",
    "Edit a submodel in place, by one of its uses in the submodel being edited or by its name; new parts, steps and the selection then act inside it.",
    params=(
        Param("id", "string", "A use of the submodel, such as p12.", False, 40),
        Param("name", "string", "The submodel's name, when no use is given.", False, args.NAME_MAX),
    ),
    kind="view",
)
def enter(doc, id: str | None = None, name: str | None = None) -> dict:
    m = doc.model
    if id is None and name is None:
        chosen = doc.selection()
        if len(chosen) != 1:
            raise CommandError("id: give a use or a name, or select exactly one use.")
        id = chosen[0]
    if id is not None:
        use = args.placement(doc, id)
        inner = m.find(use["part"])
        if inner is None:
            raise CommandError("id: %s is a part, not a use of a submodel." % id)
        if m.where(id)[0] != doc.editing:
            raise CommandError("id: %s is not in %s, the submodel being edited." % (id, m.name_of(doc.editing)))
        doc.view["editing"] = doc.view["editing"] + [inner]
    else:
        doc.view["editing"] = _path_to(m, args.submodel(doc, name, "name"))
    doc.view["selection"] = []
    return _where(doc)


@command("submodel.leave", "Leave Submodel", "Stop editing the submodel and go back to the one above it.", kind="view")
def leave(doc) -> dict:
    if len(doc.view["editing"]) < 2:
        raise CommandError("The main model is being edited; there is no submodel to leave.")
    doc.view["editing"] = doc.view["editing"][:-1]
    doc.view["selection"] = []
    return _where(doc)


@command(
    "submodel.rename",
    "Rename Submodel",
    "Rename a submodel and every use of it; its Name: line follows.",
    params=(
        Param("name", "string", "The submodel's current name.", True, args.NAME_MAX),
        Param("new_name", "string", "The new name; .ldr is added when it has no extension.", True, args.NAME_MAX),
    ),
)
def rename(doc, name: str, new_name: str) -> dict:
    m = doc.model
    old = args.submodel(doc, name, "name")
    old_name = m.name_of(old)
    wanted = new_name.strip()
    block = wanted if "." in wanted else wanted + ".ldr"
    if key_of(block) != old or not wanted:
        block = args.submodel_name(doc, new_name, "new_name")
    new = key_of(block)
    sub = dict(m.submodel(old))
    sub["name"] = block
    sub["header"] = ["0 Name: %s" % block if isinstance(h, str) and h.startswith("0 Name:") and key_of(h[7:]) == old else h for h in sub["header"]]
    m.remove(SUB + old)
    m.put(SUB + new, sub)
    meta = m.writable("meta")
    meta["blocks"] = [{"model": new} if b.get("model") == old else b for b in meta["blocks"]]
    if meta["main"] == old:
        meta["main"] = new
    for pid in m.all_ids():
        if key_of(m.placement(pid)["part"]) == old:
            m.edit_placement(pid)["part"] = block
    m.reindex()
    manual_layout.rename(m, old, new)
    animations.rename(m, old, new)
    doc.view["editing"] = [new if k == old else k for k in doc.view["editing"]]
    if old in doc.view["shown"]:
        doc.view["shown"][new] = doc.view["shown"].pop(old)
    doc.label = "Rename %s to %s" % (old_name, block)
    return {"submodel": views.submodel_json(m, new, placements=False), "uses": len(m.uses(new))}


@command(
    "submodel.delete",
    "Delete Submodel",
    "Delete a submodel that is not the main model; one that still has uses is kept unless with_uses is true, which deletes the uses too.",
    params=(
        Param("name", "string", "The submodel's name.", True, args.NAME_MAX),
        Param("with_uses", "boolean", "Also delete every use of it; without it a submodel with uses is refused.", False),
    ),
)
def delete(doc, name: str, with_uses: bool | None = None) -> dict:
    m = doc.model
    key = args.submodel(doc, name, "name")
    if key == m.main:
        raise CommandError("name: %s is the main model, which cannot be deleted." % m.name_of(key))
    uses = m.uses(key)
    if uses and not with_uses:
        raise CommandError("with_uses: %s has %s; pass with_uses true to delete them with it." % (m.name_of(key), args.count(len(uses), "use")))
    for pid in uses:
        m.take_out(pid)
    for pid in m.ids(key):
        m.remove(PLACE + pid)
    block = m.name_of(key)
    m.drop_block(key)
    m.reindex()
    doc.label = "Delete %s" % block
    return {"removed": block, "uses": uses}


@command(
    "submodel.independent",
    "Make Independent",
    "Copy the submodel of one use under a new name for that use alone, so it can be changed without touching the other uses.",
    params=(
        Param("id", "string", "The use, such as p12.", True, 40),
        Param("new_name", "string", "The copy's name; the submodel's name with the next free number when left out.", False, args.NAME_MAX),
    ),
)
def independent(doc, id: str, new_name: str | None = None) -> dict:
    m = doc.model
    use = args.placement(doc, id)
    inner = m.find(use["part"])
    if inner is None:
        raise CommandError("id: %s is a part, not a use of a submodel." % id)
    source = m.submodel(inner)
    block = args.submodel_name(doc, new_name, "new_name") if new_name is not None else args.free_name(doc, source["name"])
    copy = {"name": block, "trailer": list(source["trailer"]), "steps": []}
    copy["header"] = ["0 Name: %s" % block if isinstance(h, str) and h.startswith("0 Name:") else h for h in source["header"]]
    twins: dict[str, str] = {}
    for step in source["steps"]:
        items = []
        for item in step["items"]:
            if isinstance(item, str):
                twin = m.new_id()
                m.put(PLACE + twin, dict(m.placement(item)))
                twins[item] = item = twin
            items.append(item)
        camera = step.get("camera")
        copy["steps"].append({"name": step["name"], "closed": step["closed"], "items": items} | ({"camera": dict(camera)} if isinstance(camera, dict) else {}))
    m.put(SUB + key_of(block), copy)
    m.add_block(key_of(block), after=inner)
    layout = manual_layout.stored(m, inner)
    if layout is not None:
        manual_layout.put(m, key_of(block), manual_layout.copied(layout, twins, {}))
    m.edit_placement(id)["part"] = block
    doc.label = "Make %s independent as %s" % (id, block)
    return {"submodel": views.submodel_json(m, key_of(block)), "use": views.placement_json(m, id)}


@command("submodel.list", "Submodels", "Read every submodel of the model with its title, step count, placement count and uses; a submodel with no uses is unused.", kind="read")
def list_submodels(doc) -> dict:
    m = doc.model
    counts = views.use_counts(m)
    rows = []
    for key in m.keys():
        sub = m.submodel(key)
        rows.append({"name": sub["name"], "title": views.title_of(sub), "main": key == m.main, "steps": m.step_count(key), "placements": len(m.ids(key)), "uses": counts.get(key, 0), "unused": key != m.main and not counts.get(key)})
    return {"submodels": rows} | _where(doc)
