from __future__ import annotations

import math
from dataclasses import dataclass, field

from app.cmd import args, fitting
from app.cmd.commands import join as join_commands
from app.cmd.registry import CommandError, Param, command
from app.connect import Placed, Pose, joined, neighbours, overlap_check, placed_box
from app.connect.connector import MATE_DISTANCE
from app.doc import surface, transform, views
from app.doc.model import new_placement
from app.mesh import placement_to_scene
from app.services import connect_host

COPIES_MAX = 500
SIDE_MAX = 100
GROUND_Y = 0.0
AXES = {"x": (1.0, 0.0, 0.0), "y": (0.0, 1.0, 0.0), "z": (0.0, 0.0, 1.0)}
MODES = ("line", "grid", "ring")
BONDS = ("running", "stack")
SKIP = Param("skip_blocked", "boolean", "With the overlap check on, leave out the copies that would cut into a part and place the rest; false (the default) refuses the whole build when any copy would.", False)


@dataclass
class Planned:
    part: str
    colour: int
    matrix: list
    where: list
    looks: dict = field(default_factory=dict)
    blocked: str = ""


def _library(doc, name: str):
    return None if doc.model.find(name) is not None else fitting.library_info(name)


def _check(doc, plans: list[Planned]) -> list[Planned]:
    if len(plans) > COPIES_MAX:
        raise CommandError("count: that makes %d copies; at most %d go in one build." % (len(plans), COPIES_MAX))
    for item in plans:
        args.position(item.where, "count")
    if not connect_host.options().overlap.enabled:
        return plans
    stamp = fitting.stamp_of(doc)
    hash_ = connect_host.hash_of(doc.model, doc.editing, stamp)
    skip = connect_host.hidden(doc.model, doc.editing, stamp)
    opts = connect_host.options().overlap
    built: list[tuple[tuple, Placed]] = []
    for n, item in enumerate(plans):
        info = _library(doc, item.part)
        if info is None:
            continue
        pose = Pose.from_ldraw(item.where, item.matrix)
        placed = Placed.of("copy %d" % (n + 1), 0, pose, info)
        around = neighbours(hash_, info, pose, reach=0.0, exclude=skip)
        hits = overlap_check(info, pose, around, opts, [o.key for o in around if joined(placed, o)])
        box = placed_box(pose, info.shape.bounds)
        if not hits and box is not None:
            near = [other for other_box, other in built if _touching(box, other_box)]
            hits = overlap_check(info, pose, near, opts, [o.key for o in near if joined(placed, o)])
        if hits:
            item.blocked = "cuts into %s by %s LDU" % (hits[0].b, round(hits[0].depth, 1))
        elif box is not None:
            built.append((box, placed))
    return plans


def _touching(a, b) -> bool:
    return all(a[0][i] <= b[1][i] and b[0][i] <= a[1][i] for i in range(3))


def _pose_json(item: Planned) -> dict:
    scene = placement_to_scene(tuple(item.where), tuple(item.matrix))
    return {
        "part": item.part, "colour": item.colour,
        "position": [round(float(v), 4) + 0.0 for v in scene[:3, 3]],
        "rotation": [round(float(v), 9) + 0.0 for v in scene[:3, :3].reshape(9)],
        "ldraw": {"position": list(item.where), "rotation": list(item.matrix)},
        "blocked": item.blocked or None,
    }


def _preview(plans: list[Planned]) -> dict:
    return {"copies": [_pose_json(p) for p in plans], "count": len(plans), "blocked": sum(1 for p in plans if p.blocked)}


def _place(doc, plans: list[Planned], skip_blocked: bool | None, label: str) -> dict:
    stopped = [(n, p) for n, p in enumerate(plans) if p.blocked]
    if stopped and not skip_blocked:
        n, p = stopped[0]
        raise CommandError("count: copy %d of %d %s with the overlap check on, so nothing was built (%d of the copies would); give skip_blocked true to build the rest." % (n + 1, len(plans), p.blocked, len(stopped)))
    made = []
    key = doc.editing
    for p in plans:
        if p.blocked:
            continue
        record = new_placement(p.part, p.colour, transform.settle_place(p.where), transform.settle(p.matrix))
        record.update(p.looks)
        made.append(doc.model.insert(key, doc.target_step(key), record))
    if not made:
        raise CommandError("count: every copy would cut into a part, so nothing was built.")
    doc.view["selection"] = list(made)
    doc.label = "%s (%s)" % (label, args.count(len(made)))
    return {"placements": [views.placement_json(doc.model, pid) for pid in made], "left_out": len(stopped)}


def _sources(doc, ids: list | None) -> list[dict]:
    chosen = args.ids(doc, ids)
    for pid in chosen:
        if doc.model.where(pid)[0] != doc.editing:
            raise CommandError("ids: %s is not in the submodel being edited." % pid)
    return [dict(doc.model.placement(pid)) for pid in chosen]


def _axis(axis) -> tuple:
    if isinstance(axis, str):
        found = AXES.get(axis.strip().lower())
        if found is None:
            raise CommandError("axis is x, y or z, or three numbers.")
        return found
    if not isinstance(axis, list) or len(axis) != 3 or math.hypot(*axis) < 1e-9:
        raise CommandError("axis is x, y or z, or three numbers that are not all zero.")
    n = math.hypot(*axis)
    return tuple(float(v) / n for v in axis)


def _count(value, field: str, low: int = 1, high: int = COPIES_MAX) -> int:
    if value is None or not low <= int(value) <= high:
        raise CommandError("%s is a whole number from %d to %d." % (field, low, high))
    return int(value)


def _array(doc, ids, mode, count, step, columns, rows, step2, axis, centre, angle, radius=None) -> list[Planned]:
    sources = _sources(doc, ids)
    mode = (mode or "line").strip().lower()
    if mode not in MODES:
        raise CommandError("mode is line, grid or ring.")
    shifts: list[tuple[list, list | None]] = []
    if mode == "line":
        n = _count(count, "count")
        d = transform.vec(step or [20.0, 0.0, 0.0])
        shifts = [([d[0] * k, d[1] * k, d[2] * k], None) for k in range(1, n + 1)]
    elif mode == "grid":
        a, b = _count(columns, "columns", 1, SIDE_MAX), _count(rows, "rows", 1, SIDE_MAX)
        d, e = transform.vec(step or [20.0, 0.0, 0.0]), transform.vec(step2 or [0.0, 0.0, 20.0])
        shifts = [([d[0] * i + e[0] * j, d[1] * i + e[1] * j, d[2] * i + e[2] * j], None) for j in range(b) for i in range(a) if (i, j) != (0, 0)]
    else:
        n = _count(count, "count", 2)
        turn = 360.0 if angle is None else float(angle)
        if not 0 < abs(turn) <= 360:
            raise CommandError("angle is the turn the ring spans, up to 360 degrees, not 0.")
        each = turn / n if abs(abs(turn) - 360.0) < 1e-9 else turn / (n - 1)
        about = transform.vec(centre) if centre is not None else transform.add(transform.centre(s["position"] for s in sources), [float(radius or 0.0), 0.0, 0.0])
        line = _axis(axis or "y")
        shifts = [([0.0, 0.0, 0.0], [line, each * k, about]) for k in range(1, n)]
    plans = []
    for shift, ring in shifts:
        for s in sources:
            matrix, where = list(s["rotation"]), transform.add(s["position"], shift)
            if ring is not None:
                matrix, where = transform.turn_about(matrix, where, transform.turn_by(ring[0], ring[1]), ring[2])
            plans.append(Planned(s["part"], int(s["colour"]), transform.settle(matrix), transform.settle_place(where), surface.looks_of(s)))
    return _check(doc, plans)


ARRAY_PARAMS = (
    args.ids_param(),
    Param("mode", "string", "line for a row of copies, grid for rows and columns, ring for copies turned about an axis; line when left out.", False, 8),
    Param("count", "integer", "line: how many copies to add. ring: how many items the ring holds, the selection counted as the first.", False),
    Param("step", "array", "The offset in LDU from one copy to the next (line), or along the columns (grid); 20 LDU along X, one stud, when left out.", False, 3, items="number", min_items=3),
    Param("columns", "integer", "grid: how many along step, the selection counted.", False),
    Param("rows", "integer", "grid: how many along step2, the selection counted.", False),
    Param("step2", "array", "grid: the offset in LDU from one row to the next; 20 LDU along Z when left out.", False, 3, items="number", min_items=3),
    Param("axis", "string", "ring: x, y or z, the axis the copies turn about; y (up) when left out.", False, 4),
    args.vector_param("centre", "ring: the point the axis runs through, in LDU; the middle of the selected parts' origins when left out.", False),
    Param("angle", "number", "ring: the turn the copies span in degrees; 360, a whole ring with the copies spread evenly, when left out. Less than 360 spreads them from the first to the last.", False),
    Param("radius", "number", "ring, when centre is left out: the centre is this many LDU along X from the middle of the selection, so the selection is one item on a ring of that radius; 0 when left out.", False),
)


@command(
    "build.array",
    "Array",
    "Copy the selection again and again: in a line along an offset, in a grid of rows and columns, or in a ring turned about an axis through a point, each copy turned with the ring. Copies keep their parts and colours, go into the step shown and become the selection. With the overlap check on, a build where any copy would cut into a part is refused unless skip_blocked leaves those copies out. One undo step.",
    params=(*ARRAY_PARAMS, SKIP),
)
def array(doc, ids=None, mode=None, count=None, step=None, columns=None, rows=None, step2=None, axis=None, centre=None, angle=None, radius=None, skip_blocked=None) -> dict:
    plans = _array(doc, ids, mode, count, step, columns, rows, step2, axis, centre, angle, radius)
    return _place(doc, plans, skip_blocked, "Array")


@command("build.array_fit", "Array Preview", "Answer where build.array would put each copy, in LDraw's and the window's scene axes, and which copies the overlap check would stop; changes nothing.", params=ARRAY_PARAMS, kind="read")
def array_fit(doc, ids=None, mode=None, count=None, step=None, columns=None, rows=None, step2=None, axis=None, centre=None, angle=None, radius=None) -> dict:
    return _preview(_array(doc, ids, mode, count, step, columns, rows, step2, axis, centre, angle, radius))


def _course(doc, sources: list[dict]) -> float:
    service = connect_host.service()
    tops, bottoms, lows, highs = [], [], [], []
    for s in sources:
        info = _library(doc, s["part"])
        if info is None:
            continue
        pose = Pose.from_ldraw(s["position"], s["rotation"])
        for c in Placed.of("s", 0, pose, info).model_connectors:
            if c.kind == "stud" and abs(c.axis[1]) > 0.9:
                tops.append(c.position[1])
            elif c.kind == "anti_stud" and abs(c.axis[1]) > 0.9:
                bottoms.append(c.position[1])
        box = placed_box(pose, info.shape.bounds)
        if box is not None:
            lows.append(box[0][1])
            highs.append(box[1][1])
    del service
    if tops and bottoms:
        return min(tops) - max(bottoms)
    if lows:
        return min(lows) - max(highs)
    raise CommandError("ids: the selection has no shape to stack by.")


def _stack(doc, ids, count, direction) -> list[Planned]:
    sources = _sources(doc, ids)
    n = _count(count, "count")
    way = (direction or "up").strip().lower()
    if way not in ("up", "down"):
        raise CommandError("direction is up or down.")
    rise = _course(doc, sources)
    if way == "down":
        rise = -rise
    plans = [Planned(s["part"], int(s["colour"]), transform.settle(s["rotation"]), transform.settle_place(transform.add(s["position"], [0.0, rise * k, 0.0])), surface.looks_of(s)) for k in range(1, n + 1) for s in sources]
    return _check(doc, plans)


STACK_PARAMS = (
    args.ids_param(),
    Param("count", "integer", "How many copies of the selection to stack.", True),
    Param("direction", "string", "up (the default) or down.", False, 4),
)


@command(
    "build.stack",
    "Stack",
    "Stack copies of the selection on top of it, each seated on the one below: the rise is from the selection's lowest anti-studs to its highest studs, so bricks stack a brick apart and plates a plate apart; parts with neither stack by their height. One undo step.",
    params=(*STACK_PARAMS, SKIP),
)
def stack(doc, count: int, ids=None, direction=None, skip_blocked=None) -> dict:
    return _place(doc, _stack(doc, ids, count, direction), skip_blocked, "Stack")


@command("build.stack_fit", "Stack Preview", "Answer where build.stack would put each copy and which the overlap check would stop; changes nothing.", params=STACK_PARAMS, kind="read")
def stack_fit(doc, count: int, ids=None, direction=None) -> dict:
    return _preview(_stack(doc, ids, count, direction))


def _links(doc, info, connector, to_connector) -> tuple[int, int]:
    registry = connect_host.service().registry
    own = info.connectors
    if connector is not None and to_connector is not None:
        for name, value in (("connector", connector), ("to_connector", to_connector)):
            if not 0 <= value < len(own):
                raise CommandError("%s: %s is not one of %s's connectors, which are numbered 0 to %d." % (name, value, info.name, len(own) - 1))
        if connector == to_connector or not registry.pair(own[connector].kind, own[to_connector].kind):
            raise CommandError("connector: %s's connector %d (%s) does not join its connector %d (%s), so copies cannot be chained by them." % (info.name, connector, own[connector].kind, to_connector, own[to_connector].kind))
        return connector, to_connector
    pairs = [(i, j) for i in range(len(own)) for j in range(len(own)) if i != j and registry.pair(own[i].kind, own[j].kind)]
    if connector is not None:
        pairs = [p for p in pairs if p[0] == connector]
    if to_connector is not None:
        pairs = [p for p in pairs if p[1] == to_connector]
    if not pairs:
        raise CommandError("part: %s has no two connectors that join each other, so copies of it cannot be chained." % info.name)
    return max(pairs, key=lambda p: (round(math.dist(own[p[0]].position, own[p[1]].position), 3), -p[0], -p[1]))


def _chain(doc, part, count, connector, to_connector, way, bend) -> tuple[list[Planned], int, int, int]:
    record = args.placement(doc, part, "part")
    if doc.model.where(part)[0] != doc.editing:
        raise CommandError("part: %s is not in the submodel being edited." % part)
    info = _library(doc, record["part"])
    if info is None:
        raise CommandError("part: %s is a use of a submodel; chain a library part." % part)
    n = _count(count, "count")
    c_in, c_out = _links(doc, info, connector, to_connector)
    name, matrix, where, _change, _used, _fitting, chosen, ways, _clashes, _limit = join_commands._new_join(doc, record["part"], part, c_out, c_in, way or 0, list(record["rotation"]))
    start = Pose.from_ldraw(record["position"], record["rotation"])
    if bend:
        joint = info.connectors[c_out].placed(start)
        matrix, where = transform.turn_about(matrix, where, transform.turn_by(list(joint.axis), float(bend)), list(joint.position))
    step = Pose.from_ldraw(where, matrix).compose(start.inverse())
    plans, pose = [], start
    for _ in range(n):
        pose = step.compose(pose)
        plans.append(Planned(name, int(record["colour"]), transform.settle(list(pose.rotation)), transform.settle_place(list(pose.translation)), surface.looks_of(record)))
    return _check(doc, plans), c_in, c_out, chosen if ways else 0


@command(
    "build.chain_pairs",
    "Chain Pairs",
    "List the pairs of a library part's own connectors that join each other, so copies of it can be chained by them: each pair's connector (on the new link) and to_connector (on the link before), their kinds and how far apart they are; farthest first, which is the pair build.chain takes when none is given.",
    params=(Param("part", "string", "The library part's file name, such as 3001.dat.", True, 255),),
    kind="read",
)
def chain_pairs(doc, part: str) -> dict:
    info = _library(doc, args.part_name(doc, part))
    if info is None:
        raise CommandError("part: a submodel is not chained; give a library part.")
    registry = connect_host.service().registry
    own = info.connectors
    found = [(i, j) for i in range(len(own)) for j in range(len(own)) if i != j and registry.pair(own[i].kind, own[j].kind)]
    found.sort(key=lambda p: (-round(math.dist(own[p[0]].position, own[p[1]].position), 3), p[0], p[1]))
    return {"part": info.name, "pairs": [{"connector": i, "to_connector": j, "kinds": [own[i].kind, own[j].kind], "apart": round(math.dist(own[i].position, own[j].position), 2)} for i, j in found]}


CHAIN_PARAMS = (
    Param("part", "string", "The placement id, such as p12, to chain copies from.", True, 40),
    Param("count", "integer", "How many links to add.", True),
    Param("connector", "integer", "The connector on each new link that joins the link before; chosen with to_connector as the two joining connectors farthest apart when left out.", False),
    Param("to_connector", "integer", "The connector on each link that the next one joins.", False),
    join_commands.WAY,
    Param("bend", "number", "Degrees to turn each link about the joint's axis, for a hinge, a ball or a turntable: a chain of hinged plates curls into an arc. 0 when left out.", False),
)


@command(
    "build.chain",
    "Chain",
    "Join copies of a part one after another, each by the same pair of its own connectors: the first copy joins the part as part.place_joined would, and every later one sits on the one before exactly as that first one sits on the part. A stud and its anti-stud make a staircase, two hinge halves a hinge chain, and bend curls it. The links go into the step shown and become the selection. One undo step.",
    params=(*CHAIN_PARAMS, SKIP),
)
def chain(doc, part: str, count: int, connector=None, to_connector=None, way=None, bend=None, skip_blocked=None) -> dict:
    plans, c_in, c_out, chosen = _chain(doc, part, count, connector, to_connector, way, bend)
    return _place(doc, plans, skip_blocked, "Chain") | {"connector": c_in, "to_connector": c_out, "way": chosen}


@command("build.chain_fit", "Chain Preview", "Answer where build.chain would put each link, which pair of connectors it uses and which links the overlap check would stop; changes nothing.", params=CHAIN_PARAMS, kind="read")
def chain_fit(doc, part: str, count: int, connector=None, to_connector=None, way=None, bend=None) -> dict:
    plans, c_in, c_out, chosen = _chain(doc, part, count, connector, to_connector, way, bend)
    return _preview(plans) | {"connector": c_in, "to_connector": c_out, "way": chosen}


def _wall(doc, part, colour, length, courses, bond, along, at) -> list[Planned]:
    name = args.part_name(doc, part)
    info = _library(doc, name)
    if info is None:
        raise CommandError("part: a wall is built from a library brick, not a submodel.")
    bond = (bond or "running").strip().lower()
    if bond not in BONDS:
        raise CommandError("bond is running or stack.")
    lay = (along or "x").strip().lower()
    if lay not in ("x", "z"):
        raise CommandError("along is x or z.")
    span = _count(length, "length", 1, 200)
    high = _count(courses, "courses", 1, 100)
    lo, hi = info.shape.bounds
    long_side = hi[0] - lo[0]
    studs = max(1, round(long_side / 20.0))
    matrix = list(transform.IDENTITY) if lay == "x" else transform.settle(transform.turn_by([0.0, 1.0, 0.0], 90.0))
    origin = transform.vec(at or [0.0, 0.0, 0.0])
    rise = _course(doc, [{"part": name, "position": [0.0, 0.0, 0.0], "rotation": list(transform.IDENTITY)}])
    centre_x = (lo[0] + hi[0]) / 2.0
    plans = []
    for c in range(high):
        shift = studs * 10.0 if bond == "running" and c % 2 else 0.0
        k = 0
        while shift + (k + 1) * studs * 20.0 <= span * 20.0 + 1e-6:
            along_ldu = shift + k * studs * 20.0 + studs * 10.0 - centre_x
            up = rise * c - hi[1]
            offset = [along_ldu, up, 0.0] if lay == "x" else [0.0, up, along_ldu]
            plans.append(Planned(name, args.colour(colour), matrix, transform.settle_place(transform.add(origin, offset))))
            k += 1
    if not plans:
        raise CommandError("length: %d studs is shorter than one %s, which is %d studs long." % (span, info.name, studs))
    return _check(doc, plans)


WALL_PARAMS = (
    Param("part", "string", "The brick to build with, such as 3010.dat (1 x 4); its long side runs along the wall.", True, 255),
    args.colour_param(),
    Param("length", "integer", "The wall's length in studs.", True),
    Param("courses", "integer", "How many courses (rows of bricks) high.", True),
    Param("bond", "string", "running (each course shifted half a brick, the default) or stack (bricks straight above each other).", False, 8),
    Param("along", "string", "x (the default) or z, the direction the wall runs.", False, 2),
    args.vector_param("at", "Where the wall starts, in LDU: the end of its first brick, at the bottom of the lowest course, so y 0 stands the wall on the ground; the origin when left out.", False),
)


@command(
    "build.wall",
    "Wall",
    "Build a wall of one brick: length studs long and courses high, in running bond (each course shifted half a brick, so the joints never line up and the wall holds together) or stack bond. Running bond leaves the shifted courses a half brick short at each end. The bricks go into the step shown and become the selection. One undo step.",
    params=(*WALL_PARAMS, SKIP),
)
def wall(doc, part: str, colour: int, length: int, courses: int, bond=None, along=None, at=None, skip_blocked=None) -> dict:
    return _place(doc, _wall(doc, part, colour, length, courses, bond, along, at), skip_blocked, "Wall")


@command("build.wall_fit", "Wall Preview", "Answer where build.wall would put each brick and which the overlap check would stop; changes nothing.", params=WALL_PARAMS, kind="read")
def wall_fit(doc, part: str, colour: int, length: int, courses: int, bond=None, along=None, at=None) -> dict:
    return _preview(_wall(doc, part, colour, length, courses, bond, along, at))


def _joins(doc) -> tuple[list[tuple[str, int, str, int, str]], dict]:
    stamp = fitting.stamp_of(doc)
    hash_ = connect_host.hash_of(doc.model, doc.editing, stamp)
    registry = connect_host.service().registry
    hidden = set(connect_host.hidden(doc.model, doc.editing, stamp))
    edges, seen = [], set()
    everyone = {p.key: p for p in hash_.all() if p.key not in hidden}
    for placed in everyone.values():
        for i, a in enumerate(placed.model_connectors):
            box = (tuple(v - MATE_DISTANCE for v in a.position), tuple(v + MATE_DISTANCE for v in a.position))
            for other in hash_.placements_near(box, MATE_DISTANCE):
                if other.key == placed.key or other.key not in everyone:
                    continue
                for j, b in enumerate(other.model_connectors):
                    if not registry.pair(a.kind, b.kind):
                        continue
                    found = registry.mate(a, b)
                    if found is None or found.residual > MATE_DISTANCE:
                        continue
                    key = tuple(sorted(((placed.key, i), (other.key, j))))
                    if key in seen:
                        continue
                    seen.add(key)
                    edges.append((placed.key, i, other.key, j, a.kind))
    return edges, everyone


def _grounded(placed) -> bool:
    box = placed_box(placed.pose, placed.info.shape.bounds)
    return box is not None and abs(box[1][1] - GROUND_Y) < 0.6


def _groups(doc):
    edges, everyone = _joins(doc)
    parent = {k: k for k in everyone}

    def root(k):
        while parent[k] != k:
            parent[k] = parent[parent[k]]
            k = parent[k]
        return k

    for a, _i, b, _j, _kind in edges:
        parent[root(a)] = root(b)
    rank = {pid: n for n, pid in enumerate(doc.model.ids(doc.editing))}
    found: dict[str, list[str]] = {}
    for k in everyone:
        found.setdefault(root(k), []).append(k)
    groups = sorted((sorted(g, key=lambda p: rank.get(p, 0)) for g in found.values()), key=lambda g: (-len(g), rank.get(g[0], 0)))
    standing = [any(_grounded(everyone[p]) for p in g) for g in groups]
    if any(standing):
        floating = [pid for g, s in zip(groups, standing) if not s for pid in g]
    else:
        floating = [pid for g in groups[1:] for pid in g]
    return edges, groups, floating


@command(
    "model.connections",
    "Connections",
    "Answer how the parts of the submodel being edited hold together: every join between two placements (which connectors, of what kind), the groups of parts joined to each other, largest first, and the floating parts, those in a group that neither stands on the ground nor joins the largest group. A model that is one group standing on the ground has none floating.",
    kind="read",
)
def connections(doc) -> dict:
    edges, groups, floating = _groups(doc)
    return {
        "joins": [{"a": a, "a_connector": i, "b": b, "b_connector": j, "kind": kind} for a, i, b, j, kind in edges],
        "groups": groups,
        "floating": floating,
    }


@command("select.floating", "Select Floating Parts", "Select the floating parts of the submodel being edited, as model.connections names them, so they can be joined or deleted; the selection is cleared when there are none.", kind="view")
def select_floating(doc) -> dict:
    _edges, _groups_found, floating = _groups(doc)
    doc.view["selection"] = list(floating)
    return {"selection": list(floating)}


@command(
    "part.free_connectors",
    "Free Connectors",
    "List each connector of the placements with its kind, where it is in LDraw axes, and whether it is free or taken, and by which placement's connector; for finding where the next part can go.",
    params=(args.ids_param(),),
    kind="read",
)
def free_connectors(doc, ids: list | None = None) -> dict:
    chosen = args.ids(doc, ids)
    edges, _everyone = _joins(doc)
    taken: dict[tuple[str, int], list] = {}
    for a, i, b, j, _kind in edges:
        taken.setdefault((a, i), []).append([b, j])
        taken.setdefault((b, j), []).append([a, i])
    hash_ = connect_host.hash_of(doc.model, doc.editing, fitting.stamp_of(doc))
    out = []
    for pid in chosen:
        placed = hash_.get(pid)
        for n, c in enumerate([] if placed is None else placed.model_connectors):
            out.append({"id": pid, "connector": n, "kind": c.kind, "position": list(c.position), "axis": list(c.axis), "free": (pid, n) not in taken, "joined_to": taken.get((pid, n), [])})
    return {"connectors": out, "free": sum(1 for c in out if c["free"]), "taken": sum(1 for c in out if not c["free"])}
