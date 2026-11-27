from __future__ import annotations

import numpy as np

TO_SCENE = np.array(((1.0, 0.0, 0.0), (0.0, -1.0, 0.0), (0.0, 0.0, -1.0)), dtype=np.float64)


def to_scene(points: np.ndarray) -> np.ndarray:
    if points.size == 0:
        return points.astype(np.float64, copy=True)
    return points @ TO_SCENE.T


def from_scene(points: np.ndarray) -> np.ndarray:
    return to_scene(points)


def placement_to_scene(position: tuple[float, float, float], matrix: tuple[float, ...]) -> np.ndarray:
    rotation = np.array(matrix, dtype=np.float64).reshape(3, 3)
    out = np.eye(4, dtype=np.float64)
    out[:3, :3] = TO_SCENE @ rotation @ TO_SCENE
    out[:3, 3] = TO_SCENE @ np.array(position, dtype=np.float64)
    return out


def scene_matrix(position, matrix) -> list[float]:
    return [round(float(v), 9) + 0.0 for v in placement_to_scene(tuple(position), tuple(matrix)).reshape(16)]


def placement_from_scene(transform: np.ndarray) -> tuple[tuple[float, float, float], tuple[float, ...]]:
    transform = np.asarray(transform, dtype=np.float64).reshape(4, 4)
    rotation = TO_SCENE @ transform[:3, :3] @ TO_SCENE
    position = TO_SCENE @ transform[:3, 3]
    return tuple(position.tolist()), tuple(rotation.reshape(9).tolist())
