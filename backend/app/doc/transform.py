from __future__ import annotations

import math
from collections.abc import Iterable, Sequence

import numpy as np

IDENTITY = (1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0)
LIMIT = 1_000_000.0
SINGULAR = 1e-9
AXES = ("x", "y", "z")

_QUARTER = {
    "x": (1.0, 0.0, 0.0, 0.0, 0.0, -1.0, 0.0, 1.0, 0.0),
    "y": (0.0, 0.0, 1.0, 0.0, 1.0, 0.0, -1.0, 0.0, 0.0),
    "z": (0.0, -1.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0),
}


def tidy(value: float) -> float:
    value = float(value)
    return 0.0 if value == 0 else value


def vec(values: Sequence[float]) -> list[float]:
    return [tidy(v) for v in values]


def add(a: Sequence[float], b: Sequence[float]) -> list[float]:
    return [tidy(a[i] + b[i]) for i in range(3)]


def sub(a: Sequence[float], b: Sequence[float]) -> list[float]:
    return [tidy(a[i] - b[i]) for i in range(3)]


def mat_mul(a: Sequence[float], b: Sequence[float]) -> list[float]:
    return [tidy(sum(a[r * 3 + k] * b[k * 3 + c] for k in range(3))) for r in range(3) for c in range(3)]


def mat_vec(m: Sequence[float], v: Sequence[float]) -> list[float]:
    return [tidy(sum(m[r * 3 + k] * v[k] for k in range(3))) for r in range(3)]


def det(m: Sequence[float]) -> float:
    a, b, c, d, e, f, g, h, i = m
    return a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)


def quarter_turn(axis: str, turns: int) -> list[float]:
    out = list(IDENTITY)
    for _ in range(turns % 4):
        out = mat_mul(_QUARTER[axis], out)
    return out


TURN_PLACES = 6
PLACE_PLACES = 3
ANGLE_LIMIT = 3600.0


def unit(axis: Sequence[float]) -> list[float]:
    size = math.sqrt(sum(float(v) * float(v) for v in axis))
    if not math.isfinite(size) or size < SINGULAR:
        raise ValueError("an axis needs a direction that is not zero")
    out = [float(v) / size for v in axis]
    return [tidy(round(v)) if abs(v - round(v)) < 1e-12 else v for v in out]


def principal(axis: Sequence[float]) -> bool:
    return sum(1 for v in axis if v != 0) == 1


def quarters(degrees: float) -> int | None:
    count = float(degrees) / 90.0
    return int(round(count)) if abs(count - round(count)) < 1e-9 else None


def exact(axis: Sequence[float], degrees: float) -> bool:
    return quarters(degrees) is not None and principal(unit(axis))


def turn_by(axis: Sequence[float], degrees: float) -> list[float]:
    x, y, z = unit(axis)
    whole = quarters(degrees)
    if whole is not None:
        c, s = (1.0, 0.0, -1.0, 0.0)[whole % 4], (0.0, 1.0, 0.0, -1.0)[whole % 4]
    else:
        c, s = math.cos(math.radians(degrees)), math.sin(math.radians(degrees))
    t = 1.0 - c
    return vec((
        t * x * x + c, t * x * y - s * z, t * x * z + s * y,
        t * x * y + s * z, t * y * y + c, t * y * z - s * x,
        t * x * z - s * y, t * y * z + s * x, t * z * z + c,
    ))


def settle(matrix: Sequence[float]) -> list[float]:
    m = np.asarray(matrix, dtype=np.float64).reshape(3, 3)
    u, sizes, vt = np.linalg.svd(m)
    if np.all(np.abs(sizes - 1.0) < 1e-3):
        m = u @ vt
    return [tidy(round(float(v), TURN_PLACES)) for v in m.reshape(9)]


def settle_place(position: Sequence[float]) -> list[float]:
    return [tidy(round(float(v), PLACE_PLACES)) for v in position]


def centre(points: Iterable[Sequence[float]]) -> list[float]:
    found = list(points)
    if not found:
        return [0.0, 0.0, 0.0]
    return [tidy((min(p[i] for p in found) + max(p[i] for p in found)) / 2) for i in range(3)]


def turn_about(matrix: Sequence[float], position: Sequence[float], turn: Sequence[float], pivot: Sequence[float]) -> tuple[list[float], list[float]]:
    return mat_mul(turn, matrix), add(mat_vec(turn, sub(position, pivot)), pivot)


def inside(position: Sequence[float]) -> bool:
    return all(abs(v) <= LIMIT for v in position)
