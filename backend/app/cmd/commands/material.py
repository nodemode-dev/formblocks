from app.cmd import args
from app.cmd.registry import CommandError, Param, command
from app.doc import surface, views
from app.services import materials

LIST_MAX = 200


@command(
    "material.list",
    "Materials",
    "Find surface materials by words, such as oak floor or rusty metal, among 2,978 presets on 24 shelves and the person's own: each with its id, name, a line about it, its shelf and its average colour. Without words or shelf, the shelves alone.",
    params=(
        Param("words", "string", "What to look for; every word has to be in the name, the line about it or the shelf.", False, 120),
        Param("shelf", "string", "Only this shelf.", False, 60),
        Param("offset", "integer", "How many to leave out at the beginning.", False),
        Param("limit", "integer", "How many to answer, 1 to 200; 40 when left out.", False),
    ),
    read_only=True,
)
def find(doc, words: str = "", shelf: str = "", offset: int = 0, limit: int = 40) -> dict:
    if not 1 <= limit <= LIST_MAX or offset < 0:
        raise CommandError("limit is 1 to %d and offset is 0 or more." % LIST_MAX)
    if not words.strip() and not shelf.strip():
        return {"shelves": materials.shelves(), "found": len(materials.presets())}
    rows, found = materials.find(words, shelf, offset, limit)
    return {"materials": rows, "found": found}


@command(
    "material.put",
    "Put a Material On",
    "Make placements of a surface material from material.list, such as oak, brick or brushed copper, in place of plain plastic. It lies on the part in the part's own axes, so it stays with the part when it moves."
    " Only what is given changes on a part that has a material already. Faces with a printed colour of their own keep it. It reaches the parts inside a use of a submodel that have none of their own. The colour of the part stays kept. One undo step.",
    params=(
        args.ids_param(),
        Param("material", "string", "The material's id, such as form/basket_parquet_oak. Needed on a part that has none.", False, 90),
        Param("size", "number", "How far one tile of it reaches, in LDU; 80, four studs, at first.", False),
        Param("tint", "number", "How much of the part's own colour is in it, 0 to 100 percent; 0 at first.", False),
        Param("depth", "number", "How deep its relief looks, 0 to 300 percent; 100 at first.", False),
    ),
)
def put(doc, ids: list | None = None, material: str | None = None, size: float | None = None, tint: float | None = None, depth: float | None = None) -> dict:
    chosen = args.ids(doc, ids)
    given = {k: v for k, v in (("id", material), ("size", size), ("tint", tint), ("depth", depth)) if v is not None}
    if not given:
        raise CommandError("Give a material, or a size, tint or depth to change.")
    made, changed = {}, []
    for pid in chosen:
        was = args.placement(doc, pid).get("material")
        if was is None and material is None:
            raise CommandError("material: %s has no material yet, so say which one." % pid)
        try:
            made[pid] = materials.cleaned({**(was or {}), **given})
        except surface.SurfaceProblem as err:
            raise CommandError(str(err)) from None
    for pid, value in made.items():
        if args.placement(doc, pid).get("material") != value:
            doc.model.edit_placement(pid)["material"] = value
            changed.append(pid)
    first = next(iter(made.values()))
    doc.label = "%s on %s" % (materials.name_of(first["id"]), args.count(len(chosen)))
    return {"placements": [views.placement_json(doc.model, pid) for pid in chosen], "changed": changed}


@command("material.clear", "Take a Material Off", "Give placements their plain colour back. One undo step.", params=(args.ids_param(),))
def clear(doc, ids: list | None = None) -> dict:
    chosen = args.ids(doc, ids)
    changed = [pid for pid in chosen if args.placement(doc, pid).get("material")]
    for pid in changed:
        doc.model.edit_placement(pid).pop("material", None)
    doc.label = "Take the material off %s" % args.count(len(chosen))
    return {"placements": [views.placement_json(doc.model, pid) for pid in chosen], "changed": changed}
