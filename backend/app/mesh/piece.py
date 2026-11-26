from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np

from .colours import EdgeTable
from .transforms import Placement


def _points(count: int, per: int) -> np.ndarray:
    return np.zeros((count, per, 3), dtype=np.float64)


def _codes(count: int = 0) -> np.ndarray:
    return np.zeros(count, dtype=np.int64)


@dataclass(frozen=True, slots=True)
class Piece:
    triangles: np.ndarray = field(default_factory=lambda: _points(0, 3))
    colours: np.ndarray = field(default_factory=_codes)
    two_sided: np.ndarray = field(default_factory=lambda: np.zeros(0, dtype=bool))
    edges: np.ndarray = field(default_factory=lambda: _points(0, 2))
    edge_colours: np.ndarray = field(default_factory=_codes)
    optional: np.ndarray = field(default_factory=lambda: _points(0, 4))
    optional_colours: np.ndarray = field(default_factory=_codes)

    @property
    def empty(self) -> bool:
        return not (len(self.triangles) or len(self.edges) or len(self.optional))

    @property
    def nbytes(self) -> int:
        arrays = (self.triangles, self.colours, self.two_sided, self.edges, self.edge_colours, self.optional, self.optional_colours)
        return sum(array.nbytes for array in arrays)

    def placed(self, placement: Placement, colour: int, reverse: bool, culled: bool, edges: EdgeTable) -> Piece:
        triangles = placement.apply(self.triangles)
        if reverse and len(triangles):
            triangles = triangles[:, (0, 2, 1), :]
        two_sided = self.two_sided if culled else np.ones(len(self.two_sided), dtype=bool)
        return Piece(
            triangles=triangles,
            colours=edges.recolour(self.colours, colour),
            two_sided=two_sided,
            edges=placement.apply(self.edges),
            edge_colours=edges.recolour(self.edge_colours, colour),
            optional=placement.apply(self.optional),
            optional_colours=edges.recolour(self.optional_colours, colour),
        )


class PieceBuilder:
    def __init__(self) -> None:
        self._triangles: list[tuple] = []
        self._colours: list[int] = []
        self._two_sided: list[bool] = []
        self._edges: list[tuple] = []
        self._edge_colours: list[int] = []
        self._optional: list[tuple] = []
        self._optional_colours: list[int] = []
        self._pieces: list[Piece] = []

    def triangle(self, points: tuple, colour: int, reverse: bool, culled: bool) -> None:
        self._triangles.append((points[0], points[2], points[1]) if reverse else points)
        self._colours.append(colour)
        self._two_sided.append(not culled)

    def quad(self, points: tuple, colour: int, reverse: bool, culled: bool) -> None:
        p1, p2, p3, p4 = points
        self.triangle((p1, p2, p3), colour, reverse, culled)
        self.triangle((p1, p3, p4), colour, reverse, culled)

    def edge(self, points: tuple, colour: int) -> None:
        self._edges.append(points)
        self._edge_colours.append(colour)

    def optional(self, points: tuple, colour: int) -> None:
        self._optional.append(points)
        self._optional_colours.append(colour)

    def add(self, piece: Piece) -> None:
        if not piece.empty:
            self._pieces.append(piece)

    def build(self) -> Piece:
        own = Piece(
            triangles=np.array(self._triangles, dtype=np.float64).reshape(-1, 3, 3),
            colours=np.array(self._colours, dtype=np.int64),
            two_sided=np.array(self._two_sided, dtype=bool),
            edges=np.array(self._edges, dtype=np.float64).reshape(-1, 2, 3),
            edge_colours=np.array(self._edge_colours, dtype=np.int64),
            optional=np.array(self._optional, dtype=np.float64).reshape(-1, 4, 3),
            optional_colours=np.array(self._optional_colours, dtype=np.int64),
        )
        parts = [own, *self._pieces]
        if len(parts) == 1:
            return own
        return Piece(
            triangles=np.concatenate([p.triangles for p in parts]),
            colours=np.concatenate([p.colours for p in parts]),
            two_sided=np.concatenate([p.two_sided for p in parts]),
            edges=np.concatenate([p.edges for p in parts]),
            edge_colours=np.concatenate([p.edge_colours for p in parts]),
            optional=np.concatenate([p.optional for p in parts]),
            optional_colours=np.concatenate([p.optional_colours for p in parts]),
        )
