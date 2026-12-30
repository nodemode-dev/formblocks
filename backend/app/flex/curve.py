from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np

from .recipe import FlexProblem

PER_SPAN = 48
STEP = 2.0


@dataclass
class Path:
    """Where the middle of the shape runs: places in a row, with the way up at each; a closed one does not repeat its first place."""
    points: np.ndarray
    ups: np.ndarray
    closed: bool
    whole: float = 0.0

    @property
    def ring(self) -> np.ndarray:
        return np.vstack([self.points, self.points[:1]]) if self.closed else self.points

    @property
    def length(self) -> float:
        return self.whole or length_of(self.ring)


def length_of(points: np.ndarray) -> float:
    return float(np.linalg.norm(np.diff(points, axis=0), axis=1).sum())


def unit(v: np.ndarray) -> np.ndarray:
    size = float(np.linalg.norm(v))
    return v / size if size > 1e-12 else v


def _handles(recipe: dict, scale: float) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    rows, closed = recipe["points"], bool(recipe.get("closed"))
    at = np.array([p["at"] for p in rows], dtype=float)
    n = len(at)
    loose = (1.0 - recipe.get("tension", 0.0)) * scale
    out, back = np.zeros((n, 3)), np.zeros((n, 3))
    for i in range(n):
        before = at[i - 1] if i or closed else None
        after = at[(i + 1) % n] if i < n - 1 or closed else None
        if before is not None and after is not None:
            way = unit(after - before)
            out[i] = way * np.linalg.norm(after - at[i]) / 3
            back[i] = -way * np.linalg.norm(before - at[i]) / 3
    if not closed and n > 2:
        out[0] = (at[1] + back[1] - at[0]) / 2
        back[-1] = (at[-2] + out[-2] - at[-1]) / 2
    for i, p in enumerate(rows):
        if "pull" in p:
            out[i] = p["pull"]
            back[i] = -out[i]
        if "pull_in" in p:
            back[i] = p["pull_in"]
    return at, out * loose, back * loose


def _bezier(recipe: dict, scale: float) -> np.ndarray:
    at, out, back = _handles(recipe, scale)
    n = len(at)
    t = np.linspace(0, 1, PER_SPAN + 1)[:-1, None]
    spans = []
    for i in range(n if recipe.get("closed") else n - 1):
        j = (i + 1) % n
        a, b, c, d = at[i], at[i] + out[i], at[j] + back[j], at[j]
        spans.append((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t**2 * c + t**3 * d)
    points = np.vstack(spans)
    return points if recipe.get("closed") else np.vstack([points, at[-1:]])


def _hung(a: np.ndarray, b: np.ndarray, length: float, down: np.ndarray) -> np.ndarray:
    """A rope of this length between two places, as it hangs."""
    way = b - a
    drop = float(way @ down)
    flat = way - down * drop
    wide = max(float(np.linalg.norm(flat)), 0.5)
    if length * length - drop * drop <= wide * wide * 1.000001:
        return a + np.linspace(0, 1, PER_SPAN + 1)[:-1, None] * way
    aim = math.sqrt(length * length - drop * drop) / wide
    low, high = 1e-6, 1.0
    while math.sinh(high) / high < aim and high < 300:
        high *= 2
    for _ in range(80):
        mid = (low + high) / 2
        low, high = (mid, high) if math.sinh(mid) / mid < aim else (low, mid)
    k = wide / (2 * high)
    bottom = wide / 2 + k * math.asinh(drop / (2 * k * math.sinh(high)))
    x = np.linspace(0, wide, PER_SPAN * 2 + 1)[:-1]
    dip = k * np.cosh((0 - bottom) / k) - k * np.cosh((x - bottom) / k)
    return a + (x / wide)[:, None] * flat + dip[:, None] * down


def _hanging(recipe: dict, down: np.ndarray) -> np.ndarray:
    at = np.array([p["at"] for p in recipe["points"]], dtype=float)
    ends = np.vstack([at, at[:1]]) if recipe.get("closed") else at
    spans = np.linalg.norm(np.diff(ends, axis=0), axis=1)
    taut = float(spans.sum())
    length = recipe.get("length") or taut * (1 + 0.25 * (1 - recipe.get("tension", 0.0)) ** 2)
    if length < taut - 1e-6:
        raise FlexProblem(short(taut, length))
    rows = [_hung(ends[i], ends[i + 1], float(spans[i]) * length / taut, down) for i in range(len(spans))]
    points = np.vstack(rows)
    return points if recipe.get("closed") else np.vstack([points, at[-1:]])


def short(needs: float, length: float) -> str:
    return "length: %.1f LDU is too short; the way through these points is %.1f LDU at the least." % (length, needs)


def _to_length(recipe: dict) -> np.ndarray:
    length = recipe["length"]
    closed = bool(recipe.get("closed"))
    whole = lambda p: length_of(np.vstack([p, p[:1]]) if closed else p)
    taut = whole(_bezier(recipe, 0.0))
    if length < taut - 1e-6:
        raise FlexProblem(short(taut, length))
    low, high = 0.0, 1.0
    while whole(_bezier(recipe, high)) < length:
        high *= 1.6
        if high > 60:
            raise FlexProblem("length: a straight line cannot be made longer. Turn an end with its handle, let it hang, or add a point.")
    for _ in range(48):
        mid = (low + high) / 2
        low, high = (mid, high) if whole(_bezier(recipe, mid)) < length else (low, mid)
    return _bezier(recipe, high)


def tangents(points: np.ndarray, closed: bool) -> np.ndarray:
    if closed:
        way = np.roll(points, -1, axis=0) - np.roll(points, 1, axis=0)
    else:
        way = np.gradient(points, axis=0)
    size = np.linalg.norm(way, axis=1, keepdims=True)
    return way / np.where(size > 1e-12, size, 1.0)


def even(points: np.ndarray, closed: bool, step: float = STEP) -> np.ndarray:
    """The same way with places at even steps, both ends kept."""
    ring = np.vstack([points, points[:1]]) if closed else points
    along = np.concatenate([[0.0], np.cumsum(np.linalg.norm(np.diff(ring, axis=0), axis=1))])
    keep = np.concatenate([[True], np.diff(along) > 1e-9])
    ring, along = ring[keep], along[keep]
    count = int(min(max(math.ceil(along[-1] / step), 8), 6000))
    at = np.linspace(0, along[-1], count + 1)
    out = np.stack([np.interp(at, along, ring[:, k]) for k in range(3)], axis=1)
    return out[:-1] if closed else out


def _frames(points: np.ndarray, closed: bool, down: np.ndarray) -> np.ndarray:
    ways = tangents(points, closed)
    up = -down
    if abs(float(up @ ways[0])) > 0.95:
        up = np.array([0.0, 0.0, 1.0]) if abs(ways[0][2]) < 0.9 else np.array([1.0, 0.0, 0.0])
    up = unit(up - ways[0] * float(up @ ways[0]))
    ups = [up]
    for i in range(1, len(points) + (1 if closed else 0)):
        j = i % len(points)
        step = points[j] - points[i - 1]
        c = float(step @ step)
        left_up = up - step * (2 * float(step @ up) / c) if c > 1e-12 else up
        left_way = ways[i - 1] - step * (2 * float(step @ ways[i - 1]) / c) if c > 1e-12 else ways[i - 1]
        turn = ways[j] - left_way
        d = float(turn @ turn)
        up = unit(left_up - turn * (2 * float(turn @ left_up) / d)) if d > 1e-12 else left_up
        ups.append(up)
    if closed:
        last = ups.pop()
        side = np.cross(ways[0], ups[0])
        off = math.atan2(float(last @ side), float(last @ ups[0]))
        ups = turned(np.array(ups), ways, np.linspace(0, -off, len(points), endpoint=False))
    return np.array(ups)


def turned(ups: np.ndarray, ways: np.ndarray, angles: np.ndarray) -> np.ndarray:
    side = np.cross(ways, ups)
    return ups * np.cos(angles)[:, None] + side * np.sin(angles)[:, None]


def curve(recipe: dict) -> Path:
    closed = bool(recipe.get("closed"))
    down = np.array(recipe.get("down", (0, 1, 0)), dtype=float)
    if recipe.get("hang"):
        raw = _hanging(recipe, down)
    elif "length" in recipe:
        raw = _to_length(recipe)
    else:
        raw = _bezier(recipe, 1.0)
    if len(raw) < 2 or length_of(raw) < 0.5:
        raise FlexProblem("points: the path has no length.")
    points = even(raw, closed)
    ups = _frames(points, closed, down)
    if any(p.get("twist") for p in recipe["points"]):
        at = np.array([p["at"] for p in recipe["points"]], dtype=float)
        marks = [int(np.argmin(np.linalg.norm(points - a, axis=1))) for a in at]
        twist = [math.radians(p.get("twist", 0.0)) for p in recipe["points"]]
        if closed:
            marks, twist = marks + [len(points)], twist + twist[:1]
        order = np.argsort(marks, kind="stable")
        angles = np.interp(np.arange(len(points)), np.array(marks)[order], np.array(twist)[order])
        ups = turned(ups, tangents(points, closed), angles)
    return Path(points, ups, closed, length_of(np.vstack([raw, raw[:1]]) if closed else raw))
