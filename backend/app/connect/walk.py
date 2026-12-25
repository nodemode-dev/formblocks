from __future__ import annotations

import threading
from collections import OrderedDict
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Protocol

from app.ldraw import Quad, SubfileRef, Triangle, parse_text, read_header
from app.library.names import normalise_reference

from .connector import Connector, merge
from .geometry import Mesh, Tri
from .kinds import Registry
from .vec import Pose

MAX_DEPTH = 64


def short_name(reference: str) -> str:
    normal = normalise_reference(reference)
    return normal.rsplit("/", 1)[-1]


@dataclass(slots=True)
class FileData:
    reference: str
    path: Path
    triangles: list[Tri]
    refs: list[tuple[str, Pose]]
    description: str
    release: str | None
    stamp: tuple[int, int] = (0, 0)


def stamp_of(path: Path) -> tuple[int, int]:
    try:
        info = path.stat()
    except OSError:
        return (-1, -1)
    return (info.st_size, info.st_mtime_ns)


def read_file(reference: str, path: Path) -> FileData:
    stamp = stamp_of(path)
    records = parse_text(path.read_bytes())
    triangles: list[Tri] = []
    refs: list[tuple[str, Pose]] = []
    for record in records:
        if isinstance(record, Triangle):
            a, b, c = record.points
            triangles.append((*a, *b, *c))
        elif isinstance(record, Quad):
            a, b, c, d = record.points
            triangles.append((*a, *b, *c))
            triangles.append((*a, *c, *d))
        elif isinstance(record, SubfileRef):
            refs.append((record.name, Pose.from_ldraw(record.position, record.matrix)))
    header = read_header(records)
    release = header.ldraw_org.release_name if header.ldraw_org is not None else None
    return FileData(normalise_reference(reference), path, triangles, refs, header.description, release, stamp)


class FileSource:
    def __init__(self, locate: Callable[[str], Path | None], limit: int = 4096) -> None:
        self._locate = locate
        self._limit = limit
        self._files: OrderedDict[str, FileData | None] = OrderedDict()
        self._lock = threading.Lock()

    def clear(self) -> None:
        with self._lock:
            self._files.clear()

    def locate(self, reference: str) -> Path | None:
        return self._locate(reference)

    def get(self, reference: str) -> FileData | None:
        key = normalise_reference(reference)
        with self._lock:
            if key in self._files:
                self._files.move_to_end(key)
                held = self._files[key]
                if held is None or stamp_of(held.path) == held.stamp:
                    return held
        path = self._locate(reference)
        data = None
        if path is not None:
            try:
                data = read_file(reference, path)
            except OSError:
                data = None
        with self._lock:
            self._files[key] = data
            while len(self._files) > self._limit:
                self._files.popitem(last=False)
        return data


class Override(Protocol):
    digest: str

    def apply(self, derived: list[Connector]) -> list[Connector]: ...


OverrideLookup = Callable[[str], "Override | None"]


@dataclass(slots=True)
class WalkResult:
    reference: str
    mesh: Mesh = field(default_factory=Mesh)
    connectors: list[Connector] = field(default_factory=list)
    visited: dict[str, str] = field(default_factory=dict)
    missing: list[str] = field(default_factory=list)
    cycles: list[str] = field(default_factory=list)
    found: bool = True
    description: str = ""
    release: str | None = None
    files: dict[str, tuple[str, int, int]] = field(default_factory=dict)


def _place(m: Pose, t: Tri) -> Tri:
    r = m.rotation
    tx, ty, tz = m.translation
    out: list[float] = []
    for i in (0, 3, 6):
        x, y, z = t[i], t[i + 1], t[i + 2]
        out.append(r[0] * x + r[1] * y + r[2] * z + tx)
        out.append(r[3] * x + r[4] * y + r[5] * z + ty)
        out.append(r[6] * x + r[7] * y + r[8] * z + tz)
    return tuple(out)  # type: ignore[return-value]


class Walker:
    def __init__(self, source: FileSource, registry: Registry, overrides: OverrideLookup | None = None) -> None:
        self.source = source
        self.registry = registry
        self.overrides = overrides or (lambda _name: None)

    def walk(self, reference: str, with_mesh: bool = True) -> WalkResult:
        result = WalkResult(normalise_reference(reference))
        data = self.source.get(reference)
        if data is None:
            result.found = False
            return result
        result.description = data.description
        result.release = data.release
        result.visited[data.reference] = ""
        result.files[data.reference] = (str(data.path), *data.stamp)
        collected: list[Connector] = []
        self._visit(data, Pose(), True, True, (data.reference,), result, collected, with_mesh)
        result.connectors = merge(collected)
        return result

    def inside(self, reference: str) -> list[Connector]:
        name = short_name(reference)
        claimants = self.registry.claimants(name)
        if claimants:
            found: list[Connector] = []
            for kind in claimants:
                found.extend(kind.from_reference(name, Pose()))
            return merge(found)
        return self.walk(reference, with_mesh=False).connectors

    def _visit(
        self,
        data: FileData,
        m: Pose,
        collecting: bool,
        body: bool,
        stack: tuple[str, ...],
        result: WalkResult,
        collected: list[Connector],
        with_mesh: bool,
    ) -> None:
        if with_mesh:
            mesh = result.mesh
            for t in data.triangles:
                mesh.add(_place(m, t), body)
        for reference, local in data.refs:
            child_pose = m.compose(local)
            normal = normalise_reference(reference)
            name = short_name(reference)
            claimants = self.registry.claimants(name)
            child_collecting = collecting
            if collecting:
                entry = self.overrides(normal)
                result.visited.setdefault(normal, entry.digest if entry is not None else "")
                if entry is not None:
                    derived = self.inside(reference)
                    collected.extend(c.placed(child_pose) for c in entry.apply(derived))
                    child_collecting = False
                elif claimants:
                    for kind in claimants:
                        collected.extend(kind.from_reference(name, child_pose))
                    child_collecting = False
            if not with_mesh and not child_collecting:
                continue
            if normal in stack or len(stack) >= MAX_DEPTH:
                result.cycles.append(normal)
                continue
            child = self.source.get(reference)
            if child is None:
                if normal not in result.missing:
                    result.missing.append(normal)
                continue
            result.files[child.reference] = (str(child.path), *child.stamp)
            child_body = body and all(kind.body for kind in claimants)
            self._visit(child, child_pose, child_collecting, child_body, (*stack, normal), result, collected, with_mesh)
