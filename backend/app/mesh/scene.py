from __future__ import annotations

import numpy as np

TO_SCENE = np.array(((1.0, 0.0, 0.0), (0.0, -1.0, 0.0), (0.0, 0.0, -1.0)), dtype=np.float64)


def to_scene(points: np.ndarray) -> np.ndarray:
    if points.size == 0:
        return points.astype(np.float64, copy=True)
    return points @ TO_SCENE.T


def from_scene(points: np.ndarray) -> np.ndarray:
    return to_scene(points)
