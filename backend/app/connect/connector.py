from __future__ import annotations

import math
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, replace

from .vec import Pose, Vec3, distance, dot, normalise

POSITION_STEP = 0.001
MATE_DISTANCE = 0.5
MATE_ANGLE_DEGREES = 5.0
MATE_COS = math.cos(math.radians(MATE_ANGLE_DEGREES))


class ConnectorError(ValueError):
    pass


def _clean(value: float, places: int) -> float:
    rounded = round(value, places)
    return 0.0 if rounded == 0 else rounded


def _position(value: Iterable[float]) -> Vec3:
    x, y, z = (float(v) for v in value)
    return (_clean(x, 3), _clean(y, 3), _clean(z, 3))


def _unit(value: Iterable[float]) -> Vec3:
    x, y, z = normalise(tuple(float(v) for v in value))  # type: ignore[arg-type]
    return (_clean(x, 9), _clean(y, 9), _clean(z, 9))


@dataclass(frozen=True, slots=True)
class Connector:
    kind: str
    position: Vec3
    axis: Vec3
    ref: Vec3 | None = None
    length: float = 0.0
    source: str = ""

    def sort_key(self) -> tuple[str, float, float, float]:
        return (self.kind, self.position[1], self.position[2], self.position[0])

    def placed(self, pose: Pose) -> Connector:
        return make(
            self.kind,
            pose.point(self.position),
            pose.direction(self.axis),
            ref=None if self.ref is None else pose.direction(self.ref),
            length=self.length,
            source=self.source,
        )

    def moved(self, d: Vec3) -> Connector:
        x, y, z = self.position
        return replace(self, position=(x + d[0], y + d[1], z + d[2]))

    def as_dict(self) -> dict[str, object]:
        return {
            "kind": self.kind,
            "position": list(self.position),
            "axis": list(self.axis),
            "ref": None if self.ref is None else list(self.ref),
            "length": self.length,
            "source": self.source,
        }


def make(
    kind: str,
    position: Iterable[float],
    axis: Iterable[float],
    *,
    ref: Iterable[float] | None = None,
    length: float = 0.0,
    source: str = "",
) -> Connector:
    return Connector(
        kind=kind,
        position=_position(position),
        axis=_unit(axis),
        ref=None if ref is None else _unit(ref),
        length=float(length),
        source=source,
    )


def _vector(record: Mapping[str, object], key: str, where: str) -> Vec3:
    value = record.get(key)
    if not isinstance(value, (list, tuple)) or len(value) != 3:
        raise ConnectorError(f"{where}: '{key}' must be a list of three numbers")
    if not all(isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) for v in value):
        raise ConnectorError(f"{where}: '{key}' must be a list of three numbers")
    return (float(value[0]), float(value[1]), float(value[2]))


def from_dict(record: Mapping[str, object], where: str = "connector", source: str | None = None) -> Connector:
    kind = record.get("kind")
    if not isinstance(kind, str) or not kind:
        raise ConnectorError(f"{where}: 'kind' must be a name")
    position = _vector(record, "position", where)
    axis = _vector(record, "axis", where)
    if math.sqrt(dot(axis, axis)) < 1e-9:
        raise ConnectorError(f"{where}: 'axis' must not be zero")
    ref = None
    if record.get("ref") is not None:
        ref = _vector(record, "ref", where)
        if math.sqrt(dot(ref, ref)) < 1e-9:
            raise ConnectorError(f"{where}: 'ref' must not be zero")
    raw_length = record.get("length", 0)
    if not isinstance(raw_length, (int, float)) or isinstance(raw_length, bool) or raw_length < 0:
        raise ConnectorError(f"{where}: 'length' must be a number of at least 0")
    text = source if source is not None else record.get("source", "")
    return make(kind, position, axis, ref=ref, length=float(raw_length), source=str(text or ""))


def sort(connectors: Iterable[Connector]) -> list[Connector]:
    return sorted(connectors, key=Connector.sort_key)


def same_place(a: Connector, b: Connector, tolerance: float = MATE_DISTANCE) -> bool:
    if distance(a.position, b.position) >= tolerance:
        return False
    if a.length == 0 and b.length == 0:
        return True
    return abs(a.length - b.length) < tolerance and abs(dot(a.axis, b.axis)) >= MATE_COS


def merge(connectors: Iterable[Connector], tolerance: float = MATE_DISTANCE) -> list[Connector]:
    kept: list[Connector] = []
    cells: dict[tuple[str, int, int, int], list[Connector]] = {}
    for item in connectors:
        cx, cy, cz = (math.floor(v / tolerance) for v in item.position)
        near = (
            other
            for dx in (-1, 0, 1)
            for dy in (-1, 0, 1)
            for dz in (-1, 0, 1)
            for other in cells.get((item.kind, cx + dx, cy + dy, cz + dz), ())
        )
        if any(same_place(other, item, tolerance) for other in near):
            continue
        kept.append(item)
        cells.setdefault((item.kind, cx, cy, cz), []).append(item)
    return kept


def opposed(a: Vec3, b: Vec3, cos_limit: float = MATE_COS) -> bool:
    return dot(a, b) <= -cos_limit


def aligned(a: Vec3, b: Vec3, cos_limit: float = MATE_COS) -> bool:
    return dot(a, b) >= cos_limit
