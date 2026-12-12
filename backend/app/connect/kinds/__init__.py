from __future__ import annotations

import importlib
import pkgutil
import threading
from collections.abc import Iterable
from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any

from ..connector import MATE_COS, Connector, opposed
from ..vec import IDENTITY, Pose, Vec3, distance, dot, sub

if TYPE_CHECKING:
    from ..geometry import Mesh


@dataclass(frozen=True, slots=True)
class Freedom:
    motion: str
    step: float = 0.0
    low: float = 0.0
    high: float = 0.0
    axis: Vec3 | None = None

    @classmethod
    def spin(cls, step: float) -> Freedom:
        return cls("spin", step=step)

    @classmethod
    def slide(cls, low: float, high: float) -> Freedom:
        return cls("slide", low=low, high=high)

    @classmethod
    def hinge(cls, axis: Vec3, low: float, high: float) -> Freedom:
        return cls("hinge", low=low, high=high, axis=axis)

    @classmethod
    def ball(cls) -> Freedom:
        return cls("ball", low=-180.0, high=180.0)

    @classmethod
    def fixed(cls) -> Freedom:
        return cls("fixed")


@dataclass(frozen=True, slots=True)
class Mate:
    correction: Pose
    residual: float
    freedom: Freedom
    at: float | None = None
    span: float = 0.0


class Kind:
    name: str = ""
    mates_with: frozenset[str] = frozenset()
    version: str = "1"
    body: bool = True
    takes_step: bool = False
    spans: bool = False
    line: bool = False

    def claims(self, file_name: str) -> bool:
        return False

    def from_reference(self, file_name: str, transform: Pose) -> list[Connector]:
        return []

    def settle(self, mesh: Mesh, own: list[Connector]) -> list[Connector]:
        return own

    def from_mesh(self, mesh: Mesh, connectors: list[Connector]) -> list[Connector]:
        return []

    def mate(self, a: Connector, b: Connector) -> Mate | None:
        return None

    def blocks(self, connector: Connector, other: Any) -> bool:
        return False


def axial_mate(a: Connector, b: Connector, spin_step: float, cos_limit: float = MATE_COS) -> Mate | None:
    if not opposed(a.axis, b.axis, cos_limit):
        return None
    return Mate(Pose(IDENTITY, sub(b.position, a.position)), distance(a.position, b.position), Freedom.spin(spin_step))


def parallel(a: Vec3, b: Vec3, cos_limit: float = MATE_COS) -> bool:
    return abs(dot(a, b)) >= cos_limit


def line_mate(a: Connector, b: Connector, low: float = -180.0, high: float = 180.0, cos_limit: float = MATE_COS) -> Mate | None:
    if not parallel(a.axis, b.axis, cos_limit):
        return None
    return Mate(Pose(IDENTITY, sub(b.position, a.position)), distance(a.position, b.position), Freedom.hinge(a.axis, low, high))


class KindError(ValueError):
    pass


@dataclass(slots=True)
class Registry:
    kinds: dict[str, Kind] = field(default_factory=dict)
    lock: threading.Lock = field(default_factory=threading.Lock)

    def register(self, kind: Kind) -> Kind:
        if not kind.name or kind.name != kind.name.lower() or not kind.name.replace("_", "").isalnum():
            raise KindError(f"a kind's name is lower case letters, digits and '_': {kind.name!r}")
        with self.lock:
            known = self.kinds.get(kind.name)
            if known is not None and type(known) is not type(kind):
                raise KindError(f"the kind '{kind.name}' is already registered by another module")
            self.kinds[kind.name] = kind
        return kind

    def get(self, name: str) -> Kind | None:
        return self.kinds.get(name)

    def names(self) -> list[str]:
        return sorted(self.kinds)

    def all(self) -> list[Kind]:
        return [self.kinds[name] for name in self.names()]

    def partners(self, name: str) -> frozenset[str]:
        found = set()
        kind = self.kinds.get(name)
        if kind is not None:
            found.update(other for other in kind.mates_with if other in self.kinds)
        found.update(other.name for other in self.kinds.values() if name in other.mates_with)
        return frozenset(found)

    def pair(self, a: str, b: str) -> bool:
        return b in self.partners(a)

    def spans(self, name: str) -> bool:
        kind = self.kinds.get(name)
        return kind is not None and kind.spans

    def claimants(self, file_name: str) -> list[Kind]:
        return [kind for kind in self.all() if kind.claims(file_name)]

    def mate(self, a: Connector, b: Connector, step: float = 0.0) -> Mate | None:
        first = self.kinds.get(a.kind)
        second = self.kinds.get(b.kind)
        if first is None or second is None:
            return None
        if b.kind in first.mates_with:
            return first.mate(a, b, step) if first.takes_step else first.mate(a, b)  # type: ignore[call-arg]
        if a.kind in second.mates_with:
            return _flip(second.mate(b, a, step) if second.takes_step else second.mate(b, a))  # type: ignore[call-arg]
        return None

    def versions(self) -> dict[str, str]:
        return {name: self.kinds[name].version for name in self.names()}

    def active(self, connectors: Iterable[Connector]) -> list[Connector]:
        return [c for c in connectors if c.kind in self.kinds]


def _flip(found: Mate | None) -> Mate | None:
    if found is None:
        return None
    back = found.correction.inverse()
    return Mate(back, found.residual, found.freedom, found.at, found.span)


REGISTRY = Registry()
_loaded = False
_load_lock = threading.Lock()


def register(kind: Kind) -> Kind:
    return REGISTRY.register(kind)


def load() -> Registry:
    global _loaded
    with _load_lock:
        if not _loaded:
            for module in sorted(pkgutil.iter_modules(__path__), key=lambda m: m.name):
                if not module.name.startswith("_"):
                    importlib.import_module(f"{__name__}.{module.name}")
            _loaded = True
    return REGISTRY
