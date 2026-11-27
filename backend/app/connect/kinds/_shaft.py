from __future__ import annotations

import math
from collections.abc import Sequence

from ..connector import MATE_COS, Connector, make
from ..vec import IDENTITY, Pose, Vec3, add, column, dot, length, scale, sub
from . import Freedom, Mate, parallel
from ._probe import off_line


def unscaled_across(transform: Pose, tolerance: float) -> bool:
    return all(abs(length(column(transform.rotation, i)) - 1.0) <= tolerance for i in (0, 2))


def unscaled(transform: Pose, tolerance: float) -> bool:
    return all(abs(length(column(transform.rotation, i)) - 1.0) <= tolerance for i in range(3))


def piece(kind: str, transform: Pose, start: Vec3, end: Vec3, ref: Vec3 | None, source: str) -> Connector | None:
    a = transform.point(start)
    b = transform.point(end)
    run = sub(b, a)
    size = length(run)
    if size < 1e-6:
        return None
    turned = None if ref is None else transform.direction(ref)
    return make(kind, scale(add(a, b), 0.5), run, ref=turned, length=size, source=source)


def ends(c: Connector) -> tuple[Vec3, Vec3]:
    half = scale(c.axis, c.length / 2)
    return sub(c.position, half), add(c.position, half)


def join(pieces: Sequence[Connector], line_tolerance: float, gap: float, aligned: bool) -> list[tuple[Vec3, Vec3, float, Connector]]:
    lines: list[tuple[Vec3, Vec3, Connector, list[tuple[float, float]]]] = []
    for item in pieces:
        a, b = ends(item)
        for origin, axis, _first, spans in lines:
            same_way = dot(axis, item.axis) >= MATE_COS if aligned else parallel(axis, item.axis)
            if same_way and off_line(a, origin, axis) <= line_tolerance and off_line(b, origin, axis) <= line_tolerance:
                p = dot(sub(a, origin), axis)
                q = dot(sub(b, origin), axis)
                spans.append((min(p, q), max(p, q)))
                break
        else:
            lines.append((a, item.axis, item, [(0.0, item.length)]))
    out: list[tuple[Vec3, Vec3, float, Connector]] = []
    for origin, axis, first, spans in lines:
        spans.sort()
        joined: list[tuple[float, float]] = []
        for low, high in spans:
            if joined and low <= joined[-1][1] + gap:
                joined[-1] = (joined[-1][0], max(joined[-1][1], high))
            else:
                joined.append((low, high))
        for low, high in joined:
            out.append((add(origin, scale(axis, low)), axis, high - low, first))
    return out


def slide_place(full: float, width: float, projected: float, step: float) -> float:
    half = width / 2
    middle = full / 2
    low, high = half, full - half
    if high < low:
        return middle
    if step <= 0:
        return min(max(projected, low), high)
    most = math.floor((high - middle) / step + 1e-9)
    k = max(-most, min(most, round((projected - middle) / step)))
    return middle + k * step


def collar_place(full: float, width: float, projected: float, step: float) -> float:
    half = width / 2
    first = half
    last = max(half, full - half)
    from_collar = full - projected
    if step <= 0:
        s = min(max(from_collar, first), last)
    else:
        most = math.floor((last - first) / step + 1e-9)
        s = first + max(0, min(most, round((from_collar - first) / step))) * step
    return full - s


def flat(v: Vec3, axis: Vec3) -> Vec3 | None:
    out = sub(v, scale(axis, dot(v, axis)))
    size = length(out)
    if size < 1e-9:
        return None
    return scale(out, 1.0 / size)


def quarter_off(a: Vec3 | None, b: Vec3 | None, axis: Vec3) -> float:
    if a is None or b is None:
        return 0.0
    first = flat(a, axis)
    second = flat(b, axis)
    if first is None or second is None:
        return 0.0
    angle = math.degrees(math.acos(max(-1.0, min(1.0, dot(first, second))))) % 90.0
    return min(angle, 90.0 - angle)


def seat(shaft: Connector, hole: Connector, t: float, freedom: Freedom) -> Mate:
    target = add(shaft.position, scale(shaft.axis, t))
    d = sub(hole.position, target)
    return Mate(Pose(IDENTITY, d), length(d), freedom, t, hole.length / 2)


def placed_on(shaft: Connector, hole: Connector) -> float:
    return dot(sub(hole.position, shaft.position), shaft.axis)
