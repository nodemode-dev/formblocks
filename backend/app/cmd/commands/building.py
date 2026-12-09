import numpy as np

from app.cmd import args, fitting
from app.cmd.commands.camera import box_of
from app.cmd.commands.select_kind import REACH
from app.cmd.commands.select_kind import _placed as placed_of
from app.cmd.registry import CommandError, Param, command
from app.connect import joined, neighbours
from app.doc import building, camera, partslist
from app.services import connect_host, model_info

LINES = "A list of short lines, each one item."
COVER_INSET = 2.0
COVER_REACH = 1.0


def _plan(doc) -> dict:
    plan = building.plan_of(doc.model)
    return {"plan": plan, "has_plan": plan is not None, "fields": list(building.PLAN_FIELDS)}


@command("plan.get", "Plan", "Read the model's building plan: what is being built and for whom, its footprint and height, its colours, sections, sub-assemblies and step outline, notes, and whether the person agreed to it.", read_only=True)
def plan_get(doc) -> dict:
    return _plan(doc)


@command(
    "plan.set",
    "Set Plan",
    "Write or change the model's building plan, the agreement an agent builds against: only the fields given change. Kept in the project file. One undo step; ask the person to agree before setting agreed.",
    params=(
        Param("title", "string", "What the model is called.", False, building.TEXT_MAX),
        Param("goal", "string", "What is being built, in one or two sentences.", False, building.TEXT_MAX),
        Param("builder", "string", "Who will build it: young children, older children, adults.", False, 200),
        Param("footprint", "array", "Two whole numbers of studs, across (X) and deep (Z).", False, 2, items="integer", min_items=2),
        Param("height", "number", "The height in bricks.", False),
        Param("colours", "array", "LDraw colour codes of the colour scheme.", False, building.LIST_MAX, items="integer", min_items=0),
        Param("sections", "array", "The sections in building order, such as 'Base: a 16 x 16 plate with a path'. " + LINES, False, building.LIST_MAX, items="string", min_items=0),
        Param("submodels", "array", "Sub-assemblies, such as 'wheel x4: a rim and a tyre'. " + LINES, False, building.LIST_MAX, items="string", min_items=0),
        Param("steps", "array", "The step outline, one line a step or a run of steps. " + LINES, False, building.LIST_MAX, items="string", min_items=0),
        Param("notes", "string", "Anything else agreed.", False, building.TEXT_MAX),
        Param("agreed", "boolean", "True once the person has agreed to the plan.", False),
    ),
)
def plan_set(doc, **given) -> dict:
    try:
        changes = building.clean_plan(given)
    except building.PlanProblem as err:
        raise CommandError(str(err)) from None
    if not changes:
        raise CommandError("plan.set needs at least one field.")
    plan = (building.plan_of(doc.model) or {}) | changes
    if "agreed" not in changes and set(changes) - {"notes"}:
        plan["agreed"] = False
    building.set_plan(doc.model, plan)
    doc.label = "Set plan"
    return _plan(doc)


@command("plan.clear", "Clear Plan", "Remove the model's building plan. One undo step.")
def plan_clear(doc) -> dict:
    if building.plan_of(doc.model) is None:
        raise CommandError("The model has no plan.")
    building.set_plan(doc.model, None)
    doc.label = "Clear plan"
    return _plan(doc)


def _placed(doc) -> dict:
    found = partslist.tally(doc.model, doc.model.main, 0, None, True)
    return {key: entry.count for key, entry in found.items()}


def _bin_answer(doc) -> dict:
    labels = model_info.Labels()
    placed = _placed(doc)
    rows = []
    for r in building.bin_of(doc.model):
        key = (r["part"].lower(), r["colour"])
        used = placed.pop(key, 0)
        known = labels.part(r["part"])
        rows.append({"part": r["part"], "number": known["number"], "description": known["description"], "missing": known["missing"], "colour": r["colour"], **labels.colour(r["colour"]), "count": r["count"], "placed": used, "left": r["count"] - used})
    outside = []
    for (name, colour), used in sorted(placed.items()):
        known = labels.part(name)
        outside.append({"part": name, "number": known["number"], "description": known["description"], "colour": colour, **labels.colour(colour), "placed": used})
    return {
        "rows": rows,
        "count": sum(r["count"] for r in rows),
        "placed": sum(r["placed"] for r in rows),
        "short": [r for r in rows if r["left"] < 0],
        "outside": outside,
        "names": sorted({r["part"] for r in rows}, key=str.lower),
    }


def _row_of(doc, part: str, colour: int) -> tuple[list[dict], int]:
    rows = building.bin_of(doc.model)
    name = args.part_name(doc, part)
    if doc.model.find(name) is not None:
        raise CommandError("part: %s is a submodel; the bin holds library parts." % name)
    at = next((i for i, r in enumerate(rows) if r["part"].lower() == name.lower() and r["colour"] == colour), -1)
    if at < 0:
        rows.append({"part": name, "colour": colour, "count": 0})
        at = len(rows) - 1
    return rows, at


@command("bin.list", "Parts Bin", "Read the parts bin gathered for this build: each part and colour with how many were gathered, how many the model already uses and how many are left; the parts the model uses that are not in the bin; and the part names for the palette's This Build list.", read_only=True)
def bin_list(doc) -> dict:
    return _bin_answer(doc)


@command(
    "bin.add",
    "Add to Parts Bin",
    "Gather a part and colour into the parts bin before building, as a builder sorts the bricks for a model out of the box; count adds to what is there. Kept in the project file. One undo step.",
    params=(Param("part", "string", "The part's file name, such as 3001.dat.", True, args.NAME_MAX), args.colour_param(), Param("count", "integer", "How many; 1 when left out.", False)),
)
def bin_add(doc, part: str, colour: int, count=None) -> dict:
    args.colour(colour)
    more = 1 if count is None else count
    if not 1 <= more <= building.COUNT_MAX:
        raise CommandError("count is 1 to %d." % building.COUNT_MAX)
    rows, at = _row_of(doc, part, colour)
    if len(rows) > building.BIN_MAX:
        raise CommandError("The bin holds at most %d parts and colours." % building.BIN_MAX)
    rows[at]["count"] = min(building.COUNT_MAX, rows[at]["count"] + more)
    building.set_bin(doc.model, rows)
    doc.label = "Add %s to bin" % rows[at]["part"]
    return _bin_answer(doc)


@command(
    "bin.remove",
    "Remove from Parts Bin",
    "Take a part and colour out of the parts bin, all of them or count of them. One undo step.",
    params=(Param("part", "string", "The part's file name.", True, args.NAME_MAX), args.colour_param(), Param("count", "integer", "How many to take out; all when left out.", False)),
)
def bin_remove(doc, part: str, colour: int, count=None) -> dict:
    rows, at = _row_of(doc, part, colour)
    if rows[at]["count"] == 0:
        raise CommandError("part: %s in colour %d is not in the bin." % (rows[at]["part"], colour))
    rows[at]["count"] = 0 if count is None else max(0, rows[at]["count"] - count)
    rows = [r for r in rows if r["count"] > 0]
    building.set_bin(doc.model, rows)
    doc.label = "Remove %s from bin" % part
    return _bin_answer(doc)


@command("bin.fill", "Fill Bin from Model", "Make the parts bin exactly what the model uses, each part and colour with its count, for a model that was built first. One undo step.")
def bin_fill(doc) -> dict:
    rows = [{"part": name, "colour": colour, "count": used} for (name, colour), used in sorted(_placed(doc).items())]
    building.set_bin(doc.model, rows[: building.BIN_MAX])
    doc.label = "Fill bin from model"
    return _bin_answer(doc)


def _centre(placed) -> np.ndarray:
    box = placed.info.shape.bounds
    middle = ((np.asarray(box[0]) + np.asarray(box[1])) / 2).tolist() if box is not None else [0.0, 0.0, 0.0]
    return np.asarray(placed.pose.point(tuple(middle)))


def _blocks(other, eye: np.ndarray, target: np.ndarray) -> bool:
    box = other.info.shape.bounds
    if box is None:
        return False
    back = other.pose.inverse()
    start = np.asarray(back.point(tuple(eye.tolist())))
    end = np.asarray(back.point(tuple(target.tolist())))
    low, high = np.asarray(box[0]) + COVER_INSET, np.asarray(box[1]) - COVER_INSET
    way = end - start
    near, far = 0.0, COVER_REACH
    for axis in range(3):
        if abs(way[axis]) < 1e-9:
            if not low[axis] <= start[axis] <= high[axis]:
                return False
            continue
        a, b = (low[axis] - start[axis]) / way[axis], (high[axis] - start[axis]) / way[axis]
        near, far = max(near, min(a, b)), min(far, max(a, b))
        if near > far:
            return False
    return True


@command(
    "step.covering",
    "Parts Covering a Step",
    "Answer the placements of earlier steps that are joined to a step's new parts and stand between the camera and them, so an instruction picture can draw them see-through (picture see) and the joins can be seen. The step's own camera, else the corner view, is the camera.",
    params=(Param("step", "integer", "The step number, from 1; the step shown when left out.", False),),
    read_only=True,
)
def step_covering(doc, step=None) -> dict:
    key = doc.editing
    number = args.step_number(doc, key, step if step is not None else doc.shown(key))
    steps = doc.model.submodel(key)["steps"]
    cam = steps[number - 1].get("camera")
    if not isinstance(cam, dict):
        low, high = box_of(doc)
        cam = camera.aimed("corner", low, high, None)
    eye = np.asarray(cam["position"], dtype=float)
    new = [i for i in steps[number - 1]["items"] if isinstance(i, str)]
    earlier = {i for s in steps[: number - 1] for i in s["items"] if isinstance(i, str)}
    stamp = fitting.stamp_of(doc)
    hash_ = connect_host.hash_of(doc.model, key, stamp)
    hidden = set(connect_host.hidden(doc.model, key, stamp))
    found: list[str] = []
    for pid in new:
        here = placed_of(doc, pid)
        if here is None:
            continue
        target = _centre(here)
        for other in neighbours(hash_, here.info, here.pose, reach=REACH, exclude=hidden):
            if other.key not in earlier or other.key in found or not joined(here, other):
                continue
            if _blocks(other, eye, target):
                found.append(other.key)
    return {"step": number, "see": found}


@command("bin.clear", "Empty Parts Bin", "Empty the parts bin. One undo step.")
def bin_clear(doc) -> dict:
    building.set_bin(doc.model, [])
    doc.label = "Empty bin"
    return _bin_answer(doc)
