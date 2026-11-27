from __future__ import annotations

import math
from collections.abc import Iterable, Sequence

from ..vec import Vec3, add, cross, dot, length, normalise, scale, sub

EPS = 1e-9

Tri = Sequence[float]


def crosses(start: Vec3, end: Vec3, t: Tri) -> bool:
    a = (t[0], t[1], t[2])
    b = (t[3], t[4], t[5])
    c = (t[6], t[7], t[8])
    d = sub(end, start)
    e1 = sub(b, a)
    e2 = sub(c, a)
    p = cross(d, e2)
    det = dot(e1, p)
    if abs(det) < EPS:
        return False
    inv = 1.0 / det
    s = sub(start, a)
    u = dot(s, p) * inv
    if u < 0.0 or u > 1.0:
        return False
    q = cross(s, e1)
    v = dot(d, q) * inv
    if v < 0.0 or u + v > 1.0:
        return False
    h = dot(e2, q) * inv
    return 0.0 <= h <= 1.0


def basis(axis: Vec3) -> tuple[Vec3, Vec3]:
    helper = (1.0, 0.0, 0.0) if abs(axis[0]) < 0.9 else (0.0, 1.0, 0.0)
    v = normalise(cross(axis, helper))
    w = normalise(cross(axis, v))
    return v, w


def ring(axis: Vec3, count: int) -> list[Vec3]:
    v, w = basis(axis)
    out: list[Vec3] = []
    for k in range(count):
        angle = 2.0 * math.pi * k / count
        out.append(add(scale(v, math.cos(angle)), scale(w, math.sin(angle))))
    return out


def along(origin: Vec3, axis: Vec3, t: Tri) -> tuple[float, float]:
    values = [dot(sub((t[i], t[i + 1], t[i + 2]), origin), axis) for i in (0, 3, 6)]
    return min(values), max(values)


def off_line(point: Vec3, origin: Vec3, axis: Vec3) -> float:
    d = sub(point, origin)
    return length(sub(d, scale(axis, dot(d, axis))))


class Slices:
    def __init__(self, origin: Vec3, axis: Vec3, low: float, high: float, reach: float, triangles: Iterable[Tri]) -> None:
        self.origin = origin
        self.axis = axis
        self.bins: dict[int, list[Tri]] = {}
        ends = (add(origin, scale(axis, low)), add(origin, scale(axis, high)))
        lo = [min(e[i] for e in ends) - reach - 1.0 for i in range(3)]
        hi = [max(e[i] for e in ends) + reach + 1.0 for i in range(3)]
        for t in triangles:
            if (
                max(t[0], t[3], t[6]) < lo[0] or min(t[0], t[3], t[6]) > hi[0]
                or max(t[1], t[4], t[7]) < lo[1] or min(t[1], t[4], t[7]) > hi[1]
                or max(t[2], t[5], t[8]) < lo[2] or min(t[2], t[5], t[8]) > hi[2]
            ):
                continue
            t0, t1 = along(origin, axis, t)
            if t1 < low - 1.0 or t0 > high + 1.0:
                continue
            if min(off_line((t[i], t[i + 1], t[i + 2]), origin, axis) for i in (0, 3, 6)) > reach and not _spans_line(t, origin, axis, reach):
                continue
            for k in range(math.floor(t0), math.floor(t1) + 1):
                self.bins.setdefault(k, []).append(t)

    def near(self, t: float) -> list[Tri]:
        return self.bins.get(math.floor(t), [])


def _spans_line(t: Tri, origin: Vec3, axis: Vec3, reach: float) -> bool:
    v, w = basis(axis)
    xs = []
    ys = []
    for i in (0, 3, 6):
        d = sub((t[i], t[i + 1], t[i + 2]), origin)
        xs.append(dot(d, v))
        ys.append(dot(d, w))
    return min(xs) <= reach and max(xs) >= -reach and min(ys) <= reach and max(ys) >= -reach
