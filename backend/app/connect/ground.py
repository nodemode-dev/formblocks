from __future__ import annotations

import math

from .connector import Connector, make
from .vec import UP, Vec3

KIND = "stud"
PITCH = 20.0
OFFSET = 10.0
HEIGHT = 0.0
SOURCE = "ground"
COVER_HEIGHT = 2.0


def lattice_point(i: int, k: int) -> Vec3:
    return (OFFSET + PITCH * i, HEIGHT, OFFSET + PITCH * k)


def above(lattice: tuple[int, int]) -> Vec3:
    x, y, z = lattice_point(*lattice)
    return (x, y - COVER_HEIGHT, z)


def studs_near(point: Vec3, reach: float) -> list[tuple[tuple[int, int], Connector]]:
    if abs(point[1] - HEIGHT) > reach:
        return []
    across = math.sqrt(max(reach * reach - (point[1] - HEIGHT) ** 2, 0.0))
    i0 = math.ceil((point[0] - across - OFFSET) / PITCH)
    i1 = math.floor((point[0] + across - OFFSET) / PITCH)
    k0 = math.ceil((point[2] - across - OFFSET) / PITCH)
    k1 = math.floor((point[2] + across - OFFSET) / PITCH)
    found = []
    for k in range(k0, k1 + 1):
        for i in range(i0, i1 + 1):
            x, y, z = lattice_point(i, k)
            if (x - point[0]) ** 2 + (y - point[1]) ** 2 + (z - point[2]) ** 2 <= reach * reach:
                found.append(((i, k), make(KIND, (x, y, z), UP, source=SOURCE)))
    return found


def nearest(point: Vec3) -> tuple[tuple[int, int], Connector]:
    i = round((point[0] - OFFSET) / PITCH)
    k = round((point[2] - OFFSET) / PITCH)
    return (i, k), make(KIND, lattice_point(i, k), UP, source=SOURCE)
