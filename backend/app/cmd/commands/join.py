import math
from dataclasses import replace

from app.cmd import args, fitting, placing
from app.cmd.commands import part as part_commands
from app.cmd.commands.part import _moved
from app.cmd.registry import CommandError, Param, command
from app.connect import Overlap, Placed, Pose, ground, joined, neighbours, overlap_check, placed_box
from app.doc import views
from app.connect.connector import MATE_DISTANCE
from app.connect.held import turning
from app.connect.vec import IDENTITY, apply, column, cross, distance, dot, matmul, normalise, sub
from app.doc import transform
from app.mesh import placement_to_scene
from app.services import connect_host, picking

QUARTERS = (0.0, 90.0, 180.0, 270.0)


def _square_turns() -> list:
    from itertools import permutations, product

    found = []
    for order in permutations(range(3)):
        for signs in product((1.0, -1.0), repeat=3):
            m = [0.0] * 9
            for row, col in enumerate(order):
                m[row * 3 + col] = signs[row]
            det = m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6])
            if det > 0:
                found.append(tuple(m))
    return found


SQUARE_TURNS = _square_turns()
WAY = Param("way", "integer", "Which of the ways the pair can join, from 0, smallest turn first; part.join_fit and part.place_joined_fit say how many there are. 0 when left out.", False)
SQUARE = 0.01
BALL_KINDS = ("ball", "ball_socket")
BELOW_GROUND = 0.5
UNDERGROUND = 1000.0
PAST_LIMIT = 500.0
AWAY_FROM_REST = 0.01


def _away_from_rest(mine, theirs) -> float:
    from app.connect.kinds.ball import SOCKET, lean

    socket, ball = (mine, theirs) if mine.kind == SOCKET else (theirs, mine)
    seen = lean(socket, ball)
    return 0.0 if seen is None else round(AWAY_FROM_REST * (abs(seen.rise) + seen.side), 3)


def _past_limit(mine, theirs, who: str, holder: str) -> str | None:
    from app.connect.kinds.ball import SOCKET, lean
    from app.core import settings

    if not settings.store().get().get("ball_limits", True):
        return None
    socket, ball = (mine, theirs) if mine.kind == SOCKET else (theirs, mine)
    seen = lean(socket, ball)
    if seen is None or seen.within:
        return None
    return "%s would sit %s degrees to the side in the socket of %s, where at %s degrees of rise the socket allows %s; the library's socket limit stops it. Try another way round, or switch the limits off with joint.ball_limits." % (who, seen.side, holder, abs(seen.rise), seen.allowed)


def _a(kind: str) -> str:
    words = kind.replace("_", " ")
    return ("an " if words[:1] in "aeiou" else "a ") + words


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


def ways(a, b, lead, frame, registry) -> list:
    ball = a.kind in BALL_KINDS or b.kind in BALL_KINDS
    targets = [None] if ball else [(-b.axis[0], -b.axis[1], -b.axis[2]), b.axis]
    found_ways = []
    for target in targets:
        base = IDENTITY if target is None else _turn_to(a.axis, target)
        about = normalise(b.axis if target is None else target)
        spins = SQUARE_TURNS if target is None else _spins(matmul(base, lead), frame, about)
        for spin in spins:
            if target is None:
                turn = spin
            else:
                turn = matmul(turning(about, spin), base) if spin else base
            moved = a.placed(Pose(turn, sub(a.position, apply(turn, a.position))))
            found = registry.mate(moved, b)
            if found is None:
                continue
            tidy = tuple(round(v, 6) for v in turn)
            if any(tuple(round(v, 6) for v in w[0]) == tidy for w in found_ways):
                continue
            found_ways.append((turn, found.correction.translation, _angle(turn)))
    found_ways.sort(key=lambda w: (round(w[2], 6), [round(v, 6) for v in w[0]]))
    return found_ways


def plan(a, b, lead, frame, registry, way: int = 0, cuts=None):
    found = ways(a, b, lead, frame, registry)
    if not found:
        return None
    if cuts is not None and len(found) > 1:
        found.sort(key=lambda w: round(cuts(w[0], w[1]), 3))
    turn, shift, change = found[way % len(found)]
    return turn, shift, change, len(found)


def _cutting(doc, hash_, pieces, skip) -> float:
    always = replace(connect_host.options().overlap, enabled=True)
    deepest = 0.0
    for key, info, pose in pieces:
        box = placed_box(pose, info.shape.bounds)
        if box is not None and box[1][1] > BELOW_GROUND:
            deepest += UNDERGROUND + box[1][1]
        around = neighbours(hash_, info, pose, reach=0.0, exclude=skip)
        for found in overlap_check(info, pose, around, always, []):
            deepest += float(found.depth)
    return deepest


def _moved_pose(record_rotation, record_position, turn, about, shift):
    matrix, where = transform.turn_about(record_rotation, record_position, list(turn), list(about))
    return transform.settle(matrix), transform.settle_place(transform.add(where, list(shift)))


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
        Param("part", "string", "A library part, such as 3001.dat, to say which connectors join any connector of it; in place of kind.", False, 255),
    ),
    kind="read",
)
def connector_at(doc, origin: list, direction: list, kind: str | None = None, part: str | None = None) -> dict:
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
    kinds = None if kind is None else {kind}
    if part is not None:
        kinds = {c.kind for c in fitting.library_info(args.part_name(doc, part)).connectors}
    point = tuple(found.ldraw().point)
    fits = [kinds is None or any(registry.pair(k, c.kind) for k in kinds) for c in placed.model_connectors]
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
        if kinds is not None:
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
        WAY,
    ),
)
def join(doc, part: str, connector: int, to: str, to_connector: int, ids: list | None = None, way: int | None = None) -> dict:
    moving, moves, change, shift, clashes, count, limit = _joining(doc, part, connector, to, to_connector, ids, way or 0)
    if limit:
        raise CommandError("way: %s Nothing moved." % limit)
    if clashes:
        raise CommandError("to: joining would overlap %s with the overlap check on, so nothing moved." % ", ".join("%s with %s by %s LDU" % (o.a, o.b, round(o.depth, 1)) for o in clashes))
    for pid, (matrix, where) in moves.items():
        p = doc.model.edit_placement(pid)
        p["rotation"], p["position"] = matrix, where
    doc.label = "Join %s to %s" % (args.count(len(moving)), to)
    return _moved(doc, moving) | {"turned": round(change, 3), "moved": [round(float(v), 4) + 0.0 for v in shift], "joined": [part, connector, to, to_connector], "way": (way or 0) % count, "ways": count}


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
        WAY,
    ),
    kind="read",
)
def join_fit(doc, part: str, connector: int, to: str, to_connector: int, ids: list | None = None, way: int | None = None) -> dict:
    moving, moves, change, shift, clashes, count, limit = _joining(doc, part, connector, to, to_connector, ids, way or 0)
    out = [_pose_json(pid, matrix, where) for pid, (matrix, where) in moves.items()]
    return {"moves": out, "turned": round(change, 3), "way": (way or 0) % count, "ways": count, "blocked": bool(clashes or limit), "overlaps": _overlaps_json(clashes), "limit": limit}


def _pose_json(pid: str, matrix, where) -> dict:
    scene = placement_to_scene(tuple(where), tuple(matrix))
    return {
        "id": pid,
        "position": [round(float(v), 4) + 0.0 for v in scene[:3, 3]],
        "rotation": [round(float(v), 9) + 0.0 for v in scene[:3, :3].reshape(9)],
        "ldraw": {"position": list(where), "rotation": list(matrix)},
    }


def _overlaps_json(clashes) -> list:
    return [{"a": o.a, "b": o.b, "depth": round(o.depth, 3)} for o in clashes]


def _new_join(doc, part: str, to: str, to_connector: int, connector: int | None, way: int, rotation: list | None):
    name = args.part_name(doc, part)
    if doc.model.find(name) is not None:
        raise CommandError("part: %s is a submodel; a new part joined by its connector is a library part." % name)
    info = fitting.library_info(name)
    hash_ = _hash(doc)
    fixed = _placed(doc, hash_, to)
    b = _connector(fixed, to_connector, "to_connector")
    registry = connect_host.service().registry
    start = args.rotation(rotation)
    pose = Pose(tuple(float(v) for v in start), (0.0, 0.0, 0.0))
    own = [c.placed(pose) for c in info.connectors]
    fitting_ones = [i for i, c in enumerate(own) if registry.pair(c.kind, b.kind)]
    if not fitting_ones:
        raise CommandError("part: %s has no connector that joins %s, so nothing was placed." % (info.name, _a(b.kind)))
    if connector is None:
        foot = info.shape.footprint
        middle = foot.centre if foot is not None else (0.0, 0.0, 0.0)
        connector = min(fitting_ones, key=lambda i: (distance(info.connectors[i].position, middle), i))
    elif connector not in fitting_ones:
        raise CommandError("connector: %s's connector %s does not join %s; these do: %s." % (info.name, connector, _a(b.kind), ", ".join(str(i) for i in fitting_ones)))
    a = own[connector]
    skip = connect_host.hidden(doc.model, doc.editing, fitting.stamp_of(doc))

    def past(matrix, where) -> str | None:
        return _past_limit(info.connectors[connector].placed(Pose.from_ldraw(where, matrix)), b, "the new %s" % info.name, to)

    def cuts(turn, shift) -> bool:
        matrix, where = _moved_pose(start, [0.0, 0.0, 0.0], turn, a.position, shift)
        rest = _away_from_rest(info.connectors[connector].placed(Pose.from_ldraw(where, matrix)), b)
        return _cutting(doc, hash_, [("new", info, Pose.from_ldraw(where, matrix))], skip) + (PAST_LIMIT if past(matrix, where) else 0.0) + rest

    found = plan(a, b, pose.rotation, fixed.pose.rotation, registry, way, cuts)
    if found is None:
        raise CommandError("connector: %s's connector %d cannot be turned to join %s's connector %d." % (info.name, connector, to, to_connector))
    turn, shift, change, count = found
    matrix, where = _moved_pose(start, [0.0, 0.0, 0.0], turn, a.position, shift)
    args.position(where, "to")
    limit = past(matrix, where)
    if limit:
        return name, matrix, where, change, connector, fitting_ones, way % count, count, [], limit
    clashes = []
    if connect_host.options().overlap.enabled:
        final = Pose.from_ldraw(where, matrix)
        around = neighbours(hash_, info, final, reach=0.0, exclude=skip)
        placed = Placed.of("new", 0, final, info)
        clashes = [Overlap("new", o.b, o.depth) for o in overlap_check(info, final, around, connect_host.options().overlap, [o.key for o in around if joined(placed, o)])]
    return name, matrix, where, change, connector, fitting_ones, way % count, count, clashes, None


NEW_PARAMS = (
    Param("part", "string", "The library part's file name, such as 3001.dat, to place.", True, 255),
    Param("to", "string", "The placement id to join it to.", True, 40),
    Param("to_connector", "integer", "The index of the connector on that placement, from part.connector_at.", True),
    Param("connector", "integer", "The new part's connector to join by, from part.connectors; the joining one nearest the middle of its footprint when left out.", False),
    args.rotation_param(),
)


@command(
    "part.place_joined",
    "Place Joined",
    "Place a new library part with one of its connectors joined to a connector of a placement, turned as little as joining needs from the rotation given; it goes into the step shown and becomes the selection. Refused when no connector of the part joins that kind, or with the overlap check on when it would cut into other parts. One undo step.",
    params=(*NEW_PARAMS, Param("colour", "integer", "An LDraw colour code.", True), WAY),
)
def place_joined(doc, part: str, to: str, to_connector: int, colour: int, connector: int | None = None, rotation: list | None = None, way: int | None = None) -> dict:
    name, matrix, where, change, used, fitting_ones, chosen, count, clashes, limit = _new_join(doc, part, to, to_connector, connector, way or 0, rotation)
    if limit:
        raise CommandError("way: %s Nothing was placed." % limit)
    if clashes:
        raise CommandError("to: it would overlap %s with the overlap check on, so nothing was placed." % ", ".join("%s by %s LDU" % (o.b, round(o.depth, 1)) for o in clashes))
    pid = part_commands.put(doc, doc.editing, name, colour, where, matrix)
    return {"placement": views.placement_json(doc.model, pid), "connector": used, "connectors": fitting_ones, "way": chosen, "ways": count, "turned": round(change, 3)}


@command(
    "part.place_joined_fit",
    "Place Joined Preview",
    "Answer where part.place_joined would put a new part, in LDraw's and the window's scene axes, which of its connectors it joins by and which others could, how many ways the pair can join, and whether the overlap check would refuse it; changes nothing.",
    params=(*NEW_PARAMS, WAY),
    kind="read",
)
def place_joined_fit(doc, part: str, to: str, to_connector: int, connector: int | None = None, rotation: list | None = None, way: int | None = None) -> dict:
    name, matrix, where, change, used, fitting_ones, chosen, count, clashes, limit = _new_join(doc, part, to, to_connector, connector, way or 0, rotation)
    return {"part": name, "pose": _pose_json("new", matrix, where), "connector": used, "connectors": fitting_ones, "way": chosen, "ways": count, "turned": round(change, 3), "blocked": bool(clashes or limit), "overlaps": _overlaps_json(clashes), "limit": limit}


def _joining(doc, part: str, connector: int, to: str, to_connector: int, ids: list | None, way: int = 0):
    hash_ = _hash(doc)
    mover = _placed(doc, hash_, part)
    fixed = _placed(doc, hash_, to)
    a = _connector(mover, connector, "connector")
    b = _connector(fixed, to_connector, "to_connector")
    registry = connect_host.service().registry
    if not registry.pair(a.kind, b.kind):
        raise CommandError("connector: %s does not join %s, so nothing moved." % (_a(a.kind), _a(b.kind)))
    if ids:
        moving = args.ids(doc, ids)
    else:
        chosen = doc.view.get("selection") or []
        moving = list(chosen) if part in chosen else [part]
    if part not in moving:
        moving.append(part)
    if to in moving:
        raise CommandError("to: %s moves with %s, so it cannot be what they join to." % (to, part))
    skip = list(moving) + connect_host.hidden(doc.model, doc.editing, fitting.stamp_of(doc))
    infos = {pid: connect_host.service().info(doc.model.placement(pid)["part"]) for pid in moving if doc.model.find(doc.model.placement(pid)["part"]) is None}

    def past(turn, shift) -> str | None:
        if part not in infos:
            return None
        record = doc.model.placement(part)
        matrix, where = _moved_pose(record["rotation"], record["position"], turn, a.position, shift)
        return _past_limit(infos[part].connectors[connector].placed(Pose.from_ldraw(where, matrix)), b, part, to)

    def cuts(turn, shift) -> bool:
        pieces = []
        for pid, info in infos.items():
            record = doc.model.placement(pid)
            matrix, where = _moved_pose(record["rotation"], record["position"], turn, a.position, shift)
            pieces.append((pid, info, Pose.from_ldraw(where, matrix)))
        rest = 0.0
        if part in infos:
            record = doc.model.placement(part)
            matrix, where = _moved_pose(record["rotation"], record["position"], turn, a.position, shift)
            rest = _away_from_rest(infos[part].connectors[connector].placed(Pose.from_ldraw(where, matrix)), b)
        return _cutting(doc, hash_, pieces, skip) + (PAST_LIMIT if past(turn, shift) else 0.0) + rest

    found = plan(a, b, mover.pose.rotation, fixed.pose.rotation, registry, way, cuts)
    if found is None:
        raise CommandError("connector: %s's connector %d cannot be turned to join %s's connector %d." % (part, connector, to, to_connector))
    turn, shift, change, count = found
    moves = {}
    for pid in moving:
        record = doc.model.placement(pid)
        moves[pid] = _moved_pose(record["rotation"], record["position"], turn, a.position, shift)
    for pid, (matrix, where) in moves.items():
        args.position(where, "to")
    limit = past(turn, shift) or next(iter(placing.ball_leans(doc, moves, fitting.stamp_of(doc))), None)
    return moving, moves, change, shift, placing._turn_clashes(doc, moves, fitting.stamp_of(doc)), count, limit
