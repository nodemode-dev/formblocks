from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass

import numpy as np

GROUPS_MOST = 32
WELD = 0.01
CREASE = 0.5
FLAT = 0.99995
SQUARE_ENOUGH = 0.35
NORMAL_STEP = 1e-3


@dataclass
class Facets:
    """One part's faces with shared corners, smooth normals, smoothing groups and, when asked, quads."""

    points: np.ndarray
    normals: np.ndarray
    faces: list[tuple[tuple[int, ...], tuple[int, ...]]]
    colours: list[int]
    groups: list[int]
    corner_normals: np.ndarray


def _shared(rows: np.ndarray, step: float) -> tuple[np.ndarray, np.ndarray]:
    keys = np.round(rows / step).astype(np.int64)
    _, first, inverse = np.unique(keys, axis=0, return_index=True, return_inverse=True)
    order = np.argsort(first)
    rank = np.empty(len(order), dtype=np.int64)
    rank[order] = np.arange(len(order))
    return rows[first[order]], rank[inverse.reshape(-1)]


def _root(parent: list[int], at: int) -> int:
    while parent[at] != at:
        parent[at] = parent[parent[at]]
        at = parent[at]
    return at


def _join(parent: list[int], a: int, b: int) -> None:
    parent[_root(parent, a)] = _root(parent, b)


def _squareness(corners: np.ndarray) -> float:
    """0 for a corner that is flat or folds back, 1 for a rectangle."""
    sides = np.roll(corners, -1, axis=0) - corners
    length = np.linalg.norm(sides, axis=1)
    if (length < WELD).any():
        return 0.0
    sides = sides / length[:, None]
    turns = np.cross(sides, np.roll(sides, -1, axis=0))
    middle = turns.sum(axis=0)
    size = float(np.linalg.norm(middle))
    return 0.0 if size < 1e-9 else float(max(0.0, (turns @ (middle / size)).min()))


def _numbered(owner: list[int], corner: np.ndarray) -> list[int]:
    """A number from 1 to 32 for each smooth surface; two that touch never share one while there is one left."""
    at_point: dict[int, set[int]] = defaultdict(set)
    for tri, surface in enumerate(owner):
        for point in corner[tri]:
            at_point[int(point)].add(surface)
    touching: dict[int, set[int]] = defaultdict(set)
    for surfaces in at_point.values():
        for one in surfaces:
            touching[one] |= surfaces - {one}
    number: dict[int, int] = {}
    for surface in dict.fromkeys(owner):
        taken = {number[o] for o in touching[surface] if o in number}
        number[surface] = next((n for n in range(1, GROUPS_MOST + 1) if n not in taken), 1 + surface % GROUPS_MOST)
    return [number[surface] for surface in owner]


def facets(positions: np.ndarray, flat: np.ndarray, codes: np.ndarray, edges: np.ndarray, quads: bool = True) -> Facets:
    """positions and flat hold three corners a triangle, edges two ends a line. The view's own rule for smooth shading
    (frontend/src/view/smooth-normals.ts): faces that share an edge are one surface unless an edge line runs along it or
    they bend by 60 degrees or more."""
    count = len(positions) // 3
    points, corner = _shared(np.concatenate([positions, edges]).astype(np.float64), WELD)
    ends = corner[count * 3:].reshape(-1, 2)
    corner = corner[: count * 3].reshape(-1, 3)
    hard = {(int(min(a, b)), int(max(a, b))) for a, b in ends}
    face = flat.astype(np.float64).reshape(-1, 3, 3)[:, 0]
    size = np.linalg.norm(np.cross(points[corner[:, 1]] - points[corner[:, 0]], points[corner[:, 2]] - points[corner[:, 0]]), axis=1)
    rows = corner.tolist()
    sides: dict[tuple[int, int], list[tuple[int, int]]] = defaultdict(list)
    for tri, row in enumerate(rows):
        for side in range(3):
            a, b = row[side], row[(side + 1) % 3]
            if a != b:
                sides[(a, b) if a < b else (b, a)].append((tri, side))
    surface = list(range(count))
    fan = list(range(count * 3))
    pairs: list[tuple[float, int, int, int, int]] = []
    for key, uses in sides.items():
        if len(uses) < 2 or key in hard:
            continue
        for at, (one, side) in enumerate(uses):
            for two, other in uses[at + 1:]:
                bend = float(face[one] @ face[two])
                if one == two or bend < CREASE:
                    continue
                _join(surface, one, two)
                same = rows[one][side] == rows[two][other]
                _join(fan, one * 3 + side, two * 3 + (other if same else (other + 1) % 3))
                _join(fan, one * 3 + (side + 1) % 3, two * 3 + ((other + 1) % 3 if same else other))
                if quads and not same and len(uses) == 2 and bend > FLAT and codes[one] == codes[two]:
                    loop = [rows[one][side], rows[two][(other + 2) % 3], rows[one][(side + 1) % 3], rows[one][(side + 2) % 3]]
                    square = _squareness(points[np.array(loop)])
                    if square > SQUARE_ENOUGH:
                        pairs.append((-square, one, side, two, other))
    roots = np.array([_root(fan, c) for c in range(count * 3)], dtype=np.int64)
    total = np.zeros((count * 3, 3))
    np.add.at(total, roots, np.repeat(face * size[:, None], 3, axis=0))
    smooth = total[roots]
    length = np.linalg.norm(smooth, axis=1, keepdims=True)
    smooth = np.where(length > 1e-9, smooth / np.where(length > 1e-9, length, 1), np.repeat(face, 3, axis=0))
    shades, shade = _shared(smooth, NORMAL_STEP)
    shown = shade.reshape(-1, 3).tolist()
    number = _numbered([_root(surface, tri) for tri in range(count)], corner)
    joined: dict[int, tuple] = {}
    gone: set[int] = set()
    for _square, one, side, two, other in sorted(pairs):
        if one in joined or two in joined or one in gone or two in gone:
            continue
        far, after, last = (other + 2) % 3, (side + 1) % 3, (side + 2) % 3
        joined[min(one, two)] = tuple((r[one][side], r[two][far], r[one][after], r[one][last]) for r in (rows, shown))
        gone.add(max(one, two))
    kept = [tri for tri in range(count) if tri not in gone]
    return Facets(
        points,
        shades,
        [joined.get(tri) or (tuple(rows[tri]), tuple(shown[tri])) for tri in kept],
        [int(codes[tri]) for tri in kept],
        [number[tri] for tri in kept],
        smooth.astype(np.float32),
    )
