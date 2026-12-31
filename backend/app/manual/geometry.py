from __future__ import annotations

import math
from collections import OrderedDict

import numpy as np

from app.mesh import part_mesh, scene
from app.mesh.errors import MeshError

HULL_DIRECTIONS = 160
GRID = 112
FOV = 40.0
REACH = 1.12 / math.sin(math.radians(FOV / 2))
MISSING = np.array([(x, y, z) for x in (-10.0, 10.0) for y in (-10.0, 10.0) for z in (-10.0, 10.0)])
PARTS_KEPT = 4000
_PARTS: OrderedDict = OrderedDict()

PRESETS = {
    "corner": (-45.0, 31.0),
    "back-corner": (135.0, 31.0),
    "front": (-12.0, 12.0),
    "back": (168.0, 12.0),
    "left": (-78.0, 12.0),
    "right": (78.0, 12.0),
    "top": (0.0, 90.0),
}
FLAT = {"front": (0.0, 0.0), "back": (180.0, 0.0), "left": (-90.0, 0.0), "right": (90.0, 0.0), "top": (0.0, 90.0), "corner": (-45.0, 0.0), "back-corner": (135.0, 0.0)}


def _spread(count: int) -> np.ndarray:
    n = np.arange(count) + 0.5
    polar = np.arccos(1 - 2 * n / count)
    around = math.pi * (1 + math.sqrt(5)) * n
    out = np.stack((np.sin(polar) * np.cos(around), np.cos(polar), np.sin(polar) * np.sin(around)), axis=1)
    axes = np.concatenate((np.eye(3), -np.eye(3)))
    corners = np.array([(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]) / math.sqrt(3)
    return np.concatenate((out, axes, corners))


DIRECTIONS = _spread(HULL_DIRECTIONS)


def part_points(library, key: str, name: str) -> np.ndarray:
    at = (key, name.lower())
    found = _PARTS.get(at)
    if found is not None:
        _PARTS.move_to_end(at)
        return found
    try:
        cloud = np.asarray(part_mesh(library, name).positions, dtype=np.float64).reshape(-1, 3)
    except (MeshError, ValueError, OSError, RuntimeError, LookupError):
        cloud = np.zeros((0, 3))
    if len(cloud):
        cloud = np.unique(np.round(cloud, 3), axis=0)
        cloud = cloud[np.unique(np.argmax(cloud @ DIRECTIONS.T, axis=0))]
    else:
        cloud = MISSING
    points = scene.from_scene(cloud)
    _PARTS[at] = points
    while len(_PARTS) > PARTS_KEPT:
        _PARTS.popitem(last=False)
    return points


def hull(points: np.ndarray) -> np.ndarray:
    ordered = sorted(set(map(tuple, np.round(points, 4).tolist())))
    if len(ordered) < 3:
        return np.array(ordered)

    def half(row) -> list:
        out: list = []
        for p in row:
            while len(out) > 1 and (out[-1][0] - out[-2][0]) * (p[1] - out[-2][1]) - (out[-1][1] - out[-2][1]) * (p[0] - out[-2][0]) <= 0:
                out.pop()
            out.append(p)
        return out[:-1]

    return np.array(half(ordered) + half(reversed(ordered)))


def aim(turn: float, tilt: float) -> tuple[np.ndarray, np.ndarray]:
    t, p = math.radians(turn), math.radians(tilt)
    back = np.array((math.sin(t) * math.cos(p), math.sin(p), math.cos(t) * math.cos(p)))
    up = np.array((-math.sin(t) * math.sin(p), math.cos(p), -math.cos(t) * math.sin(p)))
    return back, up


class View:
    def __init__(self, back, up, target, reach: float, orthographic: bool, name: str = "corner", turn: float | None = None, tilt: float | None = None) -> None:
        z = np.asarray(back, dtype=np.float64)
        self.back = z / np.linalg.norm(z)
        x = np.cross(np.asarray(up, dtype=np.float64), self.back)
        if float(np.linalg.norm(x)) < 1e-9:
            x = np.cross((0.0, 0.0, -1.0), self.back)
        self.right = x / np.linalg.norm(x)
        self.up = np.cross(self.back, self.right)
        self.target = np.asarray(target, dtype=np.float64)
        self.reach = float(reach)
        self.orthographic = orthographic
        self.name = name
        self.turn, self.tilt = turn, tilt
        self.framed = None

    def key(self) -> tuple:
        return (*np.round(self.back, 5).tolist(), *np.round(self.up, 5).tolist(), *np.round(self.target, 2).tolist(), round(self.reach, 2), self.orthographic)

    def project(self, points: np.ndarray) -> np.ndarray:
        rel = np.asarray(points, dtype=np.float64).reshape(-1, 3) - self.target
        flat = np.stack((rel @ self.right, rel @ self.up), axis=1)
        if self.orthographic:
            return flat
        depth = self.reach - rel @ self.back
        return flat * (self.reach / np.maximum(depth, self.reach * 0.05))[:, None]

    def ray(self, x: float, y: float) -> tuple[np.ndarray, np.ndarray]:
        at = self.target + self.right * x + self.up * y
        if self.orthographic:
            return at + self.back * self.reach * 2, -self.back
        eye = self.target + self.back * self.reach
        way = at - eye
        return eye, way / np.linalg.norm(way)

    def answer(self) -> dict:
        place = self.target + self.back * self.reach
        r = lambda v: [round(float(c), 4) + 0.0 for c in v]
        return {"position": r(place), "target": r(self.target), "up": r(self.up), "reach": round(self.reach, 3), "orthographic": self.orthographic}


class Mask:
    def __init__(self, x0: float, y0: float, cell: float, shape: tuple[int, int]) -> None:
        self.x0, self.y0, self.cell = x0, y0, cell
        self.cells = np.zeros(shape, dtype=bool)
        self.sums: np.ndarray | None = None

    def copy(self) -> "Mask":
        out = Mask(self.x0, self.y0, self.cell, self.cells.shape)
        out.cells = self.cells.copy()
        return out

    def paint(self, shape: np.ndarray) -> None:
        if not len(shape):
            return
        self.sums = None
        rows, cols = self.cells.shape
        low = (shape.min(axis=0) - (self.x0, self.y0)) / self.cell
        high = (shape.max(axis=0) - (self.x0, self.y0)) / self.cell
        c0, r0 = max(0, int(low[0])), max(0, int(low[1]))
        c1, r1 = min(cols, int(high[0]) + 1), min(rows, int(high[1]) + 1)
        if c1 <= c0 or r1 <= r0:
            return
        if c1 - c0 <= 2 or r1 - r0 <= 2 or len(shape) < 3:
            self.cells[r0:r1, c0:c1] = True
            return
        xs = self.x0 + (np.arange(c0, c1) + 0.5) * self.cell
        ys = self.y0 + (np.arange(r0, r1) + 0.5) * self.cell
        ax, ay = shape[:, 0], shape[:, 1]
        dx, dy = np.roll(ax, -1) - ax, np.roll(ay, -1) - ay
        slack = 0.5 * self.cell * (np.abs(dx) + np.abs(dy))
        side = dx[:, None] * (ys[None, :] - ay[:, None])
        across = dy[:, None] * (xs[None, :] - ax[:, None])
        inside = np.all(side[:, :, None] - across[:, None, :] >= -slack[:, None, None], axis=0)
        self.cells[r0:r1, c0:c1] |= inside

    def join(self, other: "Mask") -> None:
        self.cells |= other.cells
        self.sums = None

    def table(self) -> np.ndarray:
        if self.sums is None:
            rows, cols = self.cells.shape
            self.sums = np.zeros((rows + 1, cols + 1), dtype=np.int32)
            self.sums[1:, 1:] = self.cells.cumsum(axis=0).cumsum(axis=1)
        return self.sums

    def covered(self, x0, y0, x1, y1) -> np.ndarray:
        rows, cols = self.cells.shape
        t = self.table()
        c0 = np.clip(np.floor((np.asarray(x0) - self.x0) / self.cell).astype(int), 0, cols)
        r0 = np.clip(np.floor((np.asarray(y0) - self.y0) / self.cell).astype(int), 0, rows)
        c1 = np.clip(np.ceil((np.asarray(x1) - self.x0) / self.cell).astype(int), 0, cols)
        r1 = np.clip(np.ceil((np.asarray(y1) - self.y0) / self.cell).astype(int), 0, rows)
        c1, r1 = np.maximum(c0, c1), np.maximum(r0, r1)
        return t[r1, c1] - t[r0, c1] - t[r1, c0] + t[r0, c0]


class Body:
    def __init__(self, doc, chain: list[str]) -> None:
        from app.doc import manual_layout, partslist
        from app.services import connect_host, library_host

        model = doc.model
        library = library_host.service()
        try:
            stamp = connect_host.service().library_key()
        except (ValueError, OSError, RuntimeError):
            stamp = ""
        turn, move = np.eye(3), np.zeros(3)
        self.uses: list[str] = []
        for outer, inner in zip(chain, chain[1:]):
            found = manual_layout.uses(model, outer).get(inner)
            if not found:
                break
            p = model.placement(found[0])
            self.uses.append(found[0])
            move = turn @ np.array(p["position"], dtype=float) + move
            turn = turn @ np.array(p["rotation"], dtype=float).reshape(3, 3)
        self.turn, self.move = turn, move
        self.key = chain[-1]
        self.leaves: dict[str, list[tuple]] = {}
        self.colours: dict[str, set] = {}
        for pid in model.ids(self.key):
            p = model.placement(pid)
            if p["hidden"]:
                continue
            here = np.array(p["position"], dtype=float)
            spin = np.array(p["rotation"], dtype=float).reshape(3, 3)
            inner = model.find(p["part"])
            own = []
            if inner is None:
                own.append((p["part"], p["colour"], here, spin))
            else:
                for got in partslist.walk(model, inner, None, p["colour"], tuple(p["position"]), tuple(p["rotation"]), (self.key,)):
                    own.append((got.part, got.colour, np.array(got.position, dtype=float), np.array(got.rotation, dtype=float).reshape(3, 3)))
            made = []
            for name, _colour, at, rot in own:
                points = part_points(library, stamp, name)
                made.append((name, at, rot, scene.to_scene((points @ rot.T + at) @ turn.T + move)))
            if made:
                self.leaves[pid] = made
                self.colours[pid] = {c for _n, c, _a, _r in own}
        self.masks: dict[tuple, tuple] = {}
        every = [leaf[3] for made in self.leaves.values() for leaf in made]
        cloud = np.concatenate(every) if every else MISSING * 4
        self.centre = (cloud.min(axis=0) + cloud.max(axis=0)) / 2
        self.radius = max(20.0, float(np.sqrt(((cloud - self.centre) ** 2).sum(axis=1).max())))

    def to_scene(self, point) -> np.ndarray:
        return scene.to_scene((np.array([point], dtype=float)) @ self.turn.T + self.move)[0]

    def from_scene(self, point) -> list[float]:
        world = scene.from_scene(np.array([point], dtype=float))[0]
        return [round(float(c), 3) + 0.0 for c in (world - self.move) @ self.turn]

    def box(self, pid: str) -> tuple:
        cloud = np.concatenate([leaf[3] for leaf in self.leaves[pid]])
        local = (scene.from_scene(cloud) - self.move) @ self.turn
        return local.min(axis=0), local.max(axis=0)

    def view(self, turn: float, tilt: float, orthographic: bool, name: str) -> View:
        back, up = aim(turn, tilt)
        return View(back, up, self.centre, self.radius * REACH, orthographic, name, turn, tilt)

    def posed(self, pose: dict, fov: float, orthographic: bool, name: str) -> View:
        place, target = np.array(pose["position"], dtype=float), np.array(pose["target"], dtype=float)
        back = place - target
        reach = float(np.linalg.norm(back)) or 1.0
        if orthographic:
            half = reach * math.tan(math.radians(fov) / 2)
            view = View(back, pose["up"], target, max(reach, self.radius * REACH + float(np.linalg.norm(target - self.centre))), True, name)
        else:
            view = View(back, pose["up"], target, reach, False, name)
            half = reach * math.tan(math.radians(fov) / 2)
        view.framed = half
        return view

    def flat(self, view: View) -> tuple:
        key = view.key()
        found = self.masks.get(key)
        if found is not None:
            return found
        shapes = {pid: [hull(view.project(leaf[3])) for leaf in made] for pid, made in self.leaves.items()}
        every = np.concatenate([s for made in shapes.values() for s in made]) if shapes else np.array(((-50.0, -50.0), (50.0, 50.0)))
        low, high = every.min(axis=0), every.max(axis=0)
        cell = max(float((high - low).max()), 1.0) / GRID
        shape = (int(math.ceil((high[1] - low[1]) / cell)) + 2, int(math.ceil((high[0] - low[0]) / cell)) + 2)
        blank = Mask(float(low[0]) - cell, float(low[1]) - cell, cell, shape)
        masks, bounds = {}, {}
        for pid, made in shapes.items():
            m = blank.copy()
            for s in made:
                m.paint(s)
            rows = np.flatnonzero(m.cells.any(axis=1))
            cols = np.flatnonzero(m.cells.any(axis=0))
            r0, r1 = (int(rows[0]), int(rows[-1]) + 1) if len(rows) else (0, 0)
            c0, c1 = (int(cols[0]), int(cols[-1]) + 1) if len(cols) else (0, 0)
            masks[pid] = (r0, r1, c0, c1, m.cells[r0:r1, c0:c1].copy())
            joined = np.concatenate(made)
            bounds[pid] = (*joined.min(axis=0).tolist(), *joined.max(axis=0).tolist())
        found = (blank, masks, bounds, shapes)
        if len(self.masks) > 24:
            self.masks.clear()
        self.masks[key] = found
        return found


class Shot:
    def __init__(self, body: Body, view: View, shown: list[str], fresh: list[str], offsets: dict | None = None, arrows: list | None = None, guides: list | None = None,
                 within: str | None = None, before: "Shot | None" = None) -> None:
        self.body, self.view = body, view
        self.shown = [p for p in shown if p in body.leaves]
        self.fresh = [p for p in fresh if p in body.leaves]
        self.offsets = {p: v for p, v in (offsets or {}).items() if p in body.leaves}
        self.arrows, self.guides = list(arrows or []), list(guides or [])
        self.within = within
        self.fits: dict = {}
        self.marks: list = []
        self.edges: float | None = None
        self.worn: bool | None = None
        self.moved_at: dict = {}
        blank, masks, bounds, _shapes = body.flat(view)
        moved = set(self.offsets)
        start, seen = None, set()
        if before is not None and before.view is view and before.plain is not None and before.standing <= set(self.shown) - moved:
            start, seen = before.plain, before.standing
        self.standing = set(self.shown) - moved
        self.plain = start.copy() if start is not None else blank.copy()
        spans = [before.span] if start is not None and before.span else []
        for pid in self.standing - seen:
            r0, r1, c0, c1, cells = masks[pid]
            self.plain.cells[r0:r1, c0:c1] |= cells
            spans.append(bounds[pid])
        self.span = _union(spans)
        self.fresh_at = {p: bounds[p] for p in self.fresh if p not in moved}
        extra: list = []
        loose = []
        for pid in self.offsets:
            shift = np.array(self.offsets[pid], dtype=float)
            made = [hull(view.project(leaf[3] + shift)) for leaf in body.leaves[pid]]
            loose += made
            joined = np.concatenate(made)
            here = (*joined.min(axis=0).tolist(), *joined.max(axis=0).tolist())
            extra.append(here)
            self.moved_at[pid] = here
            if pid in self.fresh:
                self.fresh_at[pid] = here
        for a in [*self.arrows, *self.guides]:
            ends = view.project(np.array([a["from"], a["to"]], dtype=float))
            extra.append((*ends.min(axis=0).tolist(), *ends.max(axis=0).tolist()))
        self.bounds = _union(([self.span] if self.span else []) + extra) or (-50.0, -50.0, 50.0, 50.0)
        if view.framed:
            half, aspect = view.framed
            x0, y0, x1, y1 = self.bounds
            cut = (max(x0, -half * aspect), max(y0, -half), min(x1, half * aspect), min(y1, half))
            if cut[2] - cut[0] > 1 and cut[3] - cut[1] > 1:
                self.bounds = cut
        if loose:
            x0, y0, x1, y1 = self.bounds
            cell = max(x1 - x0, y1 - y0, 1.0) / GRID
            grown = Mask(x0 - cell, y0 - cell, cell, (int((y1 - y0) / cell) + 3, int((x1 - x0) / cell) + 3))
            for pid in self.standing:
                for shape in _shapes[pid]:
                    grown.paint(shape)
            for shape in loose:
                grown.paint(shape)
            self.mask = grown
        else:
            self.mask = self.plain

    @property
    def size(self) -> tuple[float, float]:
        x0, y0, x1, y1 = self.bounds
        return max(x1 - x0, 1.0), max(y1 - y0, 1.0)

    def at(self, point) -> tuple[float, float]:
        got = self.view.project(np.array([point], dtype=float))[0]
        return float(got[0]), float(got[1])

    def around(self, pids: list[str]) -> tuple | None:
        found = []
        blank = self.body.flat(self.view)
        for p in pids:
            if p in self.fresh_at or p in self.moved_at:
                found.append(self.moved_at.get(p) or self.fresh_at[p])
            elif p in blank[2] and p in self.shown:
                found.append(blank[2][p])
        return _union(found)

    def nearest(self, x: float, y: float) -> tuple[str, np.ndarray] | None:
        from app.mesh.ray import Triangles, hit_placed
        from app.services import library_host

        _blank, _masks, bounds, _shapes = self.body.flat(self.view)
        origin, way = self.view.ray(x, y)
        library = library_host.service()
        best = None
        box = lambda p: self.moved_at.get(p) or bounds[p]
        inside = [p for p in self.shown if box(p)[0] - 1 <= x <= box(p)[2] + 1 and box(p)[1] - 1 <= y <= box(p)[3] + 1]
        for pid in inside:
            shift = np.array(self.offsets.get(pid) or (0.0, 0.0, 0.0), dtype=float)
            for name, at, rot, _points in self.body.leaves[pid]:
                try:
                    shape = Triangles.of(part_mesh(library, name))
                except (MeshError, ValueError, OSError, RuntimeError, LookupError):
                    continue
                turn = self.body.turn @ rot
                got = hit_placed(shape, self.body.turn @ at + self.body.move, turn.reshape(9), origin - shift, way)
                if got is not None and (best is None or got.distance < best[0]):
                    best = (got.distance, pid, np.array(got.point) + shift)
        return None if best is None else (best[1], best[2])


def _union(boxes: list) -> tuple | None:
    if not boxes:
        return None
    return (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))


def part_size(library, key: str, name: str) -> tuple[float, float]:
    back, up = aim(*PRESETS["corner"])
    points = scene.to_scene(part_points(library, key, name))
    view = View(back, up, points.mean(axis=0), 1000.0, True)
    flat = view.project(points)
    size = flat.max(axis=0) - flat.min(axis=0)
    return max(float(size[0]), 2.0), max(float(size[1]), 2.0)
