from __future__ import annotations

import numpy as np

from app.ldraw import EDGE_COLOUR, MAIN_COLOUR

from .mesh import PartMesh
from .piece import Piece
from .scene import to_scene

DEGENERATE = 1e-9


def _scene(points: np.ndarray, per: int) -> np.ndarray:
    return to_scene(points.reshape(-1, 3)).reshape(-1, per, 3)


def _rows(points: np.ndarray) -> np.ndarray:
    return np.ascontiguousarray(points.reshape(-1, 3), dtype=np.float32)


def slot_order(codes: np.ndarray) -> np.ndarray:
    slot = np.where(codes == MAIN_COLOUR, 0, np.where(codes == EDGE_COLOUR, 1, 2))
    return np.lexsort((codes, slot))


def _bounds(*clouds: np.ndarray) -> np.ndarray:
    points = [cloud.reshape(-1, 3) for cloud in clouds if cloud.size]
    if not points:
        return np.zeros((2, 3), dtype=np.float32)
    every = np.concatenate(points)
    return np.stack((every.min(axis=0), every.max(axis=0))).astype(np.float32)


def finish(piece: Piece, name: str, quality: str, warnings: list[str] | tuple[str, ...] = ()) -> PartMesh:
    triangles = _scene(piece.triangles, 3)
    raw = np.cross(triangles[:, 1] - triangles[:, 0], triangles[:, 2] - triangles[:, 0])
    length = np.linalg.norm(raw, axis=1)
    keep = np.flatnonzero(length > DEGENERATE)
    keep = keep[slot_order(piece.colours[keep])]
    triangles = triangles[keep]
    normals = raw[keep] / length[keep, None]
    colours = piece.colours[keep]
    two_sided = piece.two_sided[keep]
    by_edge = slot_order(piece.edge_colours)
    edges = _scene(piece.edges, 2)[by_edge]
    by_optional = slot_order(piece.optional_colours)
    optional = _scene(piece.optional, 4)[by_optional]
    return PartMesh(
        name=name,
        quality=quality,
        positions=_rows(triangles),
        normals=_rows(np.repeat(normals[:, None, :], 3, axis=1)),
        colours=colours.astype(np.int32),
        two_sided=two_sided.astype(np.uint8),
        edges=_rows(edges),
        edge_colours=piece.edge_colours[by_edge].astype(np.int32),
        optional_edges=_rows(optional[:, :2]),
        optional_controls=_rows(optional[:, 2:]),
        optional_colours=piece.optional_colours[by_optional].astype(np.int32),
        bounds=_bounds(triangles, edges),
        warnings=tuple(warnings),
    )
