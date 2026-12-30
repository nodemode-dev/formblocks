from __future__ import annotations

import math
from dataclasses import dataclass, field

DOWN = (0.0, -1.0, 0.0)
STRAIGHT = 0.92
PULL = 1.5
PULL_MIN = 24.0
PULL_MAX = 160.0


@dataclass
class Plan:
    offsets: dict = field(default_factory=dict)
    arrows: list = field(default_factory=list)
    along: tuple | None = None
    sub: dict | None = None

    def as_spec(self) -> dict:
        return {"offsets": self.offsets, "arrows": self.arrows}


def _scene(v) -> list:
    return [round(v[0], 3) + 0.0, round(-v[1], 3) + 0.0, round(-v[2], 3) + 0.0]


def _sub(a, b) -> tuple:
    return tuple(a[i] - b[i] for i in range(3))


def _add(a, b, k=1.0) -> tuple:
    return tuple(a[i] + k * b[i] for i in range(3))


def _dot(a, b) -> float:
    return sum(a[i] * b[i] for i in range(3))


def _unit(v) -> tuple | None:
    n = math.sqrt(_dot(v, v))
    return None if n < 1e-9 else tuple(c / n for c in v)


def _centre(box) -> tuple | None:
    return None if box is None else tuple((box[0][i] + box[1][i]) / 2 for i in range(3))


def _reach(box, along) -> float:
    if box is None:
        return PULL_MIN
    size = sum(abs(along[i]) * (box[1][i] - box[0][i]) for i in range(3))
    return max(PULL_MIN, min(PULL_MAX, size * PULL))


def _away(placed, n: int, box) -> tuple | None:
    conn = placed.model_connectors[n]
    axis = _unit(conn.axis)
    centre = _centre(box)
    if axis is None or centre is None:
        return None
    side = _dot(_sub(centre, conn.position), axis)
    if abs(side) < 1e-6:
        return None
    return axis if side > 0 else tuple(-c for c in axis)


def _straight_down(away) -> bool:
    return _dot(away, (0.0, -1.0, 0.0)) > STRAIGHT


def plan_step(edges: list, everyone: dict, boxes: dict, new: list, earlier: set) -> Plan:
    plan = Plan()
    new_set = set(new)
    pulled: dict[str, tuple] = {}
    anchor: dict[str, tuple] = {}
    for a, i, b, j, _kind in edges:
        for mine, n, other in ((a, i, b), (b, j, a)):
            if mine not in new_set or other not in earlier or mine in pulled:
                continue
            away = _away(everyone[mine], n, boxes.get(mine))
            if away is None or _straight_down(away):
                continue
            pulled[mine] = away
            anchor[mine] = everyone[mine].model_connectors[n].position
    links: dict[str, list] = {}
    for a, _i, b, _j, _kind in edges:
        if a in new_set and b in new_set:
            links.setdefault(a, []).append(b)
            links.setdefault(b, []).append(a)
    queue = list(pulled)
    while queue:
        pid = queue.pop()
        for other in links.get(pid, []):
            if other not in pulled:
                pulled[other] = pulled[pid]
                queue.append(other)
    groups: dict[tuple, list] = {}
    for pid in new:
        if pid in pulled:
            groups.setdefault(tuple(round(c, 3) for c in pulled[pid]), []).append(pid)
    for along, ids in groups.items():
        box = None
        for pid in ids:
            got = boxes.get(pid)
            if got is None:
                continue
            box = got if box is None else (tuple(min(box[0][k], got[0][k]) for k in range(3)), tuple(max(box[1][k], got[1][k]) for k in range(3)))
        dist = _reach(box, along)
        shift = tuple(c * dist for c in along)
        for pid in ids:
            plan.offsets[pid] = _scene(shift)
        tips = [anchor[pid] for pid in ids if pid in anchor] or [_centre(box) or (0.0, 0.0, 0.0)]
        tip = tuple(sum(t[k] for t in tips) / len(tips) for k in range(3))
        plan.arrows.append({"from": _scene(_add(tip, shift, 0.85)), "to": _scene(_add(tip, shift, 0.1)), "parts": list(ids)})
        plan.along = plan.along or along
    plan.sub = _sub_assembly(edges, everyone, boxes, new, new_set)
    return plan


def _sub_assembly(edges: list, everyone: dict, boxes: dict, new: list, new_set: set) -> dict | None:
    if len(new) < 2:
        return None
    order = {pid: n for n, pid in enumerate(new)}
    offsets: dict[str, list] = {}
    arrows: list = []
    for a, i, b, j, _kind in edges:
        if a not in new_set or b not in new_set:
            continue
        mine, n = (a, i) if order[a] > order[b] else (b, j)
        if mine in offsets:
            continue
        away = _away(everyone[mine], n, boxes.get(mine))
        if away is None or _straight_down(away):
            continue
        dist = _reach(boxes.get(mine), away)
        shift = tuple(c * dist for c in away)
        offsets[mine] = _scene(shift)
        at = everyone[mine].model_connectors[n].position
        arrows.append({"from": _scene(_add(at, shift, 0.85)), "to": _scene(_add(at, shift, 0.1)), "parts": [mine]})
    if not offsets:
        return None
    return {"only": list(new), "offsets": offsets, "arrows": arrows}
