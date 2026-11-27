from __future__ import annotations

from dataclasses import dataclass

import numpy as np

SINGULAR = 1e-9


@dataclass(frozen=True, slots=True)
class Placement:
    rotation: np.ndarray
    offset: np.ndarray

    @classmethod
    def of(cls, position: tuple[float, float, float], matrix: tuple[float, ...]) -> Placement:
        rotation = np.array(matrix, dtype=np.float64).reshape(3, 3)
        return cls(rotation, np.array(position, dtype=np.float64))

    @property
    def determinant(self) -> float:
        return float(np.linalg.det(self.rotation))

    @property
    def singular(self) -> bool:
        return abs(self.determinant) <= SINGULAR

    @property
    def mirrors(self) -> bool:
        return self.determinant < 0.0

    def apply(self, points: np.ndarray) -> np.ndarray:
        if points.size == 0:
            return points
        return points @ self.rotation.T + self.offset
