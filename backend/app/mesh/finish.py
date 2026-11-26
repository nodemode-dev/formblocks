from __future__ import annotations

import numpy as np

from .mesh import PartMesh
from .piece import Piece
from .scene import to_scene

DEGENERATE = 1e-9


def _scene(points: np.ndarray, per: int) -> np.ndarray:
    return to_scene(points.reshape(-1, 3)).reshape(-1, per, 3)


def _rows(points: np.ndarray) -> np.ndarray:
    return np.ascontiguousarray(points.reshape(-1, 3), dtype=np.float32)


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
    keep = length > DEGENERATE
    triangles = triangles[keep]
    normals = raw[keep] / length[keep, None]
    colours = piece.colours[keep]
    two_sided = piece.two_sided[keep]
    edges = _scene(piece.edges, 2)
    optional = _scene(piece.optional, 4)
    return PartMesh(
        name=name,
        quality=quality,
        positions=_rows(triangles),
        normals=_rows(np.repeat(normals[:, None, :], 3, axis=1)),
        colours=colours.astype(np.int32),
        two_sided=two_sided.astype(np.uint8),
        edges=_rows(edges),
        edge_colours=piece.edge_colours.astype(np.int32),
        optional_edges=_rows(optional[:, :2]),
        optional_controls=_rows(optional[:, 2:]),
        optional_colours=piece.optional_colours.astype(np.int32),
        bounds=_bounds(triangles, edges),
        warnings=tuple(warnings),
    )
