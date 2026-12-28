from __future__ import annotations

from dataclasses import dataclass, field

from .connector import Connector, merge, sort
from .geometry import Mesh
from .kinds import Registry
from .overrides import EMPTY, Matcher, Overrides
from .shadow import ShadowLibrary
from .shape import PartInfo, PartShape
from .walk import Walker


@dataclass(slots=True)
class Derivation:
    info: PartInfo
    visited: dict[str, str] = field(default_factory=dict)
    stale: list[Matcher] = field(default_factory=list)
    cycles: list[str] = field(default_factory=list)
    mesh: Mesh | None = None
    files: dict[str, tuple[str, int, int]] = field(default_factory=dict)


def _refs_of(walker: Walker):
    def refs(reference: str):
        data = walker.source.get(reference)
        return None if data is None else data.refs

    return refs


def derive(walker: Walker, registry: Registry, reference: str, overrides: Overrides = EMPTY, shadow: ShadowLibrary | None = None) -> Derivation:
    walked = walker.walk(reference)
    if not walked.found:
        empty = PartShape(None, None, None, None)
        return Derivation(PartInfo(walked.reference, (), empty, found=False), dict(walked.visited))
    mesh = walked.mesh
    grouped: dict[str, list[Connector]] = {}
    extra = shadow.connectors(walked.reference, _refs_of(walker)) if shadow is not None and shadow.covers(walked.reference) else []
    for item in [*walked.connectors, *extra]:
        grouped.setdefault(item.kind, []).append(item)
    settled: list[Connector] = []
    for kind in registry.all():
        settled.extend(kind.settle(mesh, grouped.pop(kind.name, [])))
    for rest in grouped.values():
        settled.extend(rest)
    found: list[Connector] = list(settled)
    for kind in registry.all():
        found.extend(kind.from_mesh(mesh, list(settled)))
    connectors = merge(found)
    visited = dict(walked.visited)
    stale: list[Matcher] = []
    entry = overrides.get(walked.reference)
    visited[walked.reference] = entry.digest if entry is not None else ""
    if entry is not None:
        connectors, stale = entry.check(connectors)
    info = PartInfo(
        name=walked.reference,
        connectors=tuple(sort(registry.active(connectors))),
        shape=PartShape.of(mesh),
        description=walked.description,
        release=walked.release,
        missing=tuple(walked.missing),
    )
    return Derivation(info, visited, stale, list(walked.cycles), mesh, dict(walked.files))
