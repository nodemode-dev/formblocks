from __future__ import annotations

import math

import numpy as np

from .curve import STEP, Path, length_of, unit
from .recipe import LINKS_MAX, FlexProblem

TURN = math.tau


def _basis(axis: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Two ways across the axis, the first level where it can be, that make a right hand with it."""
    seed = np.array([1.0, 0.0, 0.0]) if abs(axis[0]) < 0.9 else np.array([0.0, 0.0, 1.0])
    one = unit(seed - axis * float(seed @ axis))
    return one, np.cross(axis, one)


def _right(v: np.ndarray) -> np.ndarray:
    return np.array([v[1], -v[0]])


class Loop:
    """A belt laid tight round circles in one plane, each passed on its own side."""

    def __init__(self, recipe: dict, half: float) -> None:
        self.axis = unit(np.array(recipe["axis"], dtype=float))
        self.one, self.two = _basis(self.axis)
        wheels = recipe["wheels"]
        at = np.array([w["at"] for w in wheels], dtype=float)
        self.origin = at[0]
        flat = np.stack([(at - self.origin) @ self.one, (at - self.origin) @ self.two], axis=1)
        self.centres = [flat[i] for i in range(len(wheels))]
        self.radii = [w["radius"] + half for w in wheels]
        self.sides = [w["side"] for w in wheels]
        down = np.array(recipe.get("down", (0, 1, 0)), dtype=float)
        self.down = np.array([float(down @ self.one), float(down @ self.two)])
        self.level = float(np.linalg.norm(self.down)) < 0.2
        self.sag = recipe.get("sag", "top")
        self.half = half
        if len(wheels) > 1:
            self._turn_right_way()
            self._drop_idle()
        self.spans = [self._tangent(i, (i + 1) % len(self.centres)) for i in range(len(self.centres))] if len(self.centres) > 1 else []

    def _turn_right_way(self) -> None:
        """Wheels picked the other way round are taken in the order that puts the first wheel inside the loop."""
        if len(self.centres) < 3:
            return
        area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(self.centres, self.centres[1:] + self.centres[:1]))
        if area < 0:
            self.centres.reverse()
            self.radii.reverse()
            self.sides.reverse()

    def _tangent(self, i: int, j: int) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        way = self.centres[j] - self.centres[i]
        apart = float(np.linalg.norm(way))
        a, b = self.sides[i] * self.radii[i], self.sides[j] * self.radii[j]
        if apart <= abs(a - b) + 1e-6:
            if self.sides[i] != self.sides[j]:
                raise FlexProblem("wheels: the belt crosses between two wheels that are too close to each other for that.")
            raise FlexProblem("wheels: one wheel lies inside another, so no belt goes round both.")
        lean = (a - b) / apart
        ahead = way / apart
        normal = ahead * lean + _right(ahead) * math.sqrt(1 - lean * lean)
        return self.centres[i] + normal * a, self.centres[j] + normal * b, normal

    def _drop_idle(self) -> None:
        """A wheel that a tight belt passes without touching is left out."""
        while len(self.centres) > 2:
            for i in range(len(self.centres)):
                n = len(self.centres)
                before, after = (i - 1) % n, (i + 1) % n
                try:
                    start, _, normal = self._tangent(before, after)
                except FlexProblem:
                    continue
                reach = float((self.centres[i] - start) @ normal) + self.sides[i] * self.radii[i]
                if self.sides[i] * reach <= 1e-9:
                    for row in (self.centres, self.radii, self.sides):
                        row.pop(i)
                    break
            else:
                return

    def _arc(self, i: int, start: np.ndarray, end: np.ndarray) -> np.ndarray:
        side, radius = self.sides[i], self.radii[i]
        a, b = (start * side, end * side)
        first = math.atan2(a[1], a[0])
        sweep = (side * (math.atan2(b[1], b[0]) - first)) % TURN
        if sweep > TURN - 1e-7:
            sweep = 0.0
        count = max(2, math.ceil(sweep * radius / STEP) + 1, math.ceil(sweep / math.radians(6)) + 1)
        angles = first + side * np.linspace(0, sweep, count)
        return self.centres[i] + radius * np.stack([np.cos(angles), np.sin(angles)], axis=1)

    def _weights(self) -> list[float]:
        sizes = [float(np.linalg.norm(b - a)) for a, b, _ in self.spans]
        most = max(sizes)
        if self.sag == "all":
            return [(s / most) ** 2 for s in sizes]
        depth = [float((a + b) @ self.down) / 2 for a, b, _ in self.spans]
        fit = [k for k, s in enumerate(sizes) if s > most * 0.35]
        if self.level:
            chosen = max(fit, key=lambda k: sizes[k])
        else:
            chosen = (max if self.sag == "bottom" else min)(fit, key=lambda k: round(depth[k], 3))
        return [1.0 if k == chosen else 0.0 for k in range(len(sizes))]

    def lay(self, depth: float = 0.0) -> np.ndarray:
        """The belt in its plane, a span let down by this much in its middle."""
        if len(self.centres) == 1:
            count = max(24, math.ceil(TURN * self.radii[0] / STEP))
            angles = np.linspace(0, TURN, count, endpoint=False)
            return self.centres[0] + self.radii[0] * np.stack([np.cos(angles), np.sin(angles)], axis=1)
        weights = self._weights() if depth > 0 else [0.0] * len(self.spans)
        rows = []
        for i in range(len(self.centres)):
            rows.append(self._arc(i, self.spans[i - 1][2], self.spans[i][2]))
            start, end, normal = self.spans[i]
            count = max(3, math.ceil(float(np.linalg.norm(end - start)) / STEP) + 1)
            t = np.linspace(0, 1, count)[1:-1, None]
            run = start + (end - start) * t
            if weights[i]:
                way = -normal if self.level else unit(self.down)
                run = run + way * (4 * t * (1 - t) * depth * weights[i])
                run = self._pushed(run)
            rows.append(run)
        points = np.vstack(rows)
        keep = np.linalg.norm(points - np.roll(points, 1, axis=0), axis=1) > 1e-6
        return points[keep]

    def _pushed(self, run: np.ndarray) -> np.ndarray:
        for centre, radius in zip(self.centres, self.radii):
            way = run - centre
            far = np.linalg.norm(way, axis=1, keepdims=True)
            run = np.where(far < radius, centre + way / np.maximum(far, 1e-9) * radius, run)
        return run

    def _lifted(self, flat: np.ndarray) -> np.ndarray:
        """Where the belt crosses itself, one run goes over the other by its own thickness."""
        lift = np.zeros(len(flat))
        if len(self.spans) > 1 and any(s != self.sides[0] for s in self.sides):
            for i in range(len(self.spans)):
                for j in range(i + 1, len(self.spans)):
                    cross = _meeting(self.spans[i], self.spans[j])
                    if cross is None:
                        continue
                    for k, sign in ((i, 1.0), (j, -1.0)):
                        start, end, normal = self.spans[k]
                        near = np.abs((flat - start) @ normal) < 1e-3
                        far = np.linalg.norm(flat - cross, axis=1)
                        wide = max(self.half * 8, 12.0)
                        lift += np.where(near & (far < wide), sign * self.half * 1.02 * np.cos(np.minimum(far / wide, 1.0) * math.pi / 2) ** 2, 0.0)
        return lift

    def path(self, depth: float = 0.0, lift: bool = False) -> Path:
        flat = self.lay(depth)
        points = self.origin + flat[:, :1] * self.one + flat[:, 1:] * self.two
        if lift:
            points = points + self._lifted(flat)[:, None] * self.axis
        ways = np.roll(flat, -1, axis=0) - np.roll(flat, 1, axis=0)
        ways = ways / np.maximum(np.linalg.norm(ways, axis=1, keepdims=True), 1e-9)
        outward = np.stack([ways[:, 1], -ways[:, 0]], axis=1)
        return Path(points, outward[:, :1] * self.one + outward[:, 1:] * self.two, True)

    def longer(self, extra: float) -> float:
        """How deep a span hangs when the belt is this much longer than it needs to be."""
        if extra <= 0 or len(self.centres) == 1:
            return 0.0
        whole = lambda d: length_of(np.vstack([(p := self.lay(d)), p[:1]]))
        aim = whole(0.0) + extra
        return _depth(lambda d: whole(d) - aim, self.reach)

    @property
    def reach(self) -> float:
        return 4 * max(float(np.linalg.norm(b - a)) for a, b, _ in self.spans) if self.spans else 0.0


def _depth(off, most: float) -> float:
    high = 1.0
    while off(high) < 0:
        high *= 2
        if high > most:
            raise FlexProblem("slack: the belt is far too long for these wheels.")
    low = 0.0
    for _ in range(40):
        mid = (low + high) / 2
        low, high = (mid, high) if off(mid) < 0 else (low, mid)
    return high


def _meeting(a: tuple, b: tuple) -> np.ndarray | None:
    p, r = a[0], a[1] - a[0]
    q, s = b[0], b[1] - b[0]
    under = r[0] * s[1] - r[1] * s[0]
    if abs(under) < 1e-9:
        return None
    way = q - p
    t = (way[0] * s[1] - way[1] * s[0]) / under
    u = (way[0] * r[1] - way[1] * r[0]) / under
    return p + r * t if 0.02 < t < 0.98 and 0.02 < u < 0.98 else None


def walk(points: np.ndarray, pitch: float, closed: bool, count: int | None = None) -> tuple[np.ndarray, float]:
    """Stand on the path every pitch, measured straight like a link and not along the bend; and how far along the last one is."""
    ring = np.vstack([points, points, points[:1]]) if closed else points
    along = np.concatenate([[0.0], np.cumsum(np.linalg.norm(np.diff(ring, axis=0), axis=1))])
    whole = along[len(points)] if closed else along[-1]
    out = [ring[0]]
    here, k, gone = ring[0], 0, 0.0
    limit = count if count is not None else LINKS_MAX + 1
    while len(out) <= limit:
        while k < len(ring) - 1 and float(np.linalg.norm(ring[k + 1] - here)) < pitch:
            k += 1
        if k >= len(ring) - 1:
            break
        a, way = ring[k], ring[k + 1] - ring[k]
        off = a - here
        qa, qb, qc = float(way @ way), 2 * float(off @ way), float(off @ off) - pitch * pitch
        t = (-qb + math.sqrt(max(qb * qb - 4 * qa * qc, 0.0))) / (2 * qa)
        here = a + way * min(max(t, 0.0), 1.0)
        gone = float(along[k] + math.sqrt(qa) * min(max(t, 0.0), 1.0))
        out.append(here)
        if closed and count is None and gone >= whole:
            break
    return np.array(out), gone


def chained(loop: Loop, pitch: float, count: int | None, slack: float) -> tuple[np.ndarray, Path, int, int]:
    """The joints of a closed chain with a whole number of links, the slack made up so that the last link meets the first."""
    whole = lambda p: length_of(np.vstack([p, p[:1]]))
    flat = loop.lay()
    if len(loop.centres) == 1:
        least = max(3, round(math.pi / math.asin(min(1.0, pitch / 2 / loop.radii[0]))))
        n = count or least
        if n < 3 or n < least:
            raise FlexProblem("count: %d links do not go round this wheel; it takes %d." % (n, least))
        loop.radii[0] = pitch / 2 / math.sin(math.pi / n)
        path = loop.path()
        angles = np.linspace(0, TURN, n, endpoint=False)
        spots = loop.centres[0] + loop.radii[0] * np.stack([np.cos(angles), np.sin(angles)], axis=1)
        return spots, path, n, least
    joints, gone = walk(flat, pitch, True)
    if len(joints) > LINKS_MAX:
        raise FlexProblem("pitch: this loop would take more than %d links." % LINKS_MAX)
    least = len(joints) - 1 if gone >= whole(flat) - 1e-6 else len(joints)
    if gone - whole(flat) > pitch - 1e-3:
        least -= 1
    n = count or least + math.floor(slack / pitch)
    if n < least:
        raise FlexProblem("count: %d links are too few to go round these wheels; it takes %d." % (n, least))

    def short(depth: float) -> float:
        laid = loop.lay(depth)
        return whole(laid) - walk(laid, pitch, True, n)[1]

    depth = _depth(short, loop.reach) if short(0.0) < -1e-6 else 0.0
    laid = loop.lay(depth)
    joints, _ = walk(laid, pitch, True, n)
    return joints[:n], loop.path(depth), n, least
