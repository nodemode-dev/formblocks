from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

from ..connector import Connector, make
from ..vec import Pose, Vec3, apply, column, dot, length, scale, sub
from . import Kind, Mate, line_mate, register

DATA_FILE = Path(__file__).with_name("hinge.json")


def _load(path: Path = DATA_FILE) -> dict[str, Any]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        raise RuntimeError(f"the hinge kind's data file {path.name} cannot be read: {error}") from error
    for key in ("version", "unit_tolerance", "min_opening_degrees", "families", "halves"):
        if key not in data:
            raise RuntimeError(f"the hinge kind's data file {path.name} has no '{key}'")
    names = {name for pair in data["families"].values() for name in pair}
    for file, half in data["halves"].items():
        if half.get("kind") not in names:
            raise RuntimeError(f"the hinge kind's data file {path.name} gives {file} a kind no family names")
    return data


DATA = _load()
VERSION = str(DATA["version"])


def _vec(values: list[float]) -> Vec3:
    return (float(values[0]), float(values[1]), float(values[2]))


def flat(v: Vec3, axis: Vec3) -> Vec3 | None:
    out = sub(v, scale(axis, dot(v, axis)))
    size = length(out)
    if size < 1e-9:
        return None
    return scale(out, 1.0 / size)


def opening(a: Connector, b: Connector) -> float | None:
    if a.ref is None or b.ref is None:
        return None
    first = flat(a.ref, a.axis)
    second = flat(b.ref, a.axis)
    if first is None or second is None:
        return None
    return math.degrees(math.acos(max(-1.0, min(1.0, dot(first, second)))))


class HingeHalf(Kind):
    body = True
    version = VERSION
    line = True

    def __init__(self, name: str, partner: str, data: dict[str, Any] = DATA) -> None:
        self.name = name
        self.mates_with = frozenset({partner})
        self.halves = {file.lower(): half for file, half in data["halves"].items() if half["kind"] == name}
        self.tolerance = float(data["unit_tolerance"])
        self.least = float(data["min_opening_degrees"])

    def claims(self, file_name: str) -> bool:
        return file_name in self.halves

    def from_reference(self, file_name: str, transform: Pose) -> list[Connector]:
        if not all(abs(length(column(transform.rotation, i)) - 1.0) <= self.tolerance for i in range(3)):
            return []
        half = self.halves[file_name]
        axis = apply(transform.rotation, _vec(half["axis"]))
        ref = apply(transform.rotation, _vec(half["ref"]))
        return [make(self.name, transform.point(_vec(half["point"])), axis, ref=ref, source=file_name)]

    def mate(self, a: Connector, b: Connector) -> Mate | None:
        angle = opening(a, b)
        if angle is not None and angle < self.least:
            return None
        return line_mate(a, b)


def _register(data: dict[str, Any] = DATA) -> list[Kind]:
    made: list[Kind] = []
    for first, second in data["families"].values():
        made.append(register(HingeHalf(first, second, data)))
        made.append(register(HingeHalf(second, first, data)))
    return made


HALVES = _register()
