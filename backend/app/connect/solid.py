from __future__ import annotations

import hashlib
import io
import os
import re
import threading
from collections import OrderedDict
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from .vec import Pose

VERSION = 1
STEP = 1.0
MOST_CELLS = 24_000_000
JITTER = (0.0137, 0.0071, 0.0193)
FOLDER = ("cache", "solids")
CHUNK = 2_000_000
_UNSAFE = re.compile(r"[^a-z0-9_.-]+")

Triangles = Callable[[str], tuple[np.ndarray, np.ndarray] | None]


@dataclass(frozen=True, eq=False)
class Solid:
    origin: np.ndarray
    step: float
    grid: np.ndarray

    @property
    def cells(self) -> int:
        return int(self.grid.sum())

    @property
    def volume(self) -> float:
        return self.cells * self.step**3

    def centre(self, index: np.ndarray) -> np.ndarray:
        return self.origin + (index + 0.5) * self.step + np.asarray(JITTER)

    def index(self, points: np.ndarray) -> np.ndarray:
        return np.floor((points - self.origin - np.asarray(JITTER)) / self.step).astype(np.int64)

    def inside(self, points: np.ndarray) -> np.ndarray:
        found = np.zeros(len(points), dtype=bool)
        if not len(points):
            return found
        index = self.index(points)
        shape = np.asarray(self.grid.shape)
        ok = np.all((index >= 0) & (index < shape), axis=1)
        good = index[ok]
        found[ok] = self.grid[good[:, 0], good[:, 1], good[:, 2]]
        return found

    def window(self, lo: np.ndarray, hi: np.ndarray) -> tuple[np.ndarray, np.ndarray] | None:
        a = np.maximum(self.index(lo[None])[0], 0)
        b = np.minimum(self.index(hi[None])[0] + 1, np.asarray(self.grid.shape))
        if np.any(b <= a):
            return None
        return a, b


def _signed_axis(corners: np.ndarray, sided: np.ndarray, origin: np.ndarray, step: float, shape: tuple[int, int, int], axis: int) -> np.ndarray:
    b, c = (axis + 1) % 3, (axis + 2) % 3
    na, nb, nc = shape[axis], shape[b], shape[c]
    ob, oc, oa = origin[b] + JITTER[b], origin[c] + JITTER[c], origin[axis] + JITTER[axis]
    pb, pc, pa = corners[:, :, b], corners[:, :, c], corners[:, :, axis]
    e1b, e1c = pb[:, 1] - pb[:, 0], pc[:, 1] - pc[:, 0]
    e2b, e2c = pb[:, 2] - pb[:, 0], pc[:, 2] - pc[:, 0]
    area = e1b * e2c - e1c * e2b
    use = np.abs(area) > 1e-12
    j0 = np.ceil((pb.min(axis=1) - ob) / step - 0.5).astype(np.int64)
    j1 = np.floor((pb.max(axis=1) - ob) / step - 0.5).astype(np.int64)
    k0 = np.ceil((pc.min(axis=1) - oc) / step - 0.5).astype(np.int64)
    k1 = np.floor((pc.max(axis=1) - oc) / step - 0.5).astype(np.int64)
    j0, k0 = np.maximum(j0, 0), np.maximum(k0, 0)
    j1, k1 = np.minimum(j1, nb - 1), np.minimum(k1, nc - 1)
    wide = np.maximum(j1 - j0 + 1, 0)
    deep = np.maximum(k1 - k0 + 1, 0)
    count = np.where(use, wide * deep, 0)
    winding = np.zeros((na + 1) * nb * nc, dtype=np.int32)
    parity = np.zeros((na + 1) * nb * nc, dtype=np.int32)
    tris = np.flatnonzero(count)
    if not len(tris):
        return np.zeros(shape, dtype=bool)
    total = np.cumsum(count[tris])
    start = 0
    while start < len(tris):
        stop = int(np.searchsorted(total, (total[start - 1] if start else 0) + CHUNK, side="right"))
        stop = max(stop, start + 1)
        chunk = tris[start:stop]
        n = count[chunk]
        which = np.repeat(chunk, n)
        offset = np.arange(int(n.sum())) - np.repeat(np.cumsum(n) - n, n)
        j = j0[which] + offset // deep[which]
        k = k0[which] + offset % deep[which]
        qb = ob + (j + 0.5) * step
        qc = oc + (k + 0.5) * step
        tb, tc = pb[which], pc[which]
        d0 = (tb[:, 1] - tb[:, 0]) * (qc - tc[:, 0]) - (tc[:, 1] - tc[:, 0]) * (qb - tb[:, 0])
        d1 = (tb[:, 2] - tb[:, 1]) * (qc - tc[:, 1]) - (tc[:, 2] - tc[:, 1]) * (qb - tb[:, 1])
        d2 = (tb[:, 0] - tb[:, 2]) * (qc - tc[:, 2]) - (tc[:, 0] - tc[:, 2]) * (qb - tb[:, 2])
        hit = ((d0 >= 0) & (d1 >= 0) & (d2 >= 0)) | ((d0 <= 0) & (d1 <= 0) & (d2 <= 0))
        which, j, k, qb, qc = which[hit], j[hit], k[hit], qb[hit], qc[hit]
        u = ((qb - pb[which, 0]) * e2c[which] - (qc - pc[which, 0]) * e2b[which]) / area[which]
        v = (e1b[which] * (qc - pc[which, 0]) - e1c[which] * (qb - pb[which, 0])) / area[which]
        at = pa[which, 0] + u * (pa[which, 1] - pa[which, 0]) + v * (pa[which, 2] - pa[which, 0])
        i = np.clip(np.ceil((at - oa) / step - 0.5).astype(np.int64), 0, na)
        flat = (i * nb + j) * nc + k
        two = sided[which]
        sign = np.where(area[which] > 0, -1, 1)
        winding += np.bincount(flat[~two], weights=sign[~two], minlength=len(winding)).astype(np.int32)
        parity += np.bincount(flat[two], minlength=len(parity)).astype(np.int32)
        start = stop
    w = np.cumsum(winding.reshape(na + 1, nb, nc), axis=0)[:na]
    p = np.cumsum(parity.reshape(na + 1, nb, nc), axis=0)[:na] % 2 == 1
    inside = (w > 0) ^ p
    return np.moveaxis(inside, (0, 1, 2), (axis, b, c))


def voxelise(corners: np.ndarray, two_sided: np.ndarray | None = None, step: float = STEP) -> Solid:
    corners = np.asarray(corners, dtype=np.float64).reshape(-1, 3, 3)
    sided = np.zeros(len(corners), dtype=bool) if two_sided is None else np.asarray(two_sided, dtype=bool)
    if not len(corners):
        return Solid(np.zeros(3), step, np.zeros((0, 0, 0), dtype=bool))
    lo = corners.min(axis=(0, 1))
    hi = corners.max(axis=(0, 1))
    while True:
        origin = np.floor(lo / step) * step - step
        shape = tuple(int(v) for v in np.ceil((hi - origin) / step).astype(np.int64) + 2)
        if shape[0] * shape[1] * shape[2] <= MOST_CELLS:
            break
        step *= 2
    votes = np.zeros(shape, dtype=np.int8)
    for axis in range(3):
        votes += _signed_axis(corners, sided, origin, step, shape, axis)
    return Solid(origin, step, votes >= 2)


def _entry(name: str) -> str:
    normal = re.sub(r"[\\/]+", "/", name.strip()).lower()
    safe = _UNSAFE.sub("_", normal)[:64].strip("._") or "part"
    return f"{safe}-{hashlib.sha256(normal.encode('utf-8')).hexdigest()[:12]}.npz"


class SolidStore:
    def __init__(self, triangles: Triangles, folder: Path | None = None, key: Callable[[], str] = lambda: "", limit: int = 512, fresh: Callable[[], object] = lambda: None) -> None:
        self.triangles = triangles
        self.folder = folder
        self.key = key
        self.limit = limit
        self.fresh = fresh
        self._memory: OrderedDict[tuple[str, object, str], Solid | None] = OrderedDict()
        self._lock = threading.Lock()

    def _path(self, key: str, name: str) -> Path | None:
        if self.folder is None or not key:
            return None
        return self.folder / key[:24] / f"v{VERSION}" / _entry(name)

    def _read(self, path: Path | None) -> Solid | None:
        if path is None:
            return None
        try:
            with np.load(path) as data:
                shape = tuple(int(v) for v in data["shape"])
                grid = np.unpackbits(data["bits"], count=shape[0] * shape[1] * shape[2]).astype(bool).reshape(shape)
                return Solid(data["origin"].astype(np.float64), float(data["step"]), grid)
        except (OSError, ValueError, KeyError):
            return None

    def _write(self, path: Path | None, solid: Solid) -> None:
        if path is None:
            return
        buffer = io.BytesIO()
        np.savez_compressed(buffer, origin=solid.origin, step=np.float64(solid.step), shape=np.asarray(solid.grid.shape), bits=np.packbits(solid.grid.reshape(-1)))
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            temporary = path.with_name(f"{path.name}.{os.getpid()}.{threading.get_ident()}.tmp")
            temporary.write_bytes(buffer.getvalue())
            os.replace(temporary, path)
        except OSError:
            return

    def get(self, name: str) -> Solid | None:
        try:
            key = self.key()
            memo = (key, self.fresh(), name.lower())
        except Exception:
            return None
        with self._lock:
            if memo in self._memory:
                self._memory.move_to_end(memo)
                return self._memory[memo]
        try:
            made = self.triangles(name)
        except Exception:
            made = None
        found = None
        if made is not None:
            path = self._path(key, name)
            if path is not None:
                digest = hashlib.sha256(made[0].tobytes() + made[1].tobytes()).hexdigest()[:12]
                path = path.with_name(f"{path.stem}-{digest}.npz")
            found = self._read(path)
            if found is None:
                found = voxelise(*made)
                self._write(path, found)
        with self._lock:
            self._memory[memo] = found
            while len(self._memory) > self.limit:
                self._memory.popitem(last=False)
        return found


_CURRENT: list[SolidStore | None] = [None]


def use(store: SolidStore | None) -> None:
    _CURRENT[0] = store


def current() -> SolidStore | None:
    return _CURRENT[0]


def for_library(library, data_dir: Path | None) -> SolidStore:
    from app.mesh import from_scene, part_mesh
    from app.mesh.cachekey import library_key

    def triangles(name: str) -> tuple[np.ndarray, np.ndarray] | None:
        mesh = part_mesh(library, name)
        if not mesh.triangle_count:
            return None
        corners = from_scene(np.asarray(mesh.positions, dtype=np.float64)).reshape(-1, 3, 3)
        return corners, np.asarray(mesh.two_sided, dtype=bool)

    def key() -> str:
        return library_key(library, library.require())

    folder = Path(data_dir).joinpath(*FOLDER) if data_dir is not None else None
    return SolidStore(triangles, folder, key, fresh=library.resolver)


def _matrix(pose: Pose) -> tuple[np.ndarray, np.ndarray]:
    return np.asarray(pose.rotation, dtype=np.float64).reshape(3, 3), np.asarray(pose.translation, dtype=np.float64)


def _runs(mask: np.ndarray, axis: int) -> np.ndarray:
    moved = np.moveaxis(mask, axis, -1)
    rows = moved.reshape(-1, moved.shape[-1]).astype(np.int8)
    padded = np.zeros((rows.shape[0], rows.shape[1] + 2), dtype=np.int8)
    padded[:, 1:-1] = rows
    step = np.diff(padded, axis=1)
    r0, s = np.nonzero(step == 1)
    _, e = np.nonzero(step == -1)
    size = e - s
    marks = np.zeros((rows.shape[0], rows.shape[1] + 1), dtype=np.int64)
    np.add.at(marks, (r0, s), size)
    np.add.at(marks, (r0, e), -size)
    filled = np.cumsum(marks, axis=1)[:, :-1] * rows
    return np.moveaxis(filled.reshape(moved.shape), -1, axis)


@dataclass(frozen=True, slots=True)
class Meeting:
    depth: float
    volume: float


def meet(a: Solid, a_pose: Pose, b: Solid, b_pose: Pose) -> Meeting:
    if not a.grid.size or not b.grid.size:
        return Meeting(0.0, 0.0)
    ra, ta = _matrix(a_pose)
    rb, tb = _matrix(b_pose)
    to_b = np.linalg.inv(rb) @ ra
    shift = np.linalg.inv(rb) @ (ta - tb)
    blo = b.origin
    bhi = b.origin + np.asarray(b.grid.shape) * b.step
    corners = np.array([[x, y, z] for x in (blo[0], bhi[0]) for y in (blo[1], bhi[1]) for z in (blo[2], bhi[2])])
    back = np.linalg.inv(to_b)
    in_a = (corners - shift) @ back.T
    found = a.window(in_a.min(axis=0), in_a.max(axis=0))
    if found is None:
        return Meeting(0.0, 0.0)
    lo, hi = found
    part = a.grid[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]]
    cells = np.argwhere(part)
    if not len(cells):
        return Meeting(0.0, 0.0)
    points = a.centre(cells + lo) @ to_b.T + shift
    hit = b.inside(points)
    count = int(hit.sum())
    if not count:
        return Meeting(0.0, 0.0)
    both = np.zeros(part.shape, dtype=bool)
    chosen = cells[hit]
    both[chosen[:, 0], chosen[:, 1], chosen[:, 2]] = True
    thin = np.minimum(np.minimum(_runs(both, 0), _runs(both, 1)), _runs(both, 2))
    scale = float(np.cbrt(abs(np.linalg.det(ra))))
    return Meeting(round(float(thin.max()) * a.step * scale, 6), round(count * (a.step * scale) ** 3, 6))
