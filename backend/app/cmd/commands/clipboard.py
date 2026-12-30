from app.cmd import args, fitting, placing
from app.cmd.commands.part import _check_use
from app.cmd.registry import CommandError, Param, command
from app.doc import surface, transform, views
from app.doc.model import new_placement
from app.ldraw import NextPlacement, SubfileRef, parse_text
from app.ldraw.errors import LDrawError

TEXT_MAX = 4_000_000
LINES_MAX = 20000
_held = {"text": ""}


def _lines(doc, chosen: list[str]) -> str:
    out = []
    for pid in chosen:
        p = doc.model.placement(pid)
        looks = surface.to_flag(p)
        if looks["glow"]:
            out.append(NextPlacement(glow=looks["glow"], glow_colour=looks["glow_colour"]).to_text())
        if looks["material"]:
            out.append(NextPlacement(material=looks["material"]).to_text())
        if p.get("pivot"):
            out.append(NextPlacement(pivot=tuple(p["pivot"])).to_text())
        out.append(SubfileRef(colour=p["colour"], position=tuple(p["position"]), matrix=tuple(p["rotation"]), name=p["part"]).to_text())
    if any(line.startswith("0 ") for line in out):
        out.insert(0, "0 Parts copied from FormBlocks")
    return "\n".join(out) + "\n"


def _copied(doc, text: str) -> list:
    try:
        read = parse_text(text)
    except LDrawError as exc:
        raise CommandError("text: %s" % exc) from None
    records, kept, pivot, looks = [], [], None, {}
    for r in read:
        if isinstance(r, NextPlacement):
            pivot, looks = list(r.pivot) if r.pivot is not None else pivot, looks | surface.from_flag(r)
        elif isinstance(r, SubfileRef):
            records.append(r)
            kept.append((pivot, looks))
            pivot, looks = None, {}
    if not records:
        raise CommandError("text: there is no LDraw part line (a line starting with 1) to paste.")
    if len(records) > LINES_MAX:
        raise CommandError("text: at most %d part lines can be pasted at once." % LINES_MAX)
    items = []
    for r, (pivot, looks) in zip(records, kept):
        name = args.part_name(doc, r.name, "text")
        use = doc.model.find(name) is not None
        if use:
            _check_use(doc, name, doc.editing)
        else:
            fitting.library_info(name, "text")
        items.append(placing.Copied(name, args.colour(r.colour), args.position(list(r.position), "text"), args.rotation(list(r.matrix)), use, pivot, looks))
    return items


def _put(doc, items: list, poses: dict | None, delta: list) -> list[str]:
    key = doc.editing
    made = []
    for i, item in enumerate(items):
        if poses is not None:
            pose = poses["c%d" % (i + 1)]
            where, turn = args.position([float(v) for v in pose.translation], "direction"), [float(v) for v in pose.rotation]
        else:
            where, turn = args.position(transform.add(item.position, delta), "delta"), list(item.rotation)
        record = new_placement(item.part, item.colour, where, turn)
        if item.pivot:
            record["pivot"] = transform.vec(item.pivot)
        record.update(item.looks)
        made.append(doc.model.insert(key, doc.target_step(key), record))
    doc.view["selection"] = list(made)
    return made


@command(
    "clipboard.copy",
    "Copy",
    "Write placements as LDraw part lines (type 1, colour, position, rotation, file name), the text the window puts on the system clipboard; the engine keeps it too, for clipboard.paste without text.",
    params=(args.ids_param(),),
    kind="read",
)
def copy(doc, ids: list | None = None) -> dict:
    chosen = args.ids(doc, ids)
    text = _lines(doc, chosen)
    _held["text"] = text
    return {"text": text, "count": len(chosen)}


@command(
    "clipboard.cut",
    "Cut",
    "Copy placements as LDraw part lines, as clipboard.copy does, and remove them from the model. One undo step.",
    params=(args.ids_param(),),
)
def cut(doc, ids: list | None = None) -> dict:
    chosen = args.ids(doc, ids)
    text = _lines(doc, chosen)
    for pid in chosen:
        doc.model.take_out(pid)
    _held["text"] = text
    doc.label = "Cut %s" % args.count(len(chosen))
    return {"text": text, "count": len(chosen), "removed": chosen}


@command(
    "clipboard.paste",
    "Paste",
    "Add the parts that LDraw part lines name, keeping their colours and their places relative to one another, into the step shown of the submodel being edited; they become the selection."
    " With a pointer ray in the window's scene axes they go where the ray takes the lowest of them, seated, resting or refused exactly as a drag of copies; without one they go where the lines put them, moved by delta. One undo step.",
    params=(
        Param("text", "string", "LDraw lines; only part lines (type 1) are read. The text the last clipboard.copy or clipboard.cut wrote when left out.", False, TEXT_MAX),
        args.vector_param("origin", "A pointer ray's start in the window's scene axes (+Y up, LDU).", False),
        args.vector_param("direction", "That pointer ray's direction in the window's scene axes.", False),
        placing.scene_rotation_param(),
        placing.held_param(),
        fitting.snap_param(),
        args.vector_param("delta", "Without a ray, the offset in LDU from where the lines put the parts; none when left out.", False),
    ),
)
def paste(doc, text: str | None = None, origin: list | None = None, direction: list | None = None, rotation: list | None = None, held: int | None = None, snap: bool | None = None, delta: list | None = None) -> dict:
    given = text if text is not None else _held["text"]
    if not given:
        raise CommandError("text: nothing has been copied yet; give LDraw part lines as text.")
    if (origin is None) != (direction is None):
        raise CommandError("origin: give a pointer ray as origin and direction, both or neither.")
    items = _copied(doc, given)
    if origin is None:
        placing.refuse_copies(doc, items, delta or [0.0, 0.0, 0.0], fitting.stamp_of(doc), "delta", "pasted")
        made = _put(doc, items, None, delta or [0.0, 0.0, 0.0])
        doc.label = "Paste %s" % args.count(len(made))
        return {"placements": [views.placement_json(doc.model, pid) for pid in made]}
    found = placing.paste(doc, doc.editing, items, origin, direction, rotation, held, snap, fitting.stamp_of(doc))
    if not found.moves:
        raise CommandError("direction: the pointer ray meets no part and never reaches the ground, so there is nowhere to paste.")
    if found.blocked:
        pairs = list(found.found.final.overlaps if found.found.final is not None else ()) + list(found.clashes)
        raise CommandError("direction: the pasted parts would overlap %s with the overlap check on, so nothing was pasted." % ", ".join("%s by %s LDU" % (o.b, round(o.depth, 1)) for o in pairs))
    made = _put(doc, items, found.moves, [0.0, 0.0, 0.0])
    doc.label = "Paste %s" % args.count(len(made))
    return {"placements": [views.placement_json(doc.model, pid) for pid in made], "preview": placing.paste_answer(found, items)}
