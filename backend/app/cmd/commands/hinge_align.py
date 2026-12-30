from __future__ import annotations

import math

import numpy as np

from app.cmd import args, fitting, linkage, placing
from app.cmd.commands.build import _joins
from app.cmd.commands.join import WAY, _connector, _overlaps_json, _pose_json
from app.cmd.commands.part import _moved
from app.cmd.registry import CommandError, Param, command
from app.connect.connector import MATE_DISTANCE
from app.connect.vec import Pose
from app.doc import transform
from app.services import connect_host

PARAMS = (
    Param("part", "string", "The placement id, such as p12, at the free end of the chain, whose connector moves.", True, 40),
    Param("connector", "integer", "That connector's index, from part.connector_at or part.connectors.", True),
    Param("to", "string", "The placement id to bring it to; it stays.", True, 40),
    Param("to_connector", "integer", "The index of the connector on that placement.", True),
    WAY,
)


def _aligned(doc, part: str, connector: int, to: str, to_connector: int, way: int) -> tuple:
    if part == to:
        raise CommandError("to: give two different placements.")
    for pid, name in ((part, "part"), (to, "to")):
        args.placement(doc, pid, name)
    edges, everyone = _joins(doc)
    for pid in (part, to):
        if pid not in everyone or not everyone[pid].model_connectors:
            raise CommandError("%s has no connectors in the submodel being edited." % pid)
    a, b = _connector(everyone[part], connector, "connector"), _connector(everyone[to], to_connector, "to_connector")
    registry = connect_host.service().registry
    if not registry.pair(a.kind, b.kind):
        raise CommandError("connector: %s's connector %d (%s) does not join %s's connector %d (%s)." % (part, connector, a.kind, to, to_connector, b.kind))
    edges = [e for e in edges if {(e[0], e[1]), (e[2], e[3])} != {(part, connector), (to, to_connector)}]
    try:
        row = linkage.chain(edges, everyone, registry, part, to)
    except linkage.LinkageProblem as err:
        raise CommandError(str(err)) from None
    along = registry.spans(a.kind) or registry.spans(b.kind)
    found, nearest = linkage.solutions(row, np.array(a.position, dtype=float), np.array(a.axis, dtype=float), np.array(b.position, dtype=float), np.array(b.axis, dtype=float), along)
    model = doc.model
    places = {}
    for pid in set().union(*row.pieces):
        p, m = model.placement(pid), np.eye(4)
        m[:3, :3], m[:3, 3] = np.array(p["rotation"], dtype=float).reshape(3, 3), p["position"]
        places[pid] = m
    ways = []
    for angles in found:
        put = {pid: (transform.settle([float(v) for v in m[:3, :3].ravel()]), transform.settle_place([float(v) for v in m[:3, 3]])) for pid, m in linkage.moves(row, angles, places).items()}
        now = lambda pid: Pose.from_ldraw(put[pid][1], put[pid][0]) if pid in put else everyone[pid].pose
        meets = registry.mate(everyone[part].info.connectors[connector].placed(now(part)), everyone[to].info.connectors[to_connector].placed(now(to)))
        if meets is not None and meets.residual <= MATE_DISTANCE:
            ways.append((put, angles))
    if not ways:
        far = "their ends come within %.1f LDU of each other at best" % nearest if nearest > linkage.NEAR * 2 else "the two would face the wrong way or miss each other along the axis"
        raise CommandError("to: turning the hinges between them does not join them: %s." % far)
    put, angles = ways[way % len(ways)]
    clashes = placing.overlaps_after(doc, put, fitting.stamp_of(doc))
    return put, row.joints, angles, clashes, len(ways)


def _told(joints, angles) -> list[dict]:
    return [{"point": [round(float(c), 3) + 0.0 for c in j.point], "axis": [round(float(c), 6) + 0.0 for c in j.axis], "angle": round(math.degrees(float(a)), 3) + 0.0} for j, a in zip(joints, angles)]


@command(
    "part.hinge_align",
    "Align Hinges",
    "Close a linkage: turn the hinges, pins, clips and ball joints that already lie between two parts so that a connector at the free end meets a connector of the other, as when a connecting rod has to find its crank. Everything that hangs on a joint turns with it, nothing is taken off its hinge, and the piece of the chain with most parts, such as a machine's frame, stays where it is. There are often two ways, an elbow bent one way or the other: way 0 turns least. Refused when the joints cannot reach, when they are part of a closed loop, or when the overlap check is on and the parts would cut into others. One undo step.",
    params=PARAMS,
)
def hinge_align(doc, part: str, connector: int, to: str, to_connector: int, way: int | None = None) -> dict:
    put, joints, angles, clashes, count = _aligned(doc, part, connector, to, to_connector, way or 0)
    if clashes:
        raise CommandError("to: turning the hinges would overlap %s with the overlap check on, so nothing turned." % ", ".join("%s with %s by %s LDU" % (o.a, o.b, round(o.depth, 1)) for o in clashes[:6]))
    for pid, (matrix, where) in put.items():
        p = doc.model.edit_placement(pid)
        p["rotation"], p["position"] = matrix, where
    doc.label = "Align hinges of %s" % args.count(len(put))
    return _moved(doc, sorted(put)) | {"joints": _told(joints, angles), "joined": [part, connector, to, to_connector], "way": (way or 0) % count, "ways": count}


@command(
    "part.hinge_align_fit",
    "Hinge Preview",
    "Answer what part.hinge_align would do without doing it: where each part would go, in LDraw's axes and in the window's scene axes, the angle of every joint, how many ways there are, and whether the overlap check would refuse it.",
    params=PARAMS,
    kind="read",
)
def hinge_align_fit(doc, part: str, connector: int, to: str, to_connector: int, way: int | None = None) -> dict:
    put, joints, angles, clashes, count = _aligned(doc, part, connector, to, to_connector, way or 0)
    return {"moves": [_pose_json(pid, matrix, where) for pid, (matrix, where) in put.items()], "joints": _told(joints, angles), "way": (way or 0) % count, "ways": count, "blocked": bool(clashes), "overlaps": _overlaps_json(clashes)}
