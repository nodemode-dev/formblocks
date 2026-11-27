from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np

from .codec import decode, encode


def _vectors(rows: int = 0) -> np.ndarray:
    return np.zeros((rows, 3), dtype=np.float32)


def _codes(rows: int = 0) -> np.ndarray:
    return np.zeros(rows, dtype=np.int32)


@dataclass(frozen=True, eq=False)
class Group:
    colour: int
    first: int
    count: int

    def as_dict(self) -> dict[str, int]:
        return {"colour": self.colour, "first": self.first, "count": self.count}


def runs(codes: np.ndarray) -> list[Group]:
    if not len(codes):
        return []
    starts = np.flatnonzero(np.diff(codes)) + 1
    firsts = np.concatenate(([0], starts))
    ends = np.concatenate((starts, [len(codes)]))
    return [Group(int(codes[a]), int(a), int(b - a)) for a, b in zip(firsts, ends)]


@dataclass(frozen=True, eq=False)
class PartMesh:
    name: str
    quality: str = "standard"
    positions: np.ndarray = field(default_factory=_vectors)
    normals: np.ndarray = field(default_factory=_vectors)
    colours: np.ndarray = field(default_factory=_codes)
    two_sided: np.ndarray = field(default_factory=lambda: np.zeros(0, dtype=np.uint8))
    edges: np.ndarray = field(default_factory=_vectors)
    edge_colours: np.ndarray = field(default_factory=_codes)
    optional_edges: np.ndarray = field(default_factory=_vectors)
    optional_controls: np.ndarray = field(default_factory=_vectors)
    optional_colours: np.ndarray = field(default_factory=_codes)
    bounds: np.ndarray = field(default_factory=lambda: np.zeros((2, 3), dtype=np.float32))
    warnings: tuple[str, ...] = ()

    @property
    def triangle_count(self) -> int:
        return int(len(self.colours))

    @property
    def edge_count(self) -> int:
        return int(len(self.edge_colours))

    @property
    def optional_count(self) -> int:
        return int(len(self.optional_colours))

    @property
    def groups(self) -> list[Group]:
        return runs(self.colours)

    @property
    def edge_groups(self) -> list[Group]:
        return runs(self.edge_colours)

    @property
    def optional_groups(self) -> list[Group]:
        return runs(self.optional_colours)

    def summary(self) -> dict[str, object]:
        return {
            "name": self.name,
            "quality": self.quality,
            "triangles": self.triangle_count,
            "edges": self.edge_count,
            "optional_edges": self.optional_count,
            "two_sided": int(self.two_sided.sum()),
            "bounds": {"min": self.bounds[0].tolist(), "max": self.bounds[1].tolist()},
            "groups": [group.as_dict() for group in self.groups],
            "edge_groups": [group.as_dict() for group in self.edge_groups],
            "optional_groups": [group.as_dict() for group in self.optional_groups],
            "warnings": list(self.warnings),
        }

    def to_bytes(self) -> bytes:
        groups = [(g.colour, g.first, g.count) for g in self.groups]
        return encode({**{name: getattr(self, name) for name in _ARRAYS}, "name": self.name, "quality": self.quality, "warnings": self.warnings, "groups": groups})

    @classmethod
    def from_bytes(cls, data: bytes | bytearray | memoryview) -> PartMesh:
        fields = decode(data)
        fields.pop("groups")
        return cls(**fields)


_ARRAYS = (
    "positions",
    "normals",
    "colours",
    "two_sided",
    "edges",
    "edge_colours",
    "optional_edges",
    "optional_controls",
    "optional_colours",
    "bounds",
)
