from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from ..connector import MATE_COS, Connector, make
from ..geometry import Mesh
from ..vec import Pose, Vec3, add, dot, scale, sub
from . import Freedom, Kind, Mate, parallel, register
from ._probe import Slices, crosses, off_line, ring
from ._shaft import collar_place, ends, join, piece, placed_on, seat, unscaled, unscaled_across

DATA_FILE = Path(__file__).with_name("pin.json")


def _load(path: Path = DATA_FILE) -> dict[str, Any]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        raise RuntimeError(f"the pin kind's data file {path.name} cannot be read: {error}") from error
    for key in ("version", "unit_tolerance", "line_tolerance", "join_gap", "pin_step", "max_depth", "lone_depth", "bore_probe", "pins", "faces"):
        if key not in data:
            raise RuntimeError(f"the pin kind's data file {path.name} has no '{key}'")
    for file, pin in data["pins"].items():
        if pin.get("kind") not in PIN_KINDS:
            raise RuntimeError(f"the pin kind's data file {path.name} gives {file} a kind that is not a pin")
    return data


PIN_KINDS = ("pin", "pin_friction")
HOLE = "pin_hole"


def _vec(values: list[float]) -> Vec3:
    return (float(values[0]), float(values[1]), float(values[2]))


DATA = _load()
VERSION = str(DATA["version"])
PIECE = "piece:"


class PinKind(Kind):
    version = VERSION
    body = True
    spans = True
    line = False

    def __init__(self, name: str, data: dict[str, Any] = DATA) -> None:
        self.name = name
        self.mates_with = frozenset({HOLE})
        self.pins = {file.lower(): pin for file, pin in data["pins"].items() if pin["kind"] == name}
        self.tolerance = float(data["unit_tolerance"])
        self.line_tolerance = float(data["line_tolerance"])
        self.gap = float(data["join_gap"])
        self.step = float(data["pin_step"])

    def claims(self, file_name: str) -> bool:
        return file_name in self.pins

    def from_reference(self, file_name: str, transform: Pose) -> list[Connector]:
        if not unscaled(transform, self.tolerance):
            return []
        pin = self.pins[file_name]
        made = piece(self.name, transform, _vec(pin["tip"]), _vec(pin["base"]), None, PIECE + file_name)
        return [] if made is None else [made]

    def settle(self, mesh: Mesh, own: list[Connector]) -> list[Connector]:
        pieces = [c for c in own if c.source.startswith(PIECE)]
        kept = [c for c in own if not c.source.startswith(PIECE)]
        for start, axis, size, first in join(pieces, self.line_tolerance, self.gap, aligned=True):
            kept.append(make(self.name, start, axis, length=size, source=first.source[len(PIECE):]))
        return kept

    def mate(self, a: Connector, b: Connector) -> Mate | None:
        if not parallel(a.axis, b.axis):
            return None
        t = collar_place(a.length, b.length, placed_on(a, b), self.step)
        return seat(a, b, t, Freedom.hinge(a.axis, -180.0, 180.0))


class PinHoleKind(Kind):
    name = HOLE
    mates_with = frozenset()
    version = VERSION
    body = True
    line = True

    def __init__(self, data: dict[str, Any] = DATA) -> None:
        self.faces = {file.lower(): face for file, face in data["faces"].items()}
        self.tolerance = float(data["unit_tolerance"])
        self.line_tolerance = float(data["line_tolerance"])
        self.most = float(data["max_depth"])
        self.lone = float(data["lone_depth"])
        self.probe = data["bore_probe"]

    def claims(self, file_name: str) -> bool:
        return file_name in self.faces

    def from_reference(self, file_name: str, transform: Pose) -> list[Connector]:
        if not unscaled_across(transform, self.tolerance):
            return []
        face = self.faces[file_name]
        made = piece(self.name, transform, _vec(face["face"]), _vec(face["floor"]), None, PIECE + file_name)
        return [] if made is None else [made]

    def settle(self, mesh: Mesh, own: list[Connector]) -> list[Connector]:
        faces = [c for c in own if c.source.startswith(PIECE)]
        kept = [c for c in own if not c.source.startswith(PIECE)]
        points = [ends(c)[0] for c in faces]
        pairs: list[tuple[float, int, int]] = []
        for i, a in enumerate(faces):
            for j in range(i + 1, len(faces)):
                b = faces[j]
                if dot(a.axis, b.axis) > -MATE_COS or off_line(points[j], points[i], a.axis) > self.line_tolerance:
                    continue
                depth = dot(sub(points[j], points[i]), a.axis)
                if 0.0 < depth <= self.most:
                    pairs.append((depth, i, j))
        used: set[int] = set()
        for depth, i, j in sorted(pairs):
            if i in used or j in used:
                continue
            used.update((i, j))
            middle = scale(add(points[i], points[j]), 0.5)
            kept.append(make(self.name, middle, faces[i].axis, length=depth, source=faces[i].source[len(PIECE):]))
        for i, face in enumerate(faces):
            if i not in used:
                depth = self.bore(mesh, points[i], face.axis)
                middle = add(points[i], scale(face.axis, depth / 2))
                kept.append(make(self.name, middle, face.axis, length=depth, source="one-face:" + face.source[len(PIECE):]))
        return kept

    def bore(self, mesh: Mesh, face: Vec3, inward: Vec3) -> float:
        probe = self.probe
        start, step, most = float(probe["start"]), float(probe["step"]), float(probe["most"])
        inner, outer, least = float(probe["inner"]), float(probe["outer"]), int(probe["least_hits"])
        slices = Slices(face, inward, 0.0, most, outer + 0.5, mesh.triangles)
        directions = ring(inward, int(probe["probes"]))
        reached = 0.0
        s = start
        while s <= most + 1e-9:
            centre = add(face, scale(inward, s))
            near = slices.near(s)
            walls = sum(1 for d in directions if any(crosses(add(centre, scale(d, inner)), add(centre, scale(d, outer)), t) for t in near))
            if walls < least:
                break
            reached = s
            s += step
        if reached <= 0.0:
            return self.lone
        return round(reached + step / 2, 3)


PINS = [register(PinKind(name)) for name in PIN_KINDS]
PIN_HOLE = register(PinHoleKind())
