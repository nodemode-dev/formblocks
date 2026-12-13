from __future__ import annotations

import json
import math
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from ..connector import Connector, make
from ..vec import IDENTITY, Pose, Vec3, apply, column, cross, distance, dot, length, normalise, scale, sub
from . import Freedom, Kind, Mate, register

DATA_FILE = Path(__file__).with_name("ball.json")
BALL = "ball"
SOCKET = "ball_socket"


def _load(path: Path = DATA_FILE) -> dict[str, Any]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        raise RuntimeError(f"the ball kind's data file {path.name} cannot be read: {error}") from error
    for key in ("version", "unit_tolerance", "size_tolerance", "balls", "spheres", "sockets"):
        if key not in data:
            raise RuntimeError(f"the ball kind's data file {path.name} has no '{key}'")
    return data


DATA = _load()
VERSION = str(DATA["version"])


def _vec(values: list[float]) -> Vec3:
    return (float(values[0]), float(values[1]), float(values[2]))


def _scales(transform: Pose) -> tuple[float, float, float]:
    return tuple(length(column(transform.rotation, i)) for i in range(3))  # type: ignore[return-value]


def _even(transform: Pose, tolerance: float) -> float | None:
    sizes = _scales(transform)
    if max(sizes) - min(sizes) > tolerance * max(sizes):
        return None
    return sum(sizes) / 3


def _direction(transform: Pose, axis: Vec3) -> Vec3:
    size = _even(transform, 1.0) or 1.0
    turned = apply(transform.rotation, axis)
    return (turned[0] / size, turned[1] / size, turned[2] / size)


class BallHalf(Kind):
    body = True
    version = VERSION

    def __init__(self, name: str, partner: str, data: dict[str, Any] = DATA) -> None:
        self.name = name
        self.mates_with = frozenset({partner})
        self.tolerance = float(data["unit_tolerance"])
        self.size_tolerance = float(data["size_tolerance"])
        if name == BALL:
            self.files = {file.lower(): entry for file, entry in data["balls"].items()}
            self.spheres = {file.lower(): entry for file, entry in data["spheres"].items()}
        else:
            self.files = {file.lower(): entry for file, entry in data["sockets"].items()}
            self.spheres = {}

    def claims(self, file_name: str) -> bool:
        return file_name in self.files or file_name in self.spheres

    def from_reference(self, file_name: str, transform: Pose) -> list[Connector]:
        entry = self.files.get(file_name)
        if entry is not None:
            if _even(transform, self.tolerance) is None or abs(_scales(transform)[0] - 1.0) > self.tolerance:
                return []
            centre = transform.point(_vec(entry["centre"]))
            rest = None if "rest" not in entry else _direction(transform, _vec(entry["rest"]))
            return [make(self.name, centre, _direction(transform, _vec(entry["axis"])), ref=rest, length=float(entry["radius"]), source=file_name)]
        sphere = self.spheres.get(file_name)
        if sphere is None:
            return []
        size = _even(transform, self.tolerance)
        low, high = (float(v) for v in sphere["radius"])
        if size is None or not low <= size <= high:
            return []
        return [make(self.name, transform.point((0.0, 0.0, 0.0)), _direction(transform, (0.0, 1.0, 0.0)), length=round(size, 3), source=file_name)]

    def mate(self, a: Connector, b: Connector) -> Mate | None:
        if a.length > 0 and b.length > 0 and abs(a.length - b.length) > self.size_tolerance:
            return None
        return Mate(Pose(IDENTITY, sub(b.position, a.position)), distance(a.position, b.position), Freedom.ball())


HALVES = (register(BallHalf(BALL, SOCKET)), register(BallHalf(SOCKET, BALL)))

LIMITS = {file.lower(): DATA["limits"][entry["limit"]] for file, entry in DATA["sockets"].items() if "limit" in entry}


@dataclass(frozen=True, slots=True)
class Lean:
    rise: float
    side: float
    allowed: float
    within: bool


def _clamp(value: float) -> float:
    return max(-1.0, min(1.0, value))


def lean(socket: Connector, ball: Connector) -> Lean | None:
    limit = LIMITS.get(socket.source.lower())
    if limit is None or socket.ref is None or socket.kind != SOCKET or ball.kind != BALL:
        return None
    up = normalise(scale(socket.axis, -1.0))
    rest = normalise(socket.ref)
    across = normalise(cross(rest, up))
    stem = normalise(ball.axis)
    rise = math.degrees(math.asin(_clamp(dot(stem, up))))
    if dot(stem, rest) < 0 and abs(rise) < 89.5:
        rise = math.copysign(180.0 - abs(rise), rise if rise else 1.0)
    side = abs(math.degrees(math.asin(_clamp(dot(stem, across)))))
    level = max(0.0, min(1.0, abs(rise) / float(limit["rise"])))
    allowed = float(limit["side"]) - (float(limit["side"]) - float(limit["side_upright"])) * level
    slack = float(limit["slack"])
    within = -float(limit["below"]) - slack <= rise <= float(limit["rise"]) + float(limit["side_upright"]) + slack and side <= allowed + slack
    return Lean(round(rise, 2), round(side, 2), round(allowed, 2), within)
