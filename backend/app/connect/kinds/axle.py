from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from ..connector import Connector, make
from ..geometry import Mesh
from ..vec import Pose, Vec3, add, scale
from . import Freedom, Kind, Mate, parallel, register
from ._shaft import join, piece, placed_on, quarter_off, seat, slide_place, unscaled_across

DATA_FILE = Path(__file__).with_name("axle.json")
AXLE = "axle"
AXLE_HOLE = "axle_hole"
ROUND_HOLE = "pin_hole"
PIECE = "piece:"


def _load(path: Path = DATA_FILE) -> dict[str, Any]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        raise RuntimeError(f"the axle kind's data file {path.name} cannot be read: {error}") from error
    for key in ("version", "unit_tolerance", "line_tolerance", "join_gap", "least_axle", "cross_degrees", "axles", "holes"):
        if key not in data:
            raise RuntimeError(f"the axle kind's data file {path.name} has no '{key}'")
    return data


def _vec(values: list[float]) -> Vec3:
    return (float(values[0]), float(values[1]), float(values[2]))


DATA = _load()
VERSION = str(DATA["version"])


class _Pieces(Kind):
    version = VERSION
    body = True
    line = True
    table_key = ""

    def __init__(self, data: dict[str, Any] = DATA) -> None:
        self.table = {file.lower(): item for file, item in data[self.table_key].items()}
        self.tolerance = float(data["unit_tolerance"])
        self.line_tolerance = float(data["line_tolerance"])
        self.gap = float(data["join_gap"])
        self.least = float(data["least_axle"])
        self.cross = float(data["cross_degrees"])

    def claims(self, file_name: str) -> bool:
        return file_name in self.table

    def from_reference(self, file_name: str, transform: Pose) -> list[Connector]:
        if not unscaled_across(transform, self.tolerance):
            return []
        item = self.table[file_name]
        made = piece(self.name, transform, _vec(item["start"]), _vec(item["end"]), _vec(item["ref"]), PIECE + file_name)
        return [] if made is None else [made]

    def joined(self, own: list[Connector]) -> tuple[list[tuple[Vec3, Vec3, float, Connector]], list[Connector]]:
        pieces = [c for c in own if c.source.startswith(PIECE)]
        kept = [c for c in own if not c.source.startswith(PIECE)]
        return join(pieces, self.line_tolerance, self.gap, aligned=False), kept


class AxleKind(_Pieces):
    name = AXLE
    mates_with = frozenset({AXLE_HOLE, ROUND_HOLE})
    takes_step = True
    spans = True
    table_key = "axles"

    def settle(self, mesh: Mesh, own: list[Connector]) -> list[Connector]:
        stretches, kept = self.joined(own)
        for start, axis, size, first in stretches:
            if size >= self.least:
                kept.append(make(self.name, start, axis, ref=first.ref, length=size, source=first.source[len(PIECE):]))
        return kept

    def mate(self, a: Connector, b: Connector, step: float = 0.0) -> Mate | None:
        if not parallel(a.axis, b.axis):
            return None
        t = slide_place(a.length, b.length, placed_on(a, b), step)
        if b.kind == AXLE_HOLE:
            if quarter_off(a.ref, b.ref, a.axis) > self.cross:
                return None
            half = b.length / 2
            return seat(a, b, t, Freedom.slide(half - t, a.length - half - t))
        return seat(a, b, t, Freedom.hinge(a.axis, -180.0, 180.0))


class AxleHoleKind(_Pieces):
    name = AXLE_HOLE
    mates_with = frozenset()
    table_key = "holes"

    def settle(self, mesh: Mesh, own: list[Connector]) -> list[Connector]:
        stretches, kept = self.joined(own)
        for start, axis, size, first in stretches:
            kept.append(make(self.name, add(start, scale(axis, size / 2)), axis, ref=first.ref, length=size, source=first.source[len(PIECE):]))
        return kept


AXLE_KIND = register(AxleKind())
AXLE_HOLE_KIND = register(AxleHoleKind())
