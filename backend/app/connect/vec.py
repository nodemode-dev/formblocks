from __future__ import annotations

import math
from dataclasses import dataclass

Vec3 = tuple[float, float, float]
Mat3 = tuple[float, float, float, float, float, float, float, float, float]

ZERO: Vec3 = (0.0, 0.0, 0.0)
IDENTITY: Mat3 = (1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0)
UP: Vec3 = (0.0, -1.0, 0.0)
DOWN: Vec3 = (0.0, 1.0, 0.0)


def add(a: Vec3, b: Vec3) -> Vec3:
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def sub(a: Vec3, b: Vec3) -> Vec3:
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def scale(a: Vec3, k: float) -> Vec3:
    return (a[0] * k, a[1] * k, a[2] * k)


def dot(a: Vec3, b: Vec3) -> float:
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def cross(a: Vec3, b: Vec3) -> Vec3:
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def length(a: Vec3) -> float:
    return math.sqrt(dot(a, a))


def distance(a: Vec3, b: Vec3) -> float:
    return length(sub(a, b))


def normalise(a: Vec3) -> Vec3:
    n = length(a)
    if n < 1e-12:
        raise ValueError("cannot normalise a zero vector")
    return (a[0] / n, a[1] / n, a[2] / n)


def round_to(value: float, step: float) -> float:
    rounded = round(value, 3) if step <= 0 else round(value / step) * step
    return 0.0 if rounded == 0 else rounded


def round_vec(a: Vec3, step: float) -> Vec3:
    return (round_to(a[0], step), round_to(a[1], step), round_to(a[2], step))


def tidy(a: Vec3, places: int = 12) -> Vec3:
    return tuple(0.0 if abs(v) < 10.0**-places else round(v, places) for v in a)  # type: ignore[return-value]


def apply(m: Mat3, v: Vec3) -> Vec3:
    return (
        m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
        m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
        m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
    )


def matmul(a: Mat3, b: Mat3) -> Mat3:
    return (
        a[0] * b[0] + a[1] * b[3] + a[2] * b[6],
        a[0] * b[1] + a[1] * b[4] + a[2] * b[7],
        a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
        a[3] * b[0] + a[4] * b[3] + a[5] * b[6],
        a[3] * b[1] + a[4] * b[4] + a[5] * b[7],
        a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
        a[6] * b[0] + a[7] * b[3] + a[8] * b[6],
        a[6] * b[1] + a[7] * b[4] + a[8] * b[7],
        a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
    )


def transpose(m: Mat3) -> Mat3:
    return (m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8])


def determinant(m: Mat3) -> float:
    a, b, c, d, e, f, g, h, i = m
    return a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)


def column(m: Mat3, index: int) -> Vec3:
    return (m[index], m[3 + index], m[6 + index])


def columns(m: Mat3) -> tuple[Vec3, Vec3, Vec3]:
    return (column(m, 0), column(m, 1), column(m, 2))


def inverse(m: Mat3) -> Mat3:
    det = determinant(m)
    if abs(det) < 1e-12:
        raise ValueError("matrix is singular")
    a, b, c, d, e, f, g, h, i = m
    k = 1.0 / det
    return (
        (e * i - f * h) * k,
        (c * h - b * i) * k,
        (b * f - c * e) * k,
        (f * g - d * i) * k,
        (a * i - c * g) * k,
        (c * d - a * f) * k,
        (d * h - e * g) * k,
        (b * g - a * h) * k,
        (a * e - b * d) * k,
    )


def snap_unit(value: float, tolerance: float = 1e-9) -> float:
    for target in (0.0, 1.0, -1.0):
        if abs(value - target) <= tolerance:
            return target
    return value


def rotation_about(axis: Vec3, quarter_turns: int) -> Mat3:
    turns = quarter_turns % 4
    x, y, z = normalise(axis)
    x, y, z = snap_unit(x), snap_unit(y), snap_unit(z)
    c = (1.0, 0.0, -1.0, 0.0)[turns]
    s = (0.0, 1.0, 0.0, -1.0)[turns]
    t = 1.0 - c
    return tuple(
        snap_unit(v)
        for v in (
            t * x * x + c,
            t * x * y - s * z,
            t * x * z + s * y,
            t * x * y + s * z,
            t * y * y + c,
            t * y * z - s * x,
            t * x * z - s * y,
            t * y * z + s * x,
            t * z * z + c,
        )
    )  # type: ignore[return-value]


@dataclass(frozen=True, slots=True)
class Pose:
    rotation: Mat3 = IDENTITY
    translation: Vec3 = ZERO

    def point(self, v: Vec3) -> Vec3:
        return add(apply(self.rotation, v), self.translation)

    def direction(self, v: Vec3) -> Vec3:
        return normalise(apply(self.rotation, v))

    def compose(self, inner: Pose) -> Pose:
        return Pose(matmul(self.rotation, inner.rotation), self.point(inner.translation))

    def inverse(self) -> Pose:
        r = inverse(self.rotation)
        return Pose(r, apply(r, scale(self.translation, -1.0)))

    def moved(self, d: Vec3) -> Pose:
        return Pose(self.rotation, add(self.translation, d))

    def as_list(self) -> list[float]:
        return [*self.translation, *self.rotation]

    @classmethod
    def from_ldraw(cls, position: Vec3, matrix: Mat3) -> Pose:
        return cls(tuple(float(v) for v in matrix), tuple(float(v) for v in position))  # type: ignore[arg-type]
