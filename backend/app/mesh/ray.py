from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from .mesh import PartMesh
from .scene import placement_to_scene

PARALLEL = 1e-12
EDGE = 1e-9


@dataclass(frozen=True, eq=False)
class Triangles:
    first: np.ndarray
    one: np.ndarray
    two: np.ndarray
    normals: np.ndarray
    low: np.ndarray
    high: np.ndarray

    @classmethod
    def of(cls, mesh: PartMesh) -> Triangles:
        corners = np.asarray(mesh.positions, dtype=np.float64).reshape(-1, 3, 3)
        first = corners[:, 0]
        one = corners[:, 1] - first
        two = corners[:, 2] - first
        raw = np.cross(one, two)
        size = np.linalg.norm(raw, axis=1)
        size[size < PARALLEL] = 1.0
        if len(corners):
            low, high = corners.min(axis=(0, 1)), corners.max(axis=(0, 1))
        else:
            low = high = np.zeros(3)
        return cls(first, one, two, raw / size[:, None], low, high)

    def __len__(self) -> int:
        return len(self.first)


@dataclass(frozen=True)
class RayHit:
    distance: float
    point: tuple[float, float, float]
    normal: tuple[float, float, float]
    triangle: int


def hit(triangles: Triangles, origin, direction) -> RayHit | None:
    if not len(triangles):
        return None
    o = np.asarray(origin, dtype=np.float64)
    d = np.asarray(direction, dtype=np.float64)
    if not np.isfinite(box_entries(triangles.low[None], triangles.high[None], o, d)[0]):
        return None
    p = np.cross(d, triangles.two)
    det = np.einsum("ij,ij->i", triangles.one, p)
    usable = np.abs(det) > PARALLEL
    inv = np.zeros_like(det)
    inv[usable] = 1.0 / det[usable]
    s = o - triangles.first
    u = np.einsum("ij,ij->i", s, p) * inv
    q = np.cross(s, triangles.one)
    v = (q @ d) * inv
    t = np.einsum("ij,ij->i", triangles.two, q) * inv
    good = usable & (u >= -EDGE) & (v >= -EDGE) & (u + v <= 1 + EDGE) & (t > EDGE)
    if not np.any(good):
        return None
    index = int(np.flatnonzero(good)[np.argmin(t[good])])
    distance = float(t[index])
    normal = triangles.normals[index]
    if float(normal @ d) > 0:
        normal = -normal
    point = o + d * distance
    return RayHit(distance, tuple(point.tolist()), tuple(normal.tolist()), index)


def hit_placed(triangles: Triangles, position, matrix, origin, direction) -> RayHit | None:
    transform = placement_to_scene(tuple(position), tuple(matrix))
    rotation = transform[:3, :3]
    back = np.linalg.inv(rotation)
    o = back @ (np.asarray(origin, dtype=np.float64) - transform[:3, 3])
    d = back @ np.asarray(direction, dtype=np.float64)
    scale = float(np.linalg.norm(d))
    if scale < PARALLEL:
        return None
    found = hit(triangles, o, d / scale)
    if found is None:
        return None
    point = rotation @ np.asarray(found.point) + transform[:3, 3]
    normal = back.T @ np.asarray(found.normal)
    normal = normal / max(float(np.linalg.norm(normal)), PARALLEL)
    distance = float(np.linalg.norm(point - np.asarray(origin, dtype=np.float64)))
    return RayHit(distance, tuple(point.tolist()), tuple(normal.tolist()), found.triangle)


def box_entries(lows: np.ndarray, highs: np.ndarray, origin, direction) -> np.ndarray:
    o = np.asarray(origin, dtype=np.float64)
    d = np.asarray(direction, dtype=np.float64)
    flat = np.abs(d) < PARALLEL
    safe = np.where(flat, 1.0, d)
    a = (lows - o) / safe
    b = (highs - o) / safe
    outside = np.any(flat & ((o < lows) | (o > highs)), axis=1)
    a = np.where(flat, -np.inf, a)
    b = np.where(flat, np.inf, b)
    near = np.max(np.minimum(a, b), axis=1)
    far = np.min(np.maximum(a, b), axis=1)
    entry = np.maximum(near, 0.0)
    return np.where(outside | (far < entry), np.inf, entry)
