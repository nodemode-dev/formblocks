"""Parts that hang together by hinges as a chain: which joints lie between two parts, and the angles that bring a place on one to a place on the other."""

from __future__ import annotations

import math
from collections import deque
from dataclasses import dataclass

import numpy as np

from app.connect.connector import MATE_COS, MATE_DISTANCE
from app.doc.movement import turn

SIDES = 20.0
NEAR = 0.02
ROUNDS = 120
STARTS = (0.0, 50.0, -50.0, 110.0, -110.0, 170.0)
LEADING = 3
SAME = 0.5
WAYS_MAX = 6


class LinkageProblem(ValueError):
    pass


@dataclass
class Joint:
    point: np.ndarray
    axis: np.ndarray
    piece: int


@dataclass
class Chain:
    """Pieces in a row, each a set of parts, and the joints between them; joint.piece is the piece just after it."""
    joints: list[Joint]
    pieces: list[set]
    order: dict

    @property
    def still(self) -> int:
        """The piece that stays where it is: the one with most parts, or that was built first, so a machine turns its crank and not its frame."""
        return max(range(len(self.pieces)), key=lambda n: (len(self.pieces[n]), -min(self.order[p] for p in self.pieces[n])))


class _Union:
    def __init__(self, keys) -> None:
        self.of = {k: k for k in keys}

    def root(self, k: str) -> str:
        while self.of[k] != k:
            self.of[k] = self.of[self.of[k]]
            k = self.of[k]
        return k

    def join(self, a: str, b: str) -> None:
        self.of[self.root(a)] = self.root(b)


def _hinges(edges: list, everyone: dict, registry) -> tuple[_Union, dict]:
    """The rigid pieces, and between two of them the one line or ball they turn on."""
    rigid = _Union(everyone)
    loose = []
    for a, i, b, j, _kind in edges:
        one, two = everyone[a].model_connectors[i], everyone[b].model_connectors[j]
        found = registry.mate(one, two)
        motion = found.freedom.motion if found is not None else "fixed"
        if motion not in ("hinge", "ball"):
            rigid.join(a, b)
            continue
        at = two if registry.spans(one.kind) else one
        loose.append((a, b, motion, np.array(at.position, dtype=float), np.array(one.axis, dtype=float)))
    while True:
        between: dict[tuple, list] = {}
        for a, b, motion, point, axis in loose:
            ends = tuple(sorted((rigid.root(a), rigid.root(b))))
            if ends[0] != ends[1]:
                between.setdefault(ends, []).append((motion, point, axis))
        stiff = [ends for ends, rows in between.items() if not _one_line(rows)]
        if not stiff:
            return rigid, between
        for a, b in stiff:
            rigid.join(a, b)


def _one_line(rows: list) -> bool:
    first = rows[0]
    if any(motion == "ball" for motion, _p, _a in rows):
        return all(float(np.linalg.norm(p - first[1])) <= MATE_DISTANCE for _m, p, _a in rows)
    for _motion, point, axis in rows[1:]:
        way = point - first[1]
        if abs(float(axis @ first[2])) < MATE_COS or float(np.linalg.norm(way - first[2] * float(way @ first[2]))) > MATE_DISTANCE:
            return False
    return True


def chain(edges: list, everyone: dict, registry, part: str, to: str) -> Chain:
    """The chain of joints from one part to the other, with everything that hangs on each piece."""
    rigid, between = _hinges(edges, everyone, registry)
    start, goal = rigid.root(to), rigid.root(part)
    if start == goal:
        raise LinkageProblem("part: %s and %s hold each other rigidly, with no hinge between them that could turn." % (part, to))
    around: dict[str, list] = {}
    for a, b in between:
        around.setdefault(a, []).append(b)
        around.setdefault(b, []).append(a)
    came, queue = {start: None}, deque([start])
    while queue:
        here = queue.popleft()
        for other in around.get(here, []):
            if other not in came:
                came[other] = here
                queue.append(other)
    if goal not in came:
        raise LinkageProblem("part: no hinge, pin or ball joint leads from %s to %s; part.join moves a part that is not held." % (to, part))
    path = [goal]
    while came[path[-1]] is not None:
        path.append(came[path[-1]])
    path.reverse()
    side = {node: n for n, node in enumerate(path)}
    links = {tuple(sorted(pair)) for pair in zip(path, path[1:])}
    queue = deque(path)
    while queue:
        here = queue.popleft()
        for other in around.get(here, []):
            if tuple(sorted((here, other))) in links:
                continue
            if other not in side:
                side[other] = side[here]
                queue.append(other)
            elif side[other] != side[here]:
                raise LinkageProblem("part: the hinges between %s and %s are part of a closed loop, which would come apart. Take one joint of it off first." % (to, part))
    members: dict[int, set] = {}
    for key in everyone:
        if rigid.root(key) in side:
            members.setdefault(side[rigid.root(key)], set()).add(key)
    out = []
    for n, pair in enumerate(zip(path, path[1:]), 1):
        motion, point, axis = between[tuple(sorted(pair))][0]
        for way in np.eye(3) if motion == "ball" else (axis,):
            out.append(Joint(point, np.array(way, dtype=float), n))
    return Chain(out, [members[n] for n in range(len(path))], {key: placed.order for key, placed in everyone.items()})


def _forward(joints: list[Joint], angles: np.ndarray) -> tuple[np.ndarray, list]:
    whole, lines = np.eye(4), []
    for joint, angle in zip(joints, angles):
        point, axis = whole[:3, :3] @ joint.point + whole[:3, 3], whole[:3, :3] @ joint.axis
        lines.append((point, axis))
        step = np.eye(4)
        step[:3, :3] = turn(axis, math.degrees(angle))
        step[:3, 3] = point - step[:3, :3] @ point
        whole = step @ whole
    return whole, lines


def _solve(joints: list[Joint], place, axis, target, target_axis, along: bool, start: np.ndarray) -> tuple[np.ndarray, float]:
    angles = start.copy()
    miss = math.inf
    damp = 1e-3
    for _ in range(ROUNDS):
        whole, lines = _forward(joints, angles)
        here, way = whole[:3, :3] @ place + whole[:3, 3], whole[:3, :3] @ axis
        off = target - here
        if along:
            off = off - target_axis * float(off @ target_axis)
        sign = 1.0 if float(way @ target_axis) >= 0 else -1.0
        error = np.concatenate((off, SIDES * np.cross(way, sign * target_axis)))
        now = float(np.linalg.norm(error))
        if now < NEAR / 4:
            return angles, now
        damp = damp * 0.5 if now < miss else min(damp * 4, 1e4)
        miss = now
        rows = []
        for point, line in lines:
            shift = np.cross(line, here - point)
            if along:
                shift = shift - target_axis * float(shift @ target_axis)
            rows.append(np.concatenate((shift, SIDES * np.cross(np.cross(line, way), sign * target_axis) * -1.0)))
        j = np.array(rows).T
        scale = damp * max(1.0, float(np.trace(j.T @ j)) / len(joints))
        step = np.linalg.solve(j.T @ j + scale * np.eye(len(joints)), j.T @ error)
        angles = angles + np.clip(step, -0.6, 0.6)
    return angles, miss


def solutions(row: Chain, place, axis, target, target_axis, along: bool) -> tuple[list[np.ndarray], float]:
    """Every way the chain can reach, the one that turns least first, and how near it comes when it cannot."""
    joints = row.joints
    n = len(joints)
    starts = [np.zeros(n)]
    for lead in range(min(n, LEADING)):
        for angle in STARTS[1:]:
            first = np.zeros(n)
            first[lead] = math.radians(angle)
            starts.append(first)
    found: list[np.ndarray] = []
    shapes: list[np.ndarray] = []
    nearest = math.inf
    for start in starts:
        angles, _miss = _solve(joints, place, axis, target, target_axis, along, start)
        whole, _lines = _forward(joints, angles)
        off = target - (whole[:3, :3] @ place + whole[:3, 3])
        if along:
            off = off - target_axis * float(off @ target_axis)
        gap = float(np.linalg.norm(off)) + SIDES * float(np.linalg.norm(np.cross(whole[:3, :3] @ axis, target_axis)))
        nearest = min(nearest, gap)
        if gap > NEAR * 2:
            continue
        angles = (angles + math.pi) % (2 * math.pi) - math.pi
        shape = _shape(row, angles, place)
        if not any(float(np.abs(shape - other).max()) < SAME for other in shapes):
            found.append(angles)
            shapes.append(shape)
    rest = _shape(row, np.zeros(n), place)
    order = sorted(range(len(found)), key=lambda i: round(float(np.linalg.norm(shapes[i] - rest)), 3))
    return [found[i] for i in order][:WAYS_MAX], nearest


def _turned(row: Chain, angles: np.ndarray) -> list[np.ndarray]:
    """How each piece is moved when the piece that stays is held."""
    whole = []
    for n in range(len(row.pieces)):
        count = sum(1 for j in row.joints if j.piece <= n)
        whole.append(_forward(row.joints[:count], angles[:count])[0])
    back = np.linalg.inv(whole[row.still])
    return [back @ m for m in whole]


def _shape(row: Chain, angles: np.ndarray, place) -> np.ndarray:
    """Where the joints and the free end are; a pin that only spins in its hole changes nothing of it."""
    by = _turned(row, angles)
    spots = [by[j.piece] @ np.append(j.point, 1.0) for j in row.joints] + [by[-1] @ np.append(place, 1.0)]
    return np.array([s[:3] for s in spots])


def moves(row: Chain, angles: np.ndarray, places: dict) -> dict:
    """Where every part that moves is with these angles: its matrix."""
    out = {}
    for n, m in enumerate(_turned(row, angles)):
        if float(np.abs(m - np.eye(4)).max()) < 1e-9:
            continue
        out.update({key: m @ places[key] for key in row.pieces[n] if key in places})
    return out
