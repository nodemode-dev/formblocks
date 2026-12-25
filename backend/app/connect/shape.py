from __future__ import annotations

from dataclasses import dataclass, field

from .connector import Connector
from .geometry import Box, Footprint, Mesh
from .vec import Pose, Vec3, determinant


@dataclass(frozen=True, slots=True)
class PartShape:
    bounds: Box | None
    body: Box | None
    footprint: Footprint | None
    cells: tuple[int, int] | None
    slabs: tuple[Box, ...] = ()

    @classmethod
    def of(cls, mesh: Mesh) -> PartShape:
        footprint = mesh.footprint()
        return cls(
            bounds=mesh.bounds(),
            body=mesh.body_bounds(),
            footprint=footprint,
            cells=footprint.whole_cells() if footprint is not None else None,
            slabs=mesh.body_slabs(),
        )

    @property
    def bottom(self) -> float | None:
        return None if self.footprint is None else self.footprint.bottom

    def grip(self) -> Vec3 | None:
        return None if self.footprint is None else self.footprint.centre

    def as_dict(self) -> dict[str, object]:
        def box(value: Box | None) -> list[list[float]] | None:
            return None if value is None else [list(value[0]), list(value[1])]

        return {
            "bounds": box(self.bounds),
            "body": box(self.body),
            "footprint": None if self.footprint is None else self.footprint.as_dict(),
            "cells": None if self.cells is None else list(self.cells),
            "slabs": [box(slab) for slab in self.slabs],
        }

    @classmethod
    def from_dict(cls, record: dict[str, object]) -> PartShape:
        def box(value: object) -> Box | None:
            if not isinstance(value, list) or len(value) != 2:
                return None
            lo, hi = value
            return ((float(lo[0]), float(lo[1]), float(lo[2])), (float(hi[0]), float(hi[1]), float(hi[2])))

        foot = record.get("footprint")
        footprint = None
        if isinstance(foot, dict):
            footprint = Footprint(
                float(foot["x0"]), float(foot["x1"]), float(foot["z0"]), float(foot["z1"]), float(foot["bottom"])
            )
        cells = record.get("cells")
        slabs = record.get("slabs")
        return cls(
            bounds=box(record.get("bounds")),
            body=box(record.get("body")),
            footprint=footprint,
            cells=(int(cells[0]), int(cells[1])) if isinstance(cells, list) and len(cells) == 2 else None,
            slabs=tuple(found for slab in slabs if (found := box(slab)) is not None) if isinstance(slabs, list) else (),
        )


@dataclass(frozen=True, slots=True)
class PartInfo:
    name: str
    connectors: tuple[Connector, ...]
    shape: PartShape
    description: str = ""
    release: str | None = None
    missing: tuple[str, ...] = ()
    found: bool = True


def flat(pose: Pose) -> bool:
    return abs(determinant(pose.rotation)) <= 1e-9


@dataclass(frozen=True, slots=True)
class Placed:
    key: str
    order: int
    pose: Pose
    info: PartInfo
    model_connectors: tuple[Connector, ...] = field(default=())

    @classmethod
    def of(cls, key: str, order: int, pose: Pose, info: PartInfo) -> Placed:
        if flat(pose):
            info = PartInfo(name=info.name, connectors=(), shape=PartShape(None, None, None, None), description=info.description, found=False)
        return cls(key, order, pose, info, tuple(c.placed(pose) for c in info.connectors))

    @property
    def shape(self) -> PartShape:
        return self.info.shape
