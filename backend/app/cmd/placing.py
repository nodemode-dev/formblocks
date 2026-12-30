from __future__ import annotations

import math
from collections import Counter
from dataclasses import dataclass, field

import numpy as np

from app.cmd import args, fitting
from app.cmd.registry import CommandError, Param
from app.connect import Fit, Overlap, Placed, Pose, box_overlap, joined, neighbours, overlap_check, placed_box
from app.doc import transform
from app.mesh import from_scene, hit_placed, placement_from_scene, placement_to_scene, to_scene
from app.services import connect_host, picking

DEEPER = 0.05


def ray_params() -> tuple[Param, ...]:
    return (
        args.vector_param("origin", "Where the pointer ray starts, in the window's scene axes (+Y up, LDU)."),
        args.vector_param("direction", "Which way the pointer ray goes, in the window's scene axes."),
    )


def held_param() -> Param:
    return Param("held", "integer", "The index of the part's connector the person holds it by, from part.connectors; the anti-stud nearest the middle of its underside when left out.", False)


def scene_rotation_param() -> Param:
    return Param("rotation", "array", "The part's 3 by 3 rotation in the window's scene axes, nine numbers row by row; the identity when left out.", False, 9, items="number", min_items=9)


@dataclass(frozen=True)
class Attempt:
    part: str
    rotation: list
    picked: picking.Picked | None
    tried: Fit | None
    final: Fit | None

    @property
    def blocked(self) -> bool:
        return self.final is not None and self.final.blocked

    def on(self) -> str | None:
        found = self.tried
        if found is None or found.pose is None:
            return None
        if found.seat is not None and found.seat.pairs:
            counts = Counter(pair.key for pair in found.seat.pairs)
            best = max(counts.items(), key=lambda item: (item[1], item[0] is not None))[0]
            return best or "ground"
        if self.picked is None or self.picked.on_ground:
            return "ground"
        return self.picked.key


def ldraw_rotation(given: list | None) -> list:
    if given is None:
        return list(args.rotation(None))
    args.rotation(given)
    transform = np.eye(4)
    transform[:3, :3] = np.asarray(given, dtype=np.float64).reshape(3, 3)
    return [float(v) for v in placement_from_scene(transform)[1]]


def grip(info, held: int | None):
    if held is None:
        return None
    if held < 0 or held >= len(info.connectors):
        raise CommandError("held: %s has connectors 0 to %d; %d is not one of them." % (info.name, len(info.connectors) - 1, held))
    return info.connectors[held].position


def attempt(doc, key: str, part: str, origin: list, direction: list, rotation: list | None = None, held: int | None = None, ids=(), snap=None, stamp=None, turn: list | None = None) -> Attempt:
    name = args.part_name(doc, part)
    if doc.model.find(name) is not None:
        raise CommandError("part: %s is a submodel; placing at the pointer seats library parts." % name)
    info = fitting.library_info(name)
    turn = ldraw_rotation(rotation) if turn is None else list(turn)
    if not any(abs(float(v)) > 1e-12 for v in direction):
        raise CommandError("direction: the pointer ray needs a direction that is not zero.")
    skip = list(ids) + connect_host.hidden(doc.model, key, stamp)
    picked = picking.pick(doc.model, key, origin, direction, skip=skip, stamp=stamp)
    if picked is None:
        return Attempt(name, turn, None, None, None)
    tried, final = fitting.attempt(doc, key, info, turn, hit=picked.ldraw(), grip=grip(info, held), snap=snap, exclude=ids, stamp=stamp)
    return Attempt(name, turn, picked, tried, final)


@dataclass(frozen=True)
class Drag:
    grab: str
    ids: list
    found: Attempt
    moves: dict
    clashes: tuple = ()
    lead: str = ""
    lifted: float = 0.0
    held: int | None = None

    @property
    def blocked(self) -> bool:
        return self.found.blocked or bool(self.clashes)


def dragged(doc, key: str, grab: str, ids) -> list:
    record = args.placement(doc, grab, "grab")
    where = doc.model.where(grab)
    if where is None or where[0] != key:
        raise CommandError("grab: %s is not in the submodel being edited, and only its placements can be dragged." % grab)
    if doc.model.find(record["part"]) is not None:
        raise CommandError("grab: %s is a use of a submodel, which has no connectors to seat by; move it with part.move." % grab)
    chosen = args.ids(doc, ids, "ids") if ids else (doc.selection() if grab in doc.selection() else [grab])
    if grab not in chosen:
        chosen = [grab, *chosen]
    for pid in chosen:
        found = doc.model.where(pid)
        if found is None or found[0] != key:
            raise CommandError("ids: %s is not in the submodel being edited, so it cannot move with the drag." % pid)
    return chosen


LEVEL = 0.5


def _bottom(doc, pid: str, pose: Pose) -> float | None:
    box = placed_box(pose, connect_host.service().info(doc.model.placement(pid)["part"]).shape.bounds)
    return None if box is None else box[1][1]


def _lead(doc, poses: dict, grab: str) -> str:
    bottoms = {pid: b for pid, pose in poses.items() if (b := _bottom(doc, pid, pose)) is not None}
    if not bottoms or bottoms.get(grab, float("-inf")) >= max(bottoms.values()) - LEVEL:
        return grab
    return max(bottoms, key=lambda pid: (bottoms[pid], pid == grab))


def held_at(doc, grab: str, origin: list, direction: list) -> int | None:
    record = doc.model.placement(grab)
    info = connect_host.service().info(record["part"])
    shape = picking.triangles(record["part"])
    if not info.connectors or shape is None:
        return None
    pose = Pose.from_ldraw(record["position"], record["rotation"])
    found = hit_placed(shape, pose.translation, pose.rotation, origin, direction)
    if found is None:
        return None
    point = from_scene(np.asarray([found.point], dtype=np.float64))[0]
    local = pose.inverse().point(tuple(float(v) for v in point))
    return min(range(len(info.connectors)), key=lambda i: (math.dist(info.connectors[i].position, local), i))


def drag(doc, key: str, grab: str, origin: list, direction: list, rotation: list | None = None, held: int | None = None, ids=None, snap=None, stamp=None, copy: bool = False, press: list | None = None) -> Drag:
    if held is None and press is not None:
        held = held_at(doc, grab, press[0], press[1])
    chosen = dragged(doc, key, grab, ids)
    before = {pid: Pose.from_ldraw(doc.model.placement(pid)["position"], doc.model.placement(pid)["rotation"]) for pid in chosen}
    spin = Pose()
    if rotation is not None:
        spin = Pose(tuple(ldraw_rotation(rotation))).compose(Pose(before[grab].rotation).inverse())
    lead = _lead(doc, {pid: Pose(spin.rotation).compose(pose) for pid, pose in before.items()}, grab)
    turn = list(Pose(spin.rotation).compose(before[lead]).rotation)
    found = attempt(doc, key, doc.model.placement(lead)["part"], origin, direction, None, held if lead == grab else None, () if copy else chosen, snap, stamp, turn)
    pose = None if found.tried is None else found.tried.pose
    if pose is None:
        return Drag(grab, chosen, found, {}, lead=lead, held=held)
    rigid = pose.compose(before[lead].inverse())
    moved = {pid: pose if pid == lead else rigid.compose(before[pid]) for pid in chosen}
    lowest = max((b for pid, p in moved.items() if (b := _bottom(doc, pid, p)) is not None), default=0.0) if floor_on() else 0.0
    lifted = lowest if lowest > 1e-6 else 0.0
    moves = {pid: Pose(tuple(round(v, 9) + 0.0 for v in p.rotation), tuple(round(v, 3) + 0.0 for v in p.moved((0.0, -lifted, 0.0)).translation)) for pid, p in moved.items()}
    clashes = () if found.blocked else _clashes(doc, key, moves, "" if lifted else lead, stamp, () if copy else list(moves))
    return Drag(grab, chosen, found, moves, clashes, lead, round(lifted, 3), held)


def _clashes(doc, key: str, moves: dict, grab: str, stamp, staying_out) -> tuple:
    if len(moves) < 2 or not connect_host.options().overlap.enabled:
        return ()
    hash_ = connect_host.hash_of(doc.model, key, stamp)
    held = connect_host.service()
    found = []
    for pid, pose in moves.items():
        if pid == grab:
            continue
        placed = Placed.of(pid, 0, pose, held.info(doc.model.placement(pid)["part"]))
        for other in neighbours(hash_, placed.info, pose, reach=0.0, exclude=list(staying_out)):
            if joined(placed, other):
                continue
            depth = box_overlap(placed.info, pose, other.info, other.pose)
            if depth is not None:
                found.append(Overlap(pid, other.key, depth))
    return tuple(found)


def drag_answer(found: Drag) -> dict:
    out = answer(found.found) | {"grab": found.grab, "lead": found.lead, "lifted": found.lifted, "ids": found.ids, "blocked": found.blocked, "held": found.held}
    out["overlaps"] = out["overlaps"] + [item.as_dict() for item in found.clashes]
    moves = []
    for pid, pose in found.moves.items():
        transform = placement_to_scene(tuple(pose.translation), tuple(pose.rotation))
        moves.append({
            "id": pid,
            "position": [round(float(v), 4) + 0.0 for v in transform[:3, 3]],
            "rotation": [round(float(v), 9) + 0.0 for v in transform[:3, :3].reshape(9)],
            "ldraw": {"position": list(pose.translation), "rotation": list(pose.rotation)},
        })
    out["moves"] = moves
    return out


def _scene_point(point) -> list:
    return [round(float(v), 4) + 0.0 for v in to_scene(np.asarray([point], dtype=np.float64))[0]]


def answer(found: Attempt) -> dict:
    pose = None if found.tried is None else found.tried.pose
    out: dict = {"part": found.part, "position": None, "rotation": None, "snapped": False, "blocked": found.blocked, "on": found.on()}
    if pose is None:
        out |= {"ldraw": None, "marks": [], "joined": 0, "overlaps": []}
        return out
    transform = placement_to_scene(tuple(pose.translation), tuple(pose.rotation))
    out["position"] = [round(float(v), 4) + 0.0 for v in transform[:3, 3]]
    out["rotation"] = [round(float(v), 9) + 0.0 for v in transform[:3, :3].reshape(9)]
    out["snapped"] = found.tried.seated and not found.blocked
    seat = found.tried.seat
    out["ldraw"] = {"position": list(pose.translation), "rotation": list(pose.rotation)}
    out["marks"] = [] if seat is None else [_scene_point(point) for point in seat.marks]
    out["joined"] = 0 if seat is None else len(seat.pairs)
    out["overlaps"] = [] if found.final is None else [item.as_dict() for item in found.final.overlaps]
    return out


DEPTH = 32


def _corners(lo, hi, matrix, position) -> np.ndarray:
    points = np.asarray([(x, y, z) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])], dtype=np.float64)
    return points @ np.asarray(matrix, dtype=np.float64).reshape(3, 3).T + np.asarray(position, dtype=np.float64)


def _points(doc, part: str, matrix, position, depth: int = 0, exact: bool = True) -> np.ndarray:
    key = doc.model.find(part)
    if key is not None:
        if depth > DEPTH:
            return np.zeros((0, 3))
        found = [_points(doc, p["part"], transform.mat_mul(matrix, p["rotation"]), transform.add(transform.mat_vec(matrix, p["position"]), position), depth + 1, exact) for p in (doc.model.placement(i) for i in doc.model.ids(key)) if not p["hidden"]]
        return np.concatenate(found) if found else np.zeros((0, 3))
    shape = picking.triangles(part) if exact else None
    if shape is not None and len(shape):
        local = from_scene(np.concatenate([shape.first, shape.first + shape.one, shape.first + shape.two]))
        return local @ np.asarray(matrix, dtype=np.float64).reshape(3, 3).T + np.asarray(position, dtype=np.float64)
    try:
        bounds = connect_host.service().info(part).shape.bounds
    except Exception:
        bounds = None
    if bounds is None:
        return np.asarray([position], dtype=np.float64)
    return _corners(bounds[0], bounds[1], matrix, position)


def _lowest(doc, poses: dict) -> float | None:
    lows = [float(found[:, 1].max()) for pid, (matrix, position) in poses.items() if len(found := _points(doc, doc.model.placement(pid)["part"], matrix, position))]
    return max(lows) if lows else None


def pivot_box(doc, ids: list) -> tuple[list, list] | None:
    found = [_points(doc, doc.model.placement(pid)["part"], doc.model.placement(pid)["rotation"], doc.model.placement(pid)["position"], exact=False) for pid in ids]
    found = [f for f in found if len(f)]
    if not found:
        return None
    every = np.concatenate(found)
    return [float(v) for v in every.min(axis=0)], [float(v) for v in every.max(axis=0)]


UPRIGHT = 0.999


def footing_of(doc, ids: list):
    from app.connect import footing

    keys = {doc.model.where(pid)[0] for pid in ids}
    if len(keys) != 1 or any(doc.model.find(doc.model.placement(pid)["part"]) is not None for pid in ids):
        return None
    key = keys.pop()
    stamp = fitting.stamp_of(doc)
    return footing(connect_host.hash_of(doc.model, key, stamp), ids, exclude=connect_host.hidden(doc.model, key, stamp))


def seat_centre(doc, ids: list, box: tuple[list, list] | None) -> list | None:
    found = footing_of(doc, ids)
    upright = [] if found is None else [p for p, axis in found.seats if abs(axis[1]) >= UPRIGHT]
    if box is None or not upright:
        return None
    xs = sorted({round(p[0], 3) for p in upright})
    zs = sorted({round(p[2], 3) for p in upright})
    return [(xs[0] + xs[-1]) / 2, (box[0][1] + box[1][1]) / 2, (zs[0] + zs[-1]) / 2]


def ball_of(doc, ids: list) -> list | None:
    found = footing_of(doc, ids)
    if found is None or not found.balls:
        return None
    first = found.balls[0]
    if any(math.dist(first, other) > 0.5 for other in found.balls[1:]):
        return None
    return [float(v) for v in first]


def hinge_of(doc, ids: list) -> tuple[list, list] | None:
    try:
        from app.connect import hinge_axes
    except ImportError:
        return None
    if len(ids) != 1 or doc.model.find(doc.model.placement(ids[0])["part"]) is not None:
        return None
    key = doc.model.where(ids[0])[0]
    found = hinge_axes(connect_host.hash_of(doc.model, key, fitting.stamp_of(doc)), ids[0])
    if not found:
        return None
    return [float(v) for v in found[0].point_ldraw], [float(v) for v in found[0].direction_ldraw]


@dataclass(frozen=True)
class Turned:
    ids: list
    axis: list
    degrees: float
    about: list
    moves: dict
    lifted: float
    clashes: tuple
    limits: tuple = ()

    @property
    def blocked(self) -> bool:
        return bool(self.clashes or self.limits)


def turn(doc, ids: list, axis: list, degrees: float, about: list, stamp=None) -> Turned:
    spin = transform.turn_by(axis, degrees)
    exact = transform.exact(axis, degrees)
    before = {pid: (doc.model.placement(pid)["rotation"], doc.model.placement(pid)["position"]) for pid in ids}
    after = {}
    for pid, (matrix, position) in before.items():
        turned, where = transform.turn_about(matrix, position, spin, about)
        after[pid] = (turned if exact else transform.settle(turned), where)
    if not floor_on():
        moves = {pid: (matrix, transform.settle_place(where)) for pid, (matrix, where) in after.items()}
        return Turned(list(ids), list(axis), float(degrees), list(about), moves, 0.0, _turn_clashes(doc, moves, stamp), tuple(ball_leans(doc, moves, stamp)))
    was, now = _lowest(doc, before), _lowest(doc, after)
    floor = max(0.0, was if was is not None else 0.0)
    lifted = now - floor if now is not None and now > floor + 1e-6 else 0.0
    if lifted and on_hinge(doc, ids, axis, about):
        moves = {pid: (matrix, transform.settle_place(where)) for pid, (matrix, where) in after.items()}
        if not connect_host.options().overlap.enabled:
            return Turned(list(ids), list(axis), float(degrees), list(about), moves, 0.0, (), tuple(ball_leans(doc, moves, stamp)))
        return Turned(list(ids), list(axis), float(degrees), list(about), moves, 0.0, (Overlap(ids[0], "ground", round(lifted, 3)),))
    moves = {pid: (matrix, transform.settle_place(transform.add(where, (0.0, -lifted, 0.0)))) for pid, (matrix, where) in after.items()}
    return Turned(list(ids), list(axis), float(degrees), list(about), moves, round(lifted, 3) + 0.0, _turn_clashes(doc, moves, stamp), tuple(ball_leans(doc, moves, stamp)))


def floor_on() -> bool:
    from app.core import settings

    return bool(settings.store().get().get("floor", True))


def leans_of(doc, moves: dict, stamp=None) -> list:
    from app.connect.kinds.ball import BALL, SOCKET, lean

    service = connect_host.service()
    found = []
    for key in {doc.model.where(pid)[0] for pid in moves}:
        hash_ = connect_host.hash_of(doc.model, key, stamp)
        for pid, (matrix, position) in moves.items():
            part = doc.model.placement(pid)["part"]
            if doc.model.where(pid)[0] != key or doc.model.find(part) is not None:
                continue
            placed = Placed.of(pid, 0, Pose.from_ldraw(position, matrix), service.info(part))
            for mine in placed.model_connectors:
                if mine.kind not in (BALL, SOCKET):
                    continue
                for other in hash_.placements_near((mine.position, mine.position), 0.5):
                    if other.key in moves:
                        continue
                    for theirs in other.model_connectors:
                        if math.dist(theirs.position, mine.position) > 0.5:
                            continue
                        socket, ball, holder = (mine, theirs, pid) if mine.kind == SOCKET else (theirs, mine, other.key)
                        seen = lean(socket, ball)
                        if seen is not None:
                            found.append((pid, other.key, holder, seen))
    return found


def ball_leans(doc, moves: dict, stamp=None) -> list:
    from app.core import settings

    if not settings.store().get().get("ball_limits", True):
        return []
    return [
        "%s would hold the ball %s degrees to the side in the socket of %s, where at %s degrees of rise the socket allows %s; the library's socket limit stops it (joint.ball_limits switches the limits off)." % (pid, seen.side, holder, abs(seen.rise), seen.allowed)
        if abs(seen.rise) <= 95.5
        else "%s would turn the ball %s degrees past upright toward the back of the socket of %s, which the socket's slot does not allow (joint.ball_limits switches the limits off)." % (pid, round(abs(seen.rise) - 90, 1), holder)
        for pid, other, holder, seen in leans_of(doc, moves, stamp)
        if not seen.within
    ]


def on_hinge(doc, ids: list, axis: list, about: list) -> bool:
    ball = ball_of(doc, ids)
    if ball is not None and math.dist(ball, about) < 0.5:
        return True
    hinge = hinge_of(doc, ids)
    if hinge is None:
        return False
    point, direction = hinge
    line = transform.unit(direction)
    offset = transform.sub(about, point)
    along = sum(offset[i] * line[i] for i in range(3))
    off_line = math.sqrt(max(0.0, sum(v * v for v in offset) - along * along))
    return off_line < 0.5 and abs(abs(sum(transform.unit(axis)[i] * line[i] for i in range(3))) - 1.0) < 1e-6


def _turn_clashes(doc, moves: dict, stamp) -> tuple:
    if not connect_host.options().overlap.enabled:
        return ()
    held = connect_host.service()
    opts = connect_host.options().overlap
    found = []
    for key in {doc.model.where(pid)[0] for pid in moves}:
        hash_ = connect_host.hash_of(doc.model, key, stamp)
        skip = list(moves) + connect_host.hidden(doc.model, key, stamp)
        for pid, (matrix, position) in moves.items():
            now = doc.model.placement(pid)
            part = now["part"]
            if doc.model.where(pid)[0] != key or doc.model.find(part) is not None:
                continue
            info = held.info(part)
            already = {}
            start = Pose.from_ldraw(now["position"], now["rotation"])
            near = neighbours(hash_, info, start, reach=0.0, exclude=skip)
            for o in overlap_check(info, start, near, opts, [o.key for o in near if joined(Placed.of(pid, 0, start, info), o)]):
                already[o.b] = max(already.get(o.b, 0.0), o.depth)
            pose = Pose.from_ldraw(position, matrix)
            placed = Placed.of(pid, 0, pose, info)
            around = neighbours(hash_, info, pose, reach=0.0, exclude=skip)
            found.extend(
                Overlap(pid, o.b, o.depth)
                for o in overlap_check(info, pose, around, opts, [o.key for o in around if joined(placed, o)])
                if o.depth > already.get(o.b, -1.0) + DEEPER
            )
    return tuple(found)


@dataclass(frozen=True)
class Copied:
    part: str
    colour: int
    position: list
    rotation: list
    use: bool
    pivot: list | None = None
    looks: dict = field(default_factory=dict)


def _part_bottom(part: str, pose: Pose) -> float | None:
    box = placed_box(pose, connect_host.service().info(part).shape.bounds)
    return None if box is None else box[1][1]


def paste(doc, key: str, items: list, origin: list, direction: list, rotation: list | None = None, held: int | None = None, snap=None, stamp=None) -> Drag:
    names = {"c%d" % (i + 1): item for i, item in enumerate(items)}
    before = {cid: Pose.from_ldraw(item.position, item.rotation) for cid, item in names.items()}
    parts = [cid for cid, item in names.items() if not item.use]
    if not parts:
        raise CommandError("text: the lines hold only uses of submodels, which cannot be held under the pointer; paste them with delta instead.")
    bottoms = {cid: b for cid in parts if (b := _part_bottom(names[cid].part, before[cid])) is not None}
    lead = max(bottoms, key=lambda cid: (bottoms[cid], -int(cid[1:]))) if bottoms else parts[0]
    spin = Pose()
    if rotation is not None:
        spin = Pose(tuple(ldraw_rotation(rotation))).compose(Pose(before[lead].rotation).inverse())
    turn = list(Pose(spin.rotation).compose(before[lead]).rotation)
    found = attempt(doc, key, names[lead].part, origin, direction, None, held, (), snap, stamp, turn)
    pose = None if found.tried is None else found.tried.pose
    if pose is None:
        return Drag(lead, list(names), found, {}, lead=lead, held=held)
    rigid = pose.compose(before[lead].inverse())
    moved = {cid: pose if cid == lead else rigid.compose(before[cid]) for cid in names}
    lowest = max((b for cid in parts if (b := _part_bottom(names[cid].part, moved[cid])) is not None), default=0.0) if floor_on() else 0.0
    lifted = lowest if lowest > 1e-6 else 0.0
    moves = {cid: Pose(tuple(round(v, 9) + 0.0 for v in p.rotation), tuple(round(v, 3) + 0.0 for v in p.moved((0.0, -lifted, 0.0)).translation)) for cid, p in moved.items()}
    clashes = () if found.blocked else _pasted_clashes(doc, key, {cid: moves[cid] for cid in parts}, names, "" if lifted else lead, stamp)
    return Drag(lead, list(names), found, moves, clashes, lead, round(lifted, 3), held)


def _pasted_clashes(doc, key: str, moves: dict, names: dict, lead: str, stamp) -> tuple:
    if not connect_host.options().overlap.enabled:
        return ()
    hash_ = connect_host.hash_of(doc.model, key, stamp)
    held = connect_host.service()
    found = []
    for cid, pose in moves.items():
        if cid == lead:
            continue
        placed = Placed.of(cid, 0, pose, held.info(names[cid].part))
        for other in neighbours(hash_, placed.info, pose, reach=0.0, exclude=[]):
            if joined(placed, other):
                continue
            depth = box_overlap(placed.info, pose, other.info, other.pose)
            if depth is not None:
                found.append(Overlap(cid, other.key, depth))
    return tuple(found)


def refuse_copies(doc, items: list, delta: list, stamp, field: str, verb: str) -> None:
    names = {"c%d" % (i + 1): item for i, item in enumerate(items)}
    if not connect_host.options().overlap.enabled:
        return
    opts = connect_host.options().overlap
    hash_ = connect_host.hash_of(doc.model, doc.editing, stamp)
    clashes = []
    for cid, item in names.items():
        if item.use:
            continue
        info = connect_host.service().info(item.part)
        pose = Pose.from_ldraw(tuple(transform.add(item.position, delta)), tuple(item.rotation))
        placed = Placed.of(cid, 0, pose, info)
        around = neighbours(hash_, info, pose, reach=0.0)
        clashes.extend(overlap_check(info, pose, around, opts, [o.key for o in around if joined(placed, o)]))
    if clashes:
        raise CommandError("%s: the copies would overlap %s with the overlap check on, so nothing was %s." % (field, ", ".join("%s by %s LDU" % (o.b, round(o.depth, 1)) for o in clashes), verb))


def paste_answer(found: Drag, items: list) -> dict:
    out = drag_answer(found)
    names = {"c%d" % (i + 1): item for i, item in enumerate(items)}
    for move in out["moves"]:
        item = names[move["id"]]
        move["part"], move["colour"] = item.part, item.colour
    return out


def overlaps_after(doc, moves: dict, stamp=None) -> tuple:
    return _turn_clashes(doc, moves, stamp)


def turn_answer(found: Turned) -> dict:
    moves = []
    for pid, (matrix, position) in found.moves.items():
        scene = placement_to_scene(tuple(position), tuple(matrix))
        moves.append({
            "id": pid,
            "position": [round(float(v), 4) + 0.0 for v in scene[:3, 3]],
            "rotation": [round(float(v), 9) + 0.0 for v in scene[:3, :3].reshape(9)],
            "ldraw": {"position": list(position), "rotation": list(matrix)},
        })
    return {
        "ids": found.ids, "axis": found.axis, "angle": found.degrees, "about": found.about,
        "lifted": found.lifted, "up": _scene_point((0.0, -found.lifted, 0.0)),
        "blocked": found.blocked, "overlaps": [item.as_dict() for item in found.clashes], "limits": list(found.limits), "moves": moves,
    }
