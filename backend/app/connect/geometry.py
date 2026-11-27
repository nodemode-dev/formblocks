from __future__ import annotations

import math
from collections.abc import Iterable
from dataclasses import dataclass, field

from .vec import Vec3

Tri = tuple[float, float, float, float, float, float, float, float, float]
Box = tuple[Vec3, Vec3]

FOOTPRINT_DEPTH = 8.0
CELL = 10.0
EPS = 1e-9
SLAB = 4.0
SLAB_EPS = 1e-6
SLAB_SAME = 0.01


def _clip_y(t: Tri, low: float, high: float) -> list[Vec3]:
    points: list[Vec3] = [(t[0], t[1], t[2]), (t[3], t[4], t[5]), (t[6], t[7], t[8])]
    for limit, below in ((low, False), (high, True)):
        kept: list[Vec3] = []
        for i, p in enumerate(points):
            q = points[(i + 1) % len(points)]
            p_in = p[1] <= limit if below else p[1] >= limit
            q_in = q[1] <= limit if below else q[1] >= limit
            if p_in:
                kept.append(p)
            if p_in != q_in:
                f = (limit - p[1]) / (q[1] - p[1])
                kept.append((p[0] + f * (q[0] - p[0]), limit, p[2] + f * (q[2] - p[2])))
        points = kept
        if not points:
            break
    return points


def _cell(value: float) -> int:
    return math.floor(value / CELL)


def _cells(low: float, high: float) -> range:
    return range(_cell(low), _cell(high) + 1)


def _inside_2d(px: float, pz: float, ax: float, az: float, bx: float, bz: float, cx: float, cz: float) -> bool:
    d1 = (bx - ax) * (pz - az) - (bz - az) * (px - ax)
    d2 = (cx - bx) * (pz - bz) - (cz - bz) * (px - bx)
    d3 = (ax - cx) * (pz - cz) - (az - cz) * (px - cx)
    scale = max(abs(bx - ax) + abs(bz - az), abs(cx - ax) + abs(cz - az), 1.0)
    tol = EPS * scale * scale
    negative = d1 < -tol or d2 < -tol or d3 < -tol
    positive = d1 > tol or d2 > tol or d3 > tol
    return not (negative and positive)


def _area_2d(t: Tri) -> float:
    return (t[3] - t[0]) * (t[8] - t[2]) - (t[5] - t[2]) * (t[6] - t[0])


def _height_at(t: Tri, px: float, pz: float) -> float | None:
    ax, ay, az, bx, by, bz, cx, cy, cz = t
    area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax)
    if abs(area) < 1e-9:
        return None
    if not _inside_2d(px, pz, ax, az, bx, bz, cx, cz):
        return None
    u = ((px - ax) * (cz - az) - (pz - az) * (cx - ax)) / area
    v = ((bx - ax) * (pz - az) - (bz - az) * (px - ax)) / area
    return ay + u * (by - ay) + v * (cy - ay)


def _ray_hit(t: Tri, origin: Vec3, direction: Vec3) -> float | None:
    ox, oy, oz = origin
    dx, dy, dz = direction
    ax, ay, az, bx, by, bz, cx, cy, cz = t
    e1 = (bx - ax, by - ay, bz - az)
    e2 = (cx - ax, cy - ay, cz - az)
    p = (dy * e2[2] - dz * e2[1], dz * e2[0] - dx * e2[2], dx * e2[1] - dy * e2[0])
    det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2]
    if abs(det) < 1e-12:
        return None
    inv = 1.0 / det
    s = (ox - ax, oy - ay, oz - az)
    u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) * inv
    if u < -1e-9 or u > 1 + 1e-9:
        return None
    q = (s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0])
    v = (direction[0] * q[0] + direction[1] * q[1] + direction[2] * q[2]) * inv
    if v < -1e-9 or u + v > 1 + 1e-9:
        return None
    distance = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) * inv
    return distance if distance > 1e-9 else None


@dataclass(slots=True)
class Footprint:
    x0: float
    x1: float
    z0: float
    z1: float
    bottom: float

    @property
    def width(self) -> float:
        return self.x1 - self.x0

    @property
    def depth(self) -> float:
        return self.z1 - self.z0

    def whole_cells(self, pitch: float = 20.0, tolerance: float = 0.025) -> tuple[int, int] | None:
        nx = self.width / pitch
        nz = self.depth / pitch
        wx, wz = round(nx), round(nz)
        if wx < 1 or wz < 1 or abs(nx - wx) > tolerance or abs(nz - wz) > tolerance:
            return None
        return (wx, wz)

    @property
    def centre(self) -> Vec3:
        return ((self.x0 + self.x1) / 2, self.bottom, (self.z0 + self.z1) / 2)

    def as_dict(self) -> dict[str, float]:
        return {"x0": self.x0, "x1": self.x1, "z0": self.z0, "z1": self.z1, "bottom": self.bottom}


@dataclass(slots=True)
class Mesh:
    triangles: list[Tri] = field(default_factory=list)
    body: list[bool] = field(default_factory=list)
    _xz: dict[tuple[int, int], list[int]] | None = None
    _along_x: dict[int, list[int]] | None = None
    _along_z: dict[int, list[int]] | None = None
    _bounds: Box | None = None

    def add(self, triangle: Tri, body: bool = True) -> None:
        self.triangles.append(triangle)
        self.body.append(body)
        self._xz = self._along_x = self._along_z = None
        self._bounds = None

    def extend(self, triangles: Iterable[Tri], body: bool = True) -> None:
        for triangle in triangles:
            self.add(triangle, body)

    def __len__(self) -> int:
        return len(self.triangles)

    @staticmethod
    def _box(triangles: Iterable[Tri]) -> Box | None:
        lo = [math.inf] * 3
        hi = [-math.inf] * 3
        seen = False
        for t in triangles:
            seen = True
            for i in range(9):
                axis = i % 3
                value = t[i]
                if value < lo[axis]:
                    lo[axis] = value
                if value > hi[axis]:
                    hi[axis] = value
        if not seen:
            return None
        return ((lo[0], lo[1], lo[2]), (hi[0], hi[1], hi[2]))

    def bounds(self) -> Box | None:
        if self._bounds is None and self.triangles:
            self._bounds = self._box(self.triangles)
        return self._bounds

    def body_bounds(self) -> Box | None:
        return self._box(t for t, solid in zip(self.triangles, self.body) if solid)

    def body_slabs(self, step: float = SLAB) -> tuple[Box, ...]:
        solid = [t for t, keep in zip(self.triangles, self.body) if keep]
        box = self._box(solid)
        if box is None:
            return ()
        top, bottom = box[0][1], box[1][1]
        edges = [bottom]
        while edges[-1] - step > top + SLAB_EPS:
            edges.append(edges[-1] - step)
        edges.append(top)
        slabs: list[Box] = []
        for low, high in zip(edges[1:], edges):
            xs: list[float] = []
            zs: list[float] = []
            for t in solid:
                if max(t[1], t[4], t[7]) < low or min(t[1], t[4], t[7]) > high:
                    continue
                for p in _clip_y(t, low, high):
                    xs.append(p[0])
                    zs.append(p[2])
            if not xs:
                continue
            slab = ((min(xs), low, min(zs)), (max(xs), high, max(zs)))
            last = slabs[-1] if slabs else None
            if last is not None and all(abs(last[0][i] - slab[0][i]) <= SLAB_SAME and abs(last[1][i] - slab[1][i]) <= SLAB_SAME for i in (0, 2)):
                slabs[-1] = ((last[0][0], low, last[0][2]), last[1])
            else:
                slabs.append(slab)
        return tuple(slabs)

    def bottom(self) -> float | None:
        box = self.bounds()
        return None if box is None else box[1][1]

    def footprint(self, depth: float = FOOTPRINT_DEPTH) -> Footprint | None:
        yb = self.bottom()
        if yb is None:
            return None
        floor = yb - depth
        xs: list[float] = []
        zs: list[float] = []
        for t in self.triangles:
            for i in (0, 3, 6):
                if t[i + 1] >= floor:
                    xs.append(t[i])
                    zs.append(t[i + 2])
        return Footprint(min(xs), max(xs), min(zs), max(zs), yb)

    def _build(self) -> None:
        xz: dict[tuple[int, int], list[int]] = {}
        along_x: dict[int, list[int]] = {}
        along_z: dict[int, list[int]] = {}
        for index, t in enumerate(self.triangles):
            xs = (t[0], t[3], t[6])
            zs = (t[2], t[5], t[8])
            cx = _cells(min(xs), max(xs))
            cz = _cells(min(zs), max(zs))
            for i in cx:
                along_z.setdefault(i, []).append(index)
                for k in cz:
                    xz.setdefault((i, k), []).append(index)
            for k in cz:
                along_x.setdefault(k, []).append(index)
        self._xz, self._along_x, self._along_z = xz, along_x, along_z

    def _near(self, px: float, pz: float) -> list[int]:
        if self._xz is None:
            self._build()
        assert self._xz is not None
        return self._xz.get((_cell(px), _cell(pz)), [])

    def covered(self, px: float, pz: float, y: float, tolerance: float = 0.05) -> bool:
        for index in self._near(px, pz):
            t = self.triangles[index]
            if abs(t[1] - y) > tolerance or abs(t[4] - y) > tolerance or abs(t[7] - y) > tolerance:
                continue
            if abs(_area_2d(t)) < 1e-9:
                continue
            if _inside_2d(px, pz, t[0], t[2], t[3], t[5], t[6], t[8]):
                return True
        return False

    def crosses_vertical(self, px: float, pz: float, y0: float, y1: float) -> bool:
        low, high = min(y0, y1), max(y0, y1)
        for index in self._near(px, pz):
            t = self.triangles[index]
            if max(t[1], t[4], t[7]) < low or min(t[1], t[4], t[7]) > high:
                continue
            y = _height_at(t, px, pz)
            if y is not None and low <= y <= high:
                return True
        return False

    def ray_meets(self, origin: Vec3, direction: Vec3) -> bool:
        if self._along_x is None:
            self._build()
        assert self._along_x is not None and self._along_z is not None
        ox, oy, oz = origin
        if abs(direction[0]) > 0.5 and abs(direction[1]) < EPS and abs(direction[2]) < EPS:
            found = self._along_x.get(_cell(oz), [])
        elif abs(direction[2]) > 0.5 and abs(direction[0]) < EPS and abs(direction[1]) < EPS:
            found = self._along_z.get(_cell(ox), [])
        else:
            found = range(len(self.triangles))  # type: ignore[assignment]
        for index in found:
            t = self.triangles[index]
            if max(t[1], t[4], t[7]) < oy - EPS or min(t[1], t[4], t[7]) > oy + EPS:
                continue
            if _ray_hit(t, origin, direction) is not None:
                return True
        return False
