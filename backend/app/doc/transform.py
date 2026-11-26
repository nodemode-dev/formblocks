from __future__ import annotations

from collections.abc import Iterable, Sequence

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


def centre(points: Iterable[Sequence[float]]) -> list[float]:
    found = list(points)
    if not found:
        return [0.0, 0.0, 0.0]
    return [tidy((min(p[i] for p in found) + max(p[i] for p in found)) / 2) for i in range(3)]


def turn_about(matrix: Sequence[float], position: Sequence[float], turn: Sequence[float], pivot: Sequence[float]) -> tuple[list[float], list[float]]:
    return mat_mul(turn, matrix), add(mat_vec(turn, sub(position, pivot)), pivot)


def inside(position: Sequence[float]) -> bool:
    return all(abs(v) <= LIMIT for v in position)
