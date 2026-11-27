from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

from ..connector import Connector, make
from ..geometry import Mesh
from ..vec import IDENTITY, Pose, Vec3, add, apply, column, dot, length, normalise, scale, sub
from . import Freedom, Kind, Mate, parallel, register
from ._probe import Slices, crosses, off_line, ring

DATA_FILE = Path(__file__).with_name("clip.json")


def _load(path: Path = DATA_FILE) -> dict[str, Any]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        raise RuntimeError(f"the clip kind's data file {path.name} cannot be read: {error}") from error
    for key in ("version", "unit_tolerance", "clips", "bar"):
        if key not in data:
            raise RuntimeError(f"the clip kind's data file {path.name} has no '{key}'")
    return data


DATA = _load()
VERSION = str(DATA["version"])
CLEAR_COS = math.cos(math.radians(float(DATA["clear_degrees"])))


def _vec(values: list[float]) -> Vec3:
    return (float(values[0]), float(values[1]), float(values[2]))


def behind(clip: Connector, axis: Vec3) -> Vec3 | None:
    if clip.ref is None:
        return None
    back = (-clip.ref[0], -clip.ref[1], -clip.ref[2])
    across = sub(back, scale(axis, dot(back, axis)))
    return None if length(across) < 1e-6 else normalise(across)


def clear(clip: Connector, bar: Connector) -> bool:
    if bar.ref is None:
        return True
    back = behind(clip, bar.axis)
    return back is None or dot(back, bar.ref) <= CLEAR_COS


def place_on_bar(clip: Connector, bar: Connector, step: float) -> Mate | None:
    if not parallel(clip.axis, bar.axis) or not clear(clip, bar):
        return None
    u = bar.axis
    full = bar.length
    half = clip.length / 2
    middle = full / 2
    low, high = half, full - half
    projected = dot(sub(clip.position, bar.position), u)
    if high < low:
        t = middle
    elif step <= 0:
        t = min(max(projected, low), high)
    else:
        most = math.floor((high - middle) / step + 1e-9)
        k = max(-most, min(most, round((projected - middle) / step)))
        t = middle + k * step
    d = sub(add(bar.position, scale(u, t)), clip.position)
    return Mate(Pose(IDENTITY, d), length(d), Freedom.hinge(u, -180.0, 180.0), t, half)


class ClipKind(Kind):
    name = "clip"
    mates_with = frozenset({"bar"})
    version = VERSION
    body = True
    takes_step = True
    line = True

    def __init__(self, data: dict[str, Any] = DATA) -> None:
        self.clips = {file.lower(): clip for file, clip in data["clips"].items()}
        self.tolerance = float(data["unit_tolerance"])

    def claims(self, file_name: str) -> bool:
        return file_name in self.clips

    def from_reference(self, file_name: str, transform: Pose) -> list[Connector]:
        if not all(abs(length(column(transform.rotation, i)) - 1.0) <= self.tolerance for i in range(3)):
            return []
        clip = self.clips[file_name]
        axis = apply(transform.rotation, _vec(clip["axis"]))
        opening = apply(transform.rotation, _vec(clip["opening"]))
        return [make(self.name, transform.point(_vec(clip["centre"])), axis, ref=opening, length=float(clip["width"]), source=file_name)]

    def mate(self, a: Connector, b: Connector, step: float = 0.0) -> Mate | None:
        return place_on_bar(a, b, step)


class BarKind(Kind):
    name = "bar"
    mates_with = frozenset({"clip"})
    version = VERSION
    body = True
    takes_step = True
    spans = True
    line = True

    def __init__(self, data: dict[str, Any] = DATA) -> None:
        bar = data["bar"]
        self.cylinders = frozenset(name.lower() for name in bar["cylinders"])
        self.radius = float(bar["radius"])
        self.radius_tolerance = float(bar["radius_tolerance"])
        self.least_piece = float(bar["least_piece"])
        self.line = float(bar["line_tolerance"])
        self.gap = float(bar["join_gap"])
        self.step = float(bar["sample_step"])
        self.probe_from = float(bar["probe_from"])
        self.probe_to = float(bar["probe_to"])
        self.probes = int(bar["probes"])
        self.least_free = float(bar["least_free"])
        self.side_reach = float(bar["side_reach"])

    def claims(self, file_name: str) -> bool:
        return file_name in self.cylinders

    def from_reference(self, file_name: str, transform: Pose) -> list[Connector]:
        r = transform.rotation
        if any(abs(length(column(r, i)) - self.radius) > self.radius_tolerance for i in (0, 2)):
            return []
        run = column(r, 1)
        size = length(run)
        if size < self.least_piece:
            return []
        return [make(self.name, transform.translation, run, length=size, source=f"cylinder:{file_name}")]

    def settle(self, mesh: Mesh, own: list[Connector]) -> list[Connector]:
        pieces = [c for c in own if c.source.startswith("cylinder:")]
        kept = [c for c in own if not c.source.startswith("cylinder:")]
        for origin, axis, stretches in self._lines(pieces):
            for low, high in stretches:
                if high - low >= self.least_free:
                    kept.extend(self._free(mesh, origin, axis, low, high))
        return kept

    def _lines(self, pieces: list[Connector]) -> list[tuple[Vec3, Vec3, list[tuple[float, float]]]]:
        lines: list[tuple[Vec3, Vec3, list[tuple[float, float]]]] = []
        for piece in pieces:
            end = add(piece.position, scale(piece.axis, piece.length))
            for origin, axis, spans in lines:
                if parallel(axis, piece.axis) and off_line(piece.position, origin, axis) <= self.line and off_line(end, origin, axis) <= self.line:
                    a = dot(sub(piece.position, origin), axis)
                    b = dot(sub(end, origin), axis)
                    spans.append((min(a, b), max(a, b)))
                    break
            else:
                lines.append((piece.position, piece.axis, [(0.0, piece.length)]))
        out: list[tuple[Vec3, Vec3, list[tuple[float, float]]]] = []
        for origin, axis, spans in lines:
            spans.sort()
            joined: list[tuple[float, float]] = []
            for low, high in spans:
                if joined and low <= joined[-1][1] + self.gap:
                    joined[-1] = (joined[-1][0], max(joined[-1][1], high))
                else:
                    joined.append((low, high))
            out.append((origin, axis, joined))
        return out

    def _free(self, mesh: Mesh, origin: Vec3, axis: Vec3, low: float, high: float) -> list[Connector]:
        slices = Slices(origin, axis, low, high, self.probe_to + 0.5, mesh.triangles)
        directions = ring(axis, self.probes)
        half = self.step / 2
        samples: list[tuple[float, bool]] = []
        t = low + half
        while t <= high - half + 1e-9:
            centre = add(origin, scale(axis, t))
            near = slices.near(t)
            free = not any(
                crosses(add(centre, scale(d, self.probe_from)), add(centre, scale(d, self.probe_to)), tri)
                for d in directions
                for tri in near
            )
            samples.append((t, free))
            t += self.step
        bars: list[Connector] = []
        run: list[float] = []
        for t, free in [*samples, (math.inf, False)]:
            if free:
                run.append(t)
                continue
            if run and len(run) * self.step >= self.least_free:
                start = add(origin, scale(axis, run[0] - half))
                side = self._side(mesh, origin, axis, run, directions)
                bars.append(make(self.name, start, axis, ref=side, length=len(run) * self.step, source="bar"))
            run = []
        return bars

    def _side(self, mesh: Mesh, origin: Vec3, axis: Vec3, run: list[float], directions: list[Vec3]) -> Vec3 | None:
        slices = Slices(origin, axis, run[0], run[-1], self.side_reach + 0.5, mesh.triangles)
        total: Vec3 = (0.0, 0.0, 0.0)
        for d in directions:
            if any(
                crosses(add(centre, scale(d, self.probe_to)), add(centre, scale(d, self.side_reach)), tri)
                for t in run
                for centre in (add(origin, scale(axis, t)),)
                for tri in slices.near(t)
            ):
                total = add(total, d)
        return None if length(total) < 1e-6 else normalise(total)

    def mate(self, a: Connector, b: Connector, step: float = 0.0) -> Mate | None:
        found = place_on_bar(b, a, step)
        if found is None:
            return None
        back = found.correction.translation
        return Mate(Pose(IDENTITY, (-back[0], -back[1], -back[2])), found.residual, found.freedom, found.at, found.span)


CLIP = register(ClipKind())
BAR = register(BarKind())
