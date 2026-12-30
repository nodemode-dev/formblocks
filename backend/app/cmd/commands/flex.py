from __future__ import annotations

from app.cmd import args, flexing
from app.cmd.commands.part import _check_use, put
from app.cmd.registry import CommandError, Param, command
from app.doc import flexible, transform, views
from app.doc.model import key_of
from app.flex import FlexProblem
from app.flex.recipe import KINDS, OUTLINE_MAX, POINTS_MAX, WHEELS_MAX, is_links

SHAPE = (
    Param("points", "array", "For a kind that follows a curve: 2 to 64 points in LDraw's axes, each an object with at (three numbers) and, when wanted, pull (the handle: which way and how strongly the curve leaves the point), pull_in (the handle on the side it comes from; the opposite of pull when left out) and twist (degrees).", False, POINTS_MAX, items="object", min_items=2),
    Param("closed", "boolean", "Whether the curve comes back to its first point.", False),
    Param("tension", "number", "How tight the curve is drawn, from 0, loose, to 1, straight from point to point.", False),
    Param("length", "number", "The length in LDU to keep: the curve bends more, or a hanging one sinks more, until it is that long. 0 lets the length follow the points.", False),
    Param("hang", "boolean", "Whether it hangs between its points as a rope does.", False),
    Param("wheels", "array", "For a kind that goes round wheels: 1 to 32 circles in the order the loop passes them, each an object with at (its middle), radius (LDU) and side (1 when the wheel is inside the loop, -1 when the loop passes it on the other side, as a crossed belt or an outside roller).", False, WHEELS_MAX, items="object", min_items=1),
    args.vector_param("axis", "The way the wheels' axles point.", False),
    Param("slack", "number", "How much longer than tight the loop is, in LDU; a chain rounds it down to whole links.", False),
    Param("sag", "string", "Which run hangs down with the slack: top (the usual), bottom or all.", False, 10),
    Param("count", "integer", "How many links or pieces. A closed chain takes up what is left over as slack, so it always closes. 0 goes back to as many as are needed.", False),
    Param("radius", "number", "Half the thickness in LDU of a hose, axle, string, rope or round band.", False),
    Param("inner", "number", "A ribbed hose's radius between two ribs.", False),
    Param("pitch", "number", "From one rib, link or piece to the next, in LDU; worked out from the part when left out.", False),
    Param("lay", "number", "How far along a rope one strand goes once round, in LDU.", False),
    Param("width", "number", "A flat belt's width in LDU.", False),
    Param("height", "number", "A flat belt's thickness in LDU.", False),
    Param("outline", "array", "The cross-section of the kind outline: 3 to 64 points, each two numbers in LDU, across and up.", False, OUTLINE_MAX, items="array", min_items=3),
    Param("part", "string", "For a chain or a repeated part: the part, or a submodel, that is repeated.", False, args.NAME_MAX),
    Param("along", "string", "The axis of that part that runs along the path: x, y, z, -x, -y or -z.", False, 2),
    Param("up", "string", "The axis of that part that points away from the wheels, or up.", False, 2),
    args.vector_param("anchor", "The point of that part, in its own axes, that lies on the path where one piece begins: a link's first joint.", False),
    Param("colours", "array", "LDraw colour codes given to the links in turn, over and over; an empty list gives them all the colour of the whole.", False, 64, items="integer"),
)
NAMES = tuple(p.name for p in SHAPE)


def _ready(doc, kind: str, given: dict, ids: list | None, cross: bool) -> dict:
    form = KINDS[kind]
    out = {k: v for k, v in given.items() if v is not None}
    if form["path"] == "belt":
        if "points" in out:
            raise CommandError("points: a %s goes round wheels; give wheels, or the ids of round parts." % form["title"].lower())
        if "wheels" not in out:
            out["wheels"], axis = flexing.wheels_of(doc, args.ids(doc, ids))
            out.setdefault("axis", axis)
        if cross:
            out["wheels"] = [{**w, "side": -1 if n % 2 else 1} for n, w in enumerate(out["wheels"])]
    else:
        if "wheels" in out:
            raise CommandError("wheels: a %s follows points; give points, or the ids of the parts it joins." % form["title"].lower())
        if "points" not in out:
            out["points"] = flexing.fresh_points(doc, ids)
        if "hang" not in out and form.get("hang") and not any(isinstance(p, dict) and p.get("pull") for p in out["points"]):
            out["hang"] = True
    if form["skin"]["type"] == "links":
        if "part" not in out:
            raise CommandError("part: give the part that is repeated, such as a chain link.")
        out["part"] = args.part_name(doc, out["part"], "part")
        _check_use(doc, out["part"], doc.editing)
        if doc.model.find(out["part"]) is None or "pitch" not in out:
            out = {**flexing.link_of(doc, out["part"], form["path"] == "belt"), **out}
    return out


def _made(doc, kind: str, given: dict, ids: list | None, cross: bool) -> tuple[dict, list[float]]:
    if kind not in KINDS:
        raise CommandError("kind: give one of %s." % ", ".join(KINDS))
    ready = _ready(doc, kind, given, ids, cross)
    first = (ready.get("points") or ready.get("wheels"))[0]
    origin = first.get("at") if isinstance(first, dict) else None
    if not isinstance(origin, list) or len(origin) != 3:
        raise CommandError("points or wheels: give each an at of three numbers.")
    origin = args.position(origin, "at")
    skin = {k: v for k, v in ready.items() if k in flexing.SKIN_FIELDS}
    known = {"links": set(flexing.SKIN_FIELDS) - {"radius", "inner", "lay", "width", "height", "outline"}}.get(KINDS[kind]["skin"]["type"], set(KINDS[kind]["skin"]))
    other = sorted(set(skin) - known)
    if other:
        raise CommandError("%s: a %s has no %s." % (other[0], KINDS[kind]["title"].lower(), other[0]))
    path = {k: v for k, v in ready.items() if k in flexing.PATH_FIELDS and not (k in ("length", "count") and v == 0)}
    frame = flexing.Frame(origin, transform.IDENTITY)
    return flexing.cleaned({"kind": kind, **frame.recipe_in(path), "skin": {**KINDS[kind]["skin"], **skin}}), origin


@command(
    "flex.make",
    "Make a Flexible Part",
    "Make a hose, ribbed hose, flexible axle, string, rope, rubber band, flat belt, chain or tread, an outline of your own drawn along a curve, or a part repeated along one."
    " A curve goes through points, each with a handle that bends it; a band, belt or chain goes round wheels as a closed loop, taken from the selected round parts in the order they were selected when wheels is left out, and a chain gets a whole number of links that meet. It stays editable with flex.set.",
    params=(
        Param("kind", "string", "One of %s." % ", ".join(KINDS), True, 20),
        args.colour_param(),
        args.ids_param("Round parts for the loop to go round, in order, or for a curve the parts it runs between; the selection when neither these nor points or wheels are given. A curve with nothing to join begins in front of the model."),
        Param("cross", "boolean", "Whether the loop crosses itself between one wheel and the next, as a figure eight.", False),
        *SHAPE,
    ),
)
def make(doc, kind: str, colour: int, ids: list | None = None, cross: bool = False, **given) -> dict:
    recipe, origin = _made(doc, kind, given, ids, cross)
    frame = flexing.Frame(origin, transform.IDENTITY)
    told = flexing.answer(recipe, frame, line=False)
    if is_links(recipe):
        name = flexing.new_chain(doc, recipe)
    else:
        name = _kept(recipe)
    pid = put(doc, doc.editing, name, colour, origin, list(transform.IDENTITY)) if is_links(recipe) else _put(doc, name, colour, origin)
    doc.label = "Make %s" % KINDS[kind]["title"]
    return {"placement": views.placement_json(doc.model, pid)} | told


def _kept(recipe: dict) -> str:
    try:
        return flexible.store().keep(recipe)
    except FlexProblem as err:
        raise CommandError(str(err)) from None


def _put(doc, name: str, colour: int, origin: list) -> str:
    from app.doc.model import new_placement

    pid = doc.model.insert(doc.editing, doc.target_step(doc.editing), new_placement(name, args.colour(colour), origin))
    doc.view["selection"] = [pid]
    return pid


ID = Param("id", "string", "The flexible part's placement id; the selected one when left out.", False, 40)


def _now(doc, id: str | None) -> tuple[str, dict, flexing.Frame]:
    pid = flexing.one(doc, id)
    p = args.placement(doc, pid)
    return pid, flexing.recipe_of(doc, pid), flexing.Frame(p["position"], p["rotation"])


@command(
    "flex.get",
    "Flexible Part",
    "How a flexible part is shaped: its kind, points or wheels in LDraw's axes, sizes, length in LDU and studs, and a chain's links, with its line and handles in the window's scene axes."
    " With changes given, as flex.set takes them, the answer is what it would become, and nothing is changed.",
    params=(ID, *SHAPE),
    kind="read",
)
def get(doc, id: str | None = None, **given) -> dict:
    pid, recipe, frame = _now(doc, id)
    changes = {k: v for k, v in given.items() if v is not None}
    if changes:
        recipe = flexing.merged(recipe, _part(doc, changes), frame)
    return {"id": pid} | flexing.answer(recipe, frame)


@command(
    "flex.plan",
    "Plan a Flexible Part",
    "What flex.make would make with the same parameters: its length, links and line. Nothing is made.",
    params=(Param("kind", "string", "One of %s." % ", ".join(KINDS), True, 20), args.ids_param("As for flex.make."), Param("cross", "boolean", "As for flex.make.", False), *SHAPE),
    kind="read",
)
def plan(doc, kind: str, ids: list | None = None, cross: bool = False, **given) -> dict:
    recipe, origin = _made(doc, kind, given, ids, cross)
    return flexing.answer(recipe, flexing.Frame(origin, transform.IDENTITY))


def _part(doc, changes: dict) -> dict:
    if "part" not in changes:
        return changes
    name = args.part_name(doc, changes["part"], "part")
    out = {**changes, "part": name}
    if doc.model.find(name) is None:
        out = {**flexing.link_of(doc, name, True), **out}
    return out


@command(
    "flex.set",
    "Shape a Flexible Part",
    "Change a flexible part made with flex.make: only what is given changes, and points or wheels are given whole. Points and wheels are in LDraw's axes, wherever the part has been moved or turned to."
    " A chain's links are laid again, so a change made by hand inside its submodel is lost; Unpack turns it into ordinary parts.",
    params=(ID, args.ids_param("Round parts to take the wheels from again, in order, in place of wheels."), *SHAPE),
)
def set_(doc, id: str | None = None, ids: list | None = None, **given) -> dict:
    pid, recipe, frame = _now(doc, id)
    changes = {k: v for k, v in given.items() if v is not None}
    if ids:
        if "wheels" not in recipe:
            raise CommandError("ids: this part follows points, not wheels.")
        sides = [w["side"] for w in recipe["wheels"]]
        rows, axis = flexing.wheels_of(doc, args.ids(doc, [i for i in ids if i != pid]))
        changes["wheels"] = [{**w, "side": sides[n] if n < len(sides) else 1} for n, w in enumerate(rows)]
        changes["axis"] = axis
    if not changes:
        raise CommandError("Give something to change: %s." % ", ".join(NAMES))
    new = flexing.merged(recipe, _part(doc, changes), frame)
    told = flexing.answer(new, frame, line=False)
    if is_links(new):
        key = key_of(args.placement(doc, pid)["part"])
        if new["skin"]["part"] != recipe["skin"]["part"]:
            _check_use(doc, new["skin"]["part"], key)
        flexing.lay_links(doc, key, new)
    else:
        name = _kept(new)
        if name != args.placement(doc, pid)["part"]:
            doc.model.edit_placement(pid)["part"] = name
    doc.label = "Shape %s" % KINDS[new["kind"]]["title"]
    return {"placement": views.placement_json(doc.model, pid)} | told
