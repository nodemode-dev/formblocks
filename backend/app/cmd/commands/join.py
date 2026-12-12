import math

from app.cmd import args, fitting, placing
from app.cmd.commands.part import _moved
from app.cmd.registry import CommandError, Param, command
from app.connect import Pose, ground
from app.connect.connector import MATE_DISTANCE
from app.connect.held import turning
from app.connect.vec import IDENTITY, apply, column, cross, distance, dot, matmul, normalise, sub
from app.doc import transform
from app.mesh import placement_to_scene
from app.services import connect_host, picking

QUARTERS = (0.0, 90.0, 180.0, 270.0)
SQUARE = 0.01
BALL_KINDS = ("ball", "ball_socket")


def _hash(doc):
    return connect_host.hash_of(doc.model, doc.editing, fitting.stamp_of(doc))


def _placed(doc, hash_, pid: str):
    record = args.placement(doc, pid)
    if doc.model.find(record["part"]) is not None:
        raise CommandError("%s: a use of a submodel has no connectors of its own; join a part." % pid)
    if doc.model.where(pid)[0] != doc.editing:
        raise CommandError("%s is not in the submodel being edited." % pid)
    placed = hash_.get(pid)
    if placed is None or not placed.model_connectors:
        raise CommandError("%s has no connectors to join." % pid)
    return placed


def _connector(placed, index: int, name: str):
    if not 0 <= index < len(placed.model_connectors):
        raise CommandError("%s: %s is not one of %s's connectors, which are numbered 0 to %d." % (name, index, placed.key, len(placed.model_connectors) - 1))
    return placed.model_connectors[index]


def _turn_to(axis, target):
    a, b = normalise(axis), normalise(target)
    along = max(-1.0, min(1.0, dot(a, b)))
    if along > 1.0 - 1e-12:
        return IDENTITY
    if along < -1.0 + 1e-12:
        side = (1.0, 0.0, 0.0) if abs(a[0]) < 0.9 else (0.0, 0.0, 1.0)
        return turning(normalise(cross(a, side)), 180.0)
    return turning(normalise(cross(a, b)), math.degrees(math.acos(along)))


def _spins(rotation, frame, axis) -> list[float]:
    mine = [column(rotation, i) for i in range(3) if abs(dot(column(rotation, i), axis)) < SQUARE]
    theirs = [column(frame, i) for i in range(3) if abs(dot(column(frame, i), axis)) < SQUARE]
    if not mine or not theirs:
        return [0.0]
    c, u = mine[0], theirs[0]
    first = math.degrees(math.atan2(dot(cross(c, u), axis), dot(c, u)))
    return [(first + q + 180.0) % 360.0 - 180.0 for q in QUARTERS]


def _angle(turn) -> float:
    return math.degrees(math.acos(max(-1.0, min(1.0, (turn[0] + turn[4] + turn[8] - 1.0) / 2.0))))


def plan(a, b, lead, frame, registry):
    if a.kind in BALL_KINDS or b.kind in BALL_KINDS:
        targets = [None]
    else:
        targets = [(-b.axis[0], -b.axis[1], -b.axis[2]), b.axis]
    best = None
    for target in targets:
        base = IDENTITY if target is None else _turn_to(a.axis, target)
        for spin in [0.0] if target is None else _spins(matmul(base, lead), frame, normalise(target)):
            turn = matmul(turning(normalise(target), spin), base) if spin else base
            moved = a.placed(Pose(turn, sub(a.position, apply(turn, a.position))))
            found = registry.mate(moved, b)
            if found is None:
                continue
            change = _angle(turn)
            if best is None or change < best[2] - 1e-6:
                best = (turn, found.correction.translation, change)
    return best


def _free(hash_, placed, index: int, registry) -> bool:
    a = placed.model_connectors[index]
    lo = tuple(v - MATE_DISTANCE for v in a.position)
    hi = tuple(v + MATE_DISTANCE for v in a.position)
    for other in hash_.placements_near((lo, hi), MATE_DISTANCE):
        if other.key == placed.key:
            continue
        for b in other.model_connectors:
            if registry.pair(a.kind, b.kind):
                found = registry.mate(a, b)
                if found is not None and found.residual <= MATE_DISTANCE:
                    return False
    if registry.pair(a.kind, ground.KIND):
        _lattice, g = ground.nearest(a.position)
        found = registry.mate(a, g)
        if found is not None and found.residual <= MATE_DISTANCE:
            return False
    return True


@command(
    "part.connector_at",
    "Connector at Pointer",
    "Answer the part of the submodel being edited that a pointer ray meets, every connector it has (index, kind, place and axis in the window's scene axes, and whether something already joins it) and the index of the connector nearest the point the ray meets; for the join tool."
    " With kind, each connector also says whether it joins a connector of that kind (fits), and the nearest is the nearest that fits. Nothing when the ray meets no part.",
    params=(
        args.vector_param("origin", "The pointer ray's start in the window's scene axes (+Y up, LDU)."),
        args.vector_param("direction", "The pointer ray's direction in the window's scene axes."),
        Param("kind", "string", "A connector kind, such as anti_stud or ball_socket, to say which connectors join it.", False, 40),
    ),
    kind="read",
)
def connector_at(doc, origin: list, direction: list, kind: str | None = None) -> dict:
    stamp = fitting.stamp_of(doc)
    found = picking.pick(doc.model, doc.editing, origin, direction, skip=connect_host.hidden(doc.model, doc.editing, stamp), stamp=stamp, ground=False)
    if found is None or doc.model.find(doc.model.placement(found.key)["part"]) is not None:
        return {"on": None, "connectors": [], "nearest": None}
    hash_ = _hash(doc)
    placed = hash_.get(found.key)
    if placed is None or not placed.model_connectors:
        return {"on": found.key, "connectors": [], "nearest": None}
    registry = connect_host.service().registry
    if kind is not None and kind not in registry.names():
        raise CommandError("kind: %s is not a connector kind; the kinds are %s." % (kind, ", ".join(registry.names())))
    point = tuple(found.ldraw().point)
    fits = [kind is None or registry.pair(kind, c.kind) for c in placed.model_connectors]
    chosen = [i for i in range(len(placed.model_connectors)) if fits[i]]
    nearest = min(chosen, key=lambda i: (distance(placed.model_connectors[i].position, point), i), default=None)
    listed = []
    for i, c in enumerate(placed.model_connectors):
        entry = {
            "index": i,
            "kind": c.kind,
            "position": list(c.position),
            "scene": placing._scene_point(c.position),
            "axis": placing._scene_point(c.axis),
            "free": _free(hash_, placed, i, registry),
        }
        if kind is not None:
            entry["fits"] = fits[i]
        listed.append(entry)
    return {"on": found.key, "part": placed.info.name, "connectors": listed, "nearest": nearest}


@command(
    "part.join",
    "Join",
    "Move placements so that a connector of one of them joins a connector of another placement, turning them as little as joining needs: the moving connector's axis is brought onto the other's and the turn about it is squared to the other part; a ball joins a socket with no turn."
    " Moves the selection when it holds the part, else the part alone; refused when the two kinds do not join, or with the overlap check on when the moved parts would cut into others. One undo step.",
    params=(
        Param("part", "string", "The placement id, such as p12, whose connector moves.", True, 40),
        Param("connector", "integer", "That connector's index, from part.connector_at or part.connectors.", True),
        Param("to", "string", "The placement id to join it to; it does not move.", True, 40),
        Param("to_connector", "integer", "The index of the connector on that placement.", True),
        args.ids_param(),
    ),
)
def join(doc, part: str, connector: int, to: str, to_connector: int, ids: list | None = None) -> dict:
    moving, moves, change, shift, clashes = _joining(doc, part, connector, to, to_connector, ids)
    if clashes:
        raise CommandError("to: joining would overlap %s with the overlap check on, so nothing moved." % ", ".join("%s with %s by %s LDU" % (o.a, o.b, round(o.depth, 1)) for o in clashes))
    for pid, (matrix, where) in moves.items():
        p = doc.model.edit_placement(pid)
        p["rotation"], p["position"] = matrix, where
    doc.label = "Join %s to %s" % (args.count(len(moving)), to)
    return _moved(doc, moving) | {"turned": round(change, 3), "moved": [round(float(v), 4) + 0.0 for v in shift], "joined": [part, connector, to, to_connector]}


@command(
    "part.join_fit",
    "Join Preview",
    "Answer what part.join would do without doing it: where each moved placement would go, in LDraw's axes and in the window's scene axes, how far it turns, and whether the overlap check would refuse it and against which parts. For the join tool's preview.",
    params=(
        Param("part", "string", "The placement id, such as p12, whose connector moves.", True, 40),
        Param("connector", "integer", "That connector's index.", True),
        Param("to", "string", "The placement id to join it to.", True, 40),
        Param("to_connector", "integer", "The index of the connector on that placement.", True),
        args.ids_param(),
    ),
    kind="read",
)
def join_fit(doc, part: str, connector: int, to: str, to_connector: int, ids: list | None = None) -> dict:
    moving, moves, change, shift, clashes = _joining(doc, part, connector, to, to_connector, ids)
    out = []
    for pid, (matrix, where) in moves.items():
        scene = placement_to_scene(tuple(where), tuple(matrix))
        out.append({
            "id": pid,
            "position": [round(float(v), 4) + 0.0 for v in scene[:3, 3]],
            "rotation": [round(float(v), 9) + 0.0 for v in scene[:3, :3].reshape(9)],
            "ldraw": {"position": where, "rotation": matrix},
        })
    return {"moves": out, "turned": round(change, 3), "blocked": bool(clashes), "overlaps": [{"a": o.a, "b": o.b, "depth": round(o.depth, 3)} for o in clashes]}


def _joining(doc, part: str, connector: int, to: str, to_connector: int, ids: list | None):
    hash_ = _hash(doc)
    mover = _placed(doc, hash_, part)
    fixed = _placed(doc, hash_, to)
    a = _connector(mover, connector, "connector")
    b = _connector(fixed, to_connector, "to_connector")
    registry = connect_host.service().registry
    if not registry.pair(a.kind, b.kind):
        raise CommandError("connector: a %s does not join a %s, so nothing moved." % (a.kind.replace("_", " "), b.kind.replace("_", " ")))
    if ids:
        moving = args.ids(doc, ids)
    else:
        chosen = doc.view.get("selection") or []
        moving = list(chosen) if part in chosen else [part]
    if part not in moving:
        moving.append(part)
    if to in moving:
        raise CommandError("to: %s moves with %s, so it cannot be what they join to." % (to, part))
    found = plan(a, b, mover.pose.rotation, fixed.pose.rotation, registry)
    if found is None:
        raise CommandError("connector: %s's connector %d cannot be turned to join %s's connector %d." % (part, connector, to, to_connector))
    turn, shift, change = found
    moves = {}
    for pid in moving:
        record = doc.model.placement(pid)
        matrix, where = transform.turn_about(record["rotation"], record["position"], list(turn), list(a.position))
        moves[pid] = (transform.settle(matrix), transform.settle_place(transform.add(where, list(shift))))
    for pid, (matrix, where) in moves.items():
        args.position(where, "to")
    return moving, moves, change, shift, placing._turn_clashes(doc, moves, fitting.stamp_of(doc))
