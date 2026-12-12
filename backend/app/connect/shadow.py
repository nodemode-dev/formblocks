from __future__ import annotations

import hashlib
import os
import re
import threading
from dataclasses import dataclass, field
from pathlib import Path

from app.library.names import normalise_reference

from .connector import Connector, make
from .vec import IDENTITY, Pose, Vec3, add, normalise, scale

KEYWORD = "!LDCAD"
FOLDERS = ("parts", "p")
MAX_DEPTH = 32
MAX_FILES = 200_000
BAR_RADIUS = (3.5, 4.5)
PIN_RADIUS = (5.5, 6.5)
BALL_RADIUS = (2.0, 20.0)
LEAST_HOLE = 10.0
_FIELD = re.compile(r"\[\s*([A-Za-z]+)\s*=\s*([^\]]*)\]")


@dataclass(slots=True)
class Snap:
    kind: str
    fields: dict[str, str]


@dataclass(slots=True)
class Tally:
    used: dict[str, int] = field(default_factory=dict)
    skipped: dict[str, int] = field(default_factory=dict)

    def add(self, table: dict[str, int], name: str) -> None:
        table[name] = table.get(name, 0) + 1


def parse_line(text: str) -> Snap | None:
    words = text.strip().split(None, 3)
    if len(words) < 3 or words[0] != "0" or words[1].upper() != KEYWORD or not words[2].upper().startswith("SNAP_"):
        return None
    rest = words[3] if len(words) > 3 else ""
    return Snap(words[2].upper()[5:], {k.lower(): v.strip() for k, v in _FIELD.findall(rest)})


def parse_text(text: str) -> list[Snap]:
    found = []
    for line in text.splitlines():
        snap = parse_line(line)
        if snap is not None:
            found.append(snap)
    return found


def _numbers(text: str | None, count: int) -> list[float] | None:
    if not text:
        return None
    try:
        values = [float(v) for v in text.split()]
    except ValueError:
        return None
    return values if len(values) == count else None


def _pose(fields: dict[str, str]) -> Pose:
    position = _numbers(fields.get("pos"), 3) or [0.0, 0.0, 0.0]
    matrix = _numbers(fields.get("ori"), 9)
    return Pose(tuple(matrix) if matrix else IDENTITY, tuple(position))  # type: ignore[arg-type]


def _yes(text: str | None) -> bool:
    return (text or "").strip().lower() == "true"


def sections(text: str | None) -> list[tuple[str, float, float]]:
    words = (text or "").split()
    out = []
    for i in range(0, len(words) - 2, 3):
        try:
            out.append((words[i].upper(), float(words[i + 1]), float(words[i + 2])))
        except ValueError:
            return []
    return out


def grid_offsets(text: str | None) -> list[Vec3]:
    words = (text or "").split()
    if not words:
        return [(0.0, 0.0, 0.0)]
    try:
        centred_x = words[0].upper() == "C"
        at = 1 if centred_x else 0
        count_x = int(float(words[at]))
        centred_z = words[at + 1].upper() == "C"
        at += 2 if centred_z else 1
        count_z = int(float(words[at]))
        step_x, step_z = float(words[at + 1]), float(words[at + 2])
    except (IndexError, ValueError):
        return [(0.0, 0.0, 0.0)]
    count_x, count_z = max(1, min(count_x, 64)), max(1, min(count_z, 64))
    first_x = -(count_x - 1) * step_x / 2 if centred_x else 0.0
    first_z = -(count_z - 1) * step_z / 2 if centred_z else 0.0
    return [(first_x + i * step_x, 0.0, first_z + k * step_z) for i in range(count_x) for k in range(count_z)]


def _cylinder(snap: Snap, pose: Pose, source: str, tally: Tally) -> list[Connector]:
    parts = sections(snap.fields.get("secs"))
    if not parts:
        tally.add(tally.skipped, "CYL")
        return []
    total = sum(p[2] for p in parts)
    shapes = {p[0] for p in parts}
    radius = max(p[1] for p in parts)
    male = snap.fields.get("gender", "M").upper().startswith("M")
    if total <= 0:
        return []
    if shapes & {"A"}:
        kind = "axle" if male else "axle_hole"
    elif shapes <= {"R", "_L"} and male and BAR_RADIUS[0] <= radius <= BAR_RADIUS[1]:
        kind = "bar"
    elif shapes <= {"R", "_L"} and not male and PIN_RADIUS[0] <= radius <= PIN_RADIUS[1] and total >= LEAST_HOLE:
        kind = "pin_hole"
    else:
        tally.add(tally.skipped, "CYL")
        return []
    tally.add(tally.used, "CYL")
    out = []
    for offset in grid_offsets(snap.fields.get("grid")):
        local = pose.compose(Pose(IDENTITY, offset))
        start = (0.0, -total / 2, 0.0) if _yes(snap.fields.get("center")) else (0.0, 0.0, 0.0)
        end = add(start, (0.0, total, 0.0))
        a, b = local.point(start), local.point(end)
        middle = scale(add(a, b), 0.5)
        run = normalise(tuple(b[i] - a[i] for i in range(3)))  # type: ignore[arg-type]
        ref = local.direction((1.0, 0.0, 0.0)) if kind in ("axle", "axle_hole") else None
        if kind == "bar":
            out.append(make(kind, a, run, length=total, source="cylinder:shadow:" + source))
        elif kind == "pin_hole":
            out.append(make(kind, middle, run, length=total, source="shadow:" + source))
        else:
            out.append(make(kind, middle, run, ref=ref, length=total, source="piece:shadow:" + source))
    return out


def _clip(snap: Snap, pose: Pose, source: str, tally: Tally) -> list[Connector]:
    radius = float((_numbers(snap.fields.get("radius"), 1) or [4.0])[0])
    size = float((_numbers(snap.fields.get("length"), 1) or [8.0])[0])
    if not BAR_RADIUS[0] <= radius <= BAR_RADIUS[1] or size <= 0:
        tally.add(tally.skipped, "CLP")
        return []
    tally.add(tally.used, "CLP")
    centre = (0.0, 0.0, 0.0) if _yes(snap.fields.get("center")) else (0.0, size / 2, 0.0)
    return [make("clip", pose.point(centre), pose.direction((0.0, 1.0, 0.0)), length=size, source="shadow:" + source)]


def _sphere(snap: Snap, pose: Pose, source: str, tally: Tally) -> list[Connector]:
    radius = float((_numbers(snap.fields.get("radius"), 1) or [0.0])[0])
    if not BALL_RADIUS[0] <= radius <= BALL_RADIUS[1]:
        tally.add(tally.skipped, "SPH")
        return []
    tally.add(tally.used, "SPH")
    kind = "ball" if snap.fields.get("gender", "M").upper().startswith("M") else "ball_socket"
    return [make(kind, pose.point((0.0, 0.0, 0.0)), pose.direction((0.0, 1.0, 0.0)), length=radius, source="shadow:" + source)]


class ShadowLibrary:
    def __init__(self, root: Path) -> None:
        self.root = Path(root)
        self.files: dict[str, Path] = {}
        self._texts: dict[str, list[Snap]] = {}
        self._lock = threading.Lock()
        stamp = hashlib.sha256()
        count = 0
        for folder in FOLDERS:
            base = self.root / folder
            if not base.is_dir():
                continue
            for here, _dirs, names in os.walk(base):
                for name in names:
                    if not name.lower().endswith(".dat"):
                        continue
                    count += 1
                    if count > MAX_FILES:
                        break
                    path = Path(here, name)
                    key = normalise_reference(str(path.relative_to(base)))
                    self.files.setdefault(key, path)
                    try:
                        stamp.update(("%s %d\n" % (key, path.stat().st_mtime_ns)).encode())
                    except OSError:
                        continue
        self.stamp = stamp.hexdigest()[:16]

    def __len__(self) -> int:
        return len(self.files)

    def covers(self, reference: str) -> bool:
        return normalise_reference(reference) in self.files

    def snaps(self, reference: str) -> list[Snap]:
        key = normalise_reference(reference)
        with self._lock:
            if key in self._texts:
                return self._texts[key]
        path = self.files.get(key)
        found: list[Snap] = []
        if path is not None:
            try:
                found = parse_text(path.read_text(encoding="utf-8", errors="replace"))
            except OSError:
                found = []
        with self._lock:
            self._texts[key] = found
        return found

    def connectors(self, reference: str, refs_of, tally: Tally | None = None) -> list[Connector]:
        """Snap connectors of a part: its own shadow file and those of every file it uses, in the part's axes.
        refs_of(reference) answers the (reference, Pose) subfile lines of a library file, or None."""
        tally = tally or Tally()
        out: list[Connector] = []
        self._collect(normalise_reference(reference), Pose(), refs_of, tally, out, (), set())
        return out

    def _collect(self, key: str, pose: Pose, refs_of, tally: Tally, out: list[Connector], stack: tuple[str, ...], cleared: set[str]) -> None:
        if key in stack or len(stack) >= MAX_DEPTH:
            return
        stack = (*stack, key)
        clear_all = False
        clear_ids: set[str] = set()
        for snap in self.snaps(key):
            if snap.kind == "CLEAR":
                wanted = snap.fields.get("id", "").strip()
                if wanted:
                    clear_ids.add(wanted)
                else:
                    clear_all = True
        for snap in self.snaps(key):
            if snap.fields.get("id", "").strip() in cleared:
                continue
            local = pose.compose(_pose(snap.fields))
            if snap.kind == "CYL":
                out.extend(_cylinder(snap, local, key, tally))
            elif snap.kind == "CLP":
                out.extend(_clip(snap, local, key, tally))
            elif snap.kind == "SPH":
                out.extend(_sphere(snap, local, key, tally))
            elif snap.kind == "INCL":
                ref = snap.fields.get("ref", "").strip()
                if ref:
                    tally.add(tally.used, "INCL")
                    for offset in grid_offsets(snap.fields.get("grid")):
                        self._collect(normalise_reference(ref), local.compose(Pose(IDENTITY, offset)), refs_of, tally, out, stack, cleared | clear_ids)
            elif snap.kind != "CLEAR":
                tally.add(tally.skipped, snap.kind)
        if clear_all:
            return
        for child, child_pose in refs_of(key) or ():
            self._collect(normalise_reference(child), pose.compose(child_pose), refs_of, tally, out, stack, cleared | clear_ids)
