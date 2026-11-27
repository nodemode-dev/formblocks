from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

from ..connector import Connector, make
from ..geometry import Footprint, Mesh
from ..vec import DOWN, UP, Pose, Vec3, apply, column, dot, length
from . import Kind, Mate, axial_mate, register

DATA_FILE = Path(__file__).with_name("stud.json")
STUD_NAME = "stud"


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
    name = STUD_NAME
    mates_with = frozenset({"anti_stud"})
    version = VERSION
    body = False

    def __init__(self, data: dict[str, Any] = DATA) -> None:
        self.files = frozenset(name.lower() for name in data["studs"])
        self.tolerance = float(data["stud"]["unit_tolerance"])
        blocked = data["blocked"]
        self.plane = float(blocked["plane"])
        self.grow = float(blocked["grow"])
        self.upright = math.cos(math.radians(float(blocked["upright_degrees"])))

    def claims(self, file_name: str) -> bool:
        return file_name in self.files

    def from_reference(self, file_name: str, transform: Pose) -> list[Connector]:
        if not _unit_columns(transform, (0, 1, 2), self.tolerance):
            return []
        axis = apply(transform.rotation, UP)
        return [make(self.name, transform.translation, axis, source=file_name)]

    def mate(self, a: Connector, b: Connector) -> Mate | None:
        return axial_mate(a, b, SPIN)

    def blocks(self, connector: Connector, other: Any) -> bool:
        footprint = other.shape.footprint
        if footprint is None:
            return False
        inverse = other.pose.inverse()
        x, y, z = inverse.point(connector.position)
        if abs(y - footprint.bottom) > self.plane:
            return False
        if dot(inverse.direction(connector.axis), UP) < self.upright:
            return False
        grow = self.grow
        return footprint.x0 - grow <= x <= footprint.x1 + grow and footprint.z0 - grow <= z <= footprint.z1 + grow


class AntiStudKind(Kind):
    name = "anti_stud"
    mates_with = frozenset({"stud"})
    version = VERSION
    body = True

    def __init__(self, data: dict[str, Any] = DATA) -> None:
        tube = data["tube"]
        self.files = frozenset(name.lower() for name in data["tubes"])
        self.free_end = (0.0, float(tube["free_end_y"]), 0.0)
        self.tolerance = float(tube["unit_tolerance"])
        self.upright = math.cos(math.radians(float(tube["upright_degrees"])))
        self.settle_above = float(tube["settle_above"])
        self.settle_reach = float(tube["settle_reach"])
        self.grid = dict(data["grid"])

    def claims(self, file_name: str) -> bool:
        return file_name in self.files

    def from_reference(self, file_name: str, transform: Pose) -> list[Connector]:
        if not _unit_columns(transform, (0, 2), self.tolerance):
            return []
        axis = apply(transform.rotation, UP)
        if length(axis) < 1e-9:
            return []
        return [make(self.name, transform.point(self.free_end), axis, source=f"tube:{file_name}")]

    def settle(self, mesh: Mesh, own: list[Connector]) -> list[Connector]:
        yb = mesh.bottom()
        if yb is None:
            return own
        kept: list[Connector] = []
        for item in own:
            if not item.source.startswith("tube:") or dot(item.axis, DOWN) < self.upright:
                kept.append(item)
                continue
            gap = yb - item.position[1]
            if gap > self.settle_reach:
                continue
            if gap > self.settle_above:
                item = make(self.name, (item.position[0], yb, item.position[2]), item.axis, source=item.source)
            kept.append(item)
        return kept

    def from_mesh(self, mesh: Mesh, connectors: list[Connector]) -> list[Connector]:
        studs = [c.position for c in connectors if c.kind == STUD_NAME and dot(c.axis, UP) >= self.upright]
        return [make(self.name, point, DOWN, source="grid") for point in open_cells(mesh, self.grid, studs)]

    def mate(self, a: Connector, b: Connector) -> Mate | None:
        return axial_mate(a, b, SPIN)


RAYS = ((1.0, 0.0, 0.0), (-1.0, 0.0, 0.0), (0.0, 0.0, 1.0), (0.0, 0.0, -1.0))


def open_cells(mesh: Mesh, grid: dict[str, Any], studs: list[Vec3] | None = None) -> list[tuple[float, float, float]]:
    outline = mesh.footprint(float(grid["footprint_depth"]))
    if outline is None:
        return []
    found = grid_cells(mesh, outline, grid)
    if found or not studs:
        return found
    body = body_footprint(mesh, outline, grid, studs)
    return [] if body is None else grid_cells(mesh, body, grid)


def body_footprint(mesh: Mesh, outline: Footprint, grid: dict[str, Any], studs: list[Vec3]) -> Footprint | None:
    pitch = float(grid["pitch"])
    half = pitch / 2
    slack = pitch * float(grid["cell_tolerance"])
    inset = float(grid["body_inset"])
    x0 = min(p[0] for p in studs) - half
    x1 = max(p[0] for p in studs) + half
    z0 = min(p[2] for p in studs) - half
    z1 = max(p[2] for p in studs) + half
    for x, _y, z in studs:
        for offset in ((x - x0 - half) / pitch, (z - z0 - half) / pitch):
            if abs(offset - round(offset)) * pitch > slack:
                return None
    if x0 < outline.x0 - slack or x1 > outline.x1 + slack or z0 < outline.z0 - slack or z1 > outline.z1 + slack:
        return None
    if all(abs(a - b) <= slack for a, b in zip((x0, x1, z0, z1), (outline.x0, outline.x1, outline.z0, outline.z1))):
        return None
    inside = [
        (t[i], t[i + 1], t[i + 2])
        for t in mesh.triangles
        for i in (0, 3, 6)
        if x0 + inset < t[i] < x1 - inset and z0 + inset < t[i + 2] < z1 - inset
    ]
    if not inside:
        return None
    yb = max(p[1] for p in inside)
    floor = yb - float(grid["footprint_depth"])
    near = [
        (t[i], t[i + 2])
        for t in mesh.triangles
        for i in (0, 3, 6)
        if t[i + 1] >= floor and t[i + 1] <= yb + slack and x0 - slack <= t[i] <= x1 + slack and z0 - slack <= t[i + 2] <= z1 + slack
    ]
    if not near:
        return None
    edges = (min(p[0] for p in near), max(p[0] for p in near), min(p[1] for p in near), max(p[1] for p in near))
    if any(abs(a - b) > slack for a, b in zip(edges, (x0, x1, z0, z1))):
        return None
    return Footprint(x0, x1, z0, z1, yb)


def grid_cells(mesh: Mesh, footprint: Footprint, grid: dict[str, Any]) -> list[tuple[float, float, float]]:
    pitch = float(grid["pitch"])
    cells = footprint.whole_cells(pitch, float(grid["cell_tolerance"]))
    if cells is None:
        return []
    yb = footprint.bottom
    plane = float(grid["plane_tolerance"])
    top = yb - float(grid["probe_depth"])
    start = yb - float(grid["probe_start"])
    r = float(grid["probe_radius"])
    ray_y = yb - float(grid["ray_height"])
    half = pitch / 2
    found: list[tuple[float, float, float]] = []
    for k in range(cells[1]):
        cz = footprint.z0 + half + pitch * k
        for i in range(cells[0]):
            cx = footprint.x0 + half + pitch * i
            if mesh.covered(cx, cz, yb, plane):
                continue
            probes = ((cx, cz), (cx + r, cz), (cx - r, cz), (cx, cz + r), (cx, cz - r))
            if any(mesh.crosses_vertical(px, pz, start, top) for px, pz in probes):
                continue
            if not all(mesh.ray_meets((cx, ray_y, cz), direction) for direction in RAYS):
                continue
            found.append((cx, yb, cz))
    return found


STUD = register(StudKind())
ANTI_STUD = register(AntiStudKind())
