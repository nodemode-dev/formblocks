from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from ..connector import Connector, make
from ..vec import UP, Pose, apply, column, length
from . import Kind, Mate, axial_mate, register

DATA_FILE = Path(__file__).with_name("stud.json")


def _load(path: Path = DATA_FILE) -> dict[str, Any]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        raise RuntimeError(f"the stud kind's data file {path.name} cannot be read: {error}") from error
    for key in ("version", "studs", "tubes", "stud", "tube", "grid", "blocked", "spin_degrees"):
        if key not in data:
            raise RuntimeError(f"the stud kind's data file {path.name} has no '{key}'")
    return data


DATA = _load()
VERSION = str(DATA["version"])
SPIN = float(DATA["spin_degrees"])


def _unit_columns(transform: Pose, indices: tuple[int, ...], tolerance: float) -> bool:
    return all(abs(length(column(transform.rotation, i)) - 1.0) <= tolerance for i in indices)


class StudKind(Kind):
    name = "stud"
    mates_with = frozenset({"anti_stud"})
    version = VERSION
    body = False

    def __init__(self, data: dict[str, Any] = DATA) -> None:
        self.files = frozenset(name.lower() for name in data["studs"])
        self.tolerance = float(data["stud"]["unit_tolerance"])

    def claims(self, file_name: str) -> bool:
        return file_name in self.files

    def from_reference(self, file_name: str, transform: Pose) -> list[Connector]:
        if not _unit_columns(transform, (0, 1, 2), self.tolerance):
            return []
        axis = apply(transform.rotation, UP)
        return [make(self.name, transform.translation, axis, source=file_name)]

    def mate(self, a: Connector, b: Connector) -> Mate | None:
        return axial_mate(a, b, SPIN)


STUD = register(StudKind())
