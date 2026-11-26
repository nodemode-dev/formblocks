from __future__ import annotations

from dataclasses import dataclass, field
from typing import TYPE_CHECKING

from .connector import Connector
from .derive import derive
from .overrides import Entry, Overrides
from .shape import PartInfo

if TYPE_CHECKING:
    from .service import ConnectService


def _number(value: float) -> str:
    text = f"{value:.3f}".rstrip("0").rstrip(".")
    return "0" if text in ("-0", "") else text


def _vector(values: tuple[float, float, float]) -> str:
    return "(" + ", ".join(_number(v) for v in values) + ")"


def _source(connector: Connector) -> str:
    if connector.source == "grid":
        return "G"
    if connector.source.startswith("tube:"):
        return "T"
    return f"`{connector.source}`" if connector.source.endswith(".dat") else connector.source


def table(info: PartInfo) -> str:
    title = f"{info.name}: {info.description}".rstrip(": ")
    if not info.found:
        return f"{title}\n\nNot in the library."
    lines = [title, "", "| kind | position | axis | from |", "| --- | --- | --- | --- |"]
    for c in info.connectors:
        lines.append(f"| {c.kind} | {_vector(c.position)} | {_vector(c.axis)} | {_source(c)} |")
    if not info.connectors:
        lines.append("| none | | | |")
    if info.missing:
        lines.extend(["", "Files not found: " + ", ".join(info.missing)])
    return "\n".join(lines)


@dataclass(slots=True)
class Recheck:
    file: str
    reasons: list[str] = field(default_factory=list)
    stale: list[dict[str, object]] = field(default_factory=list)

    def as_dict(self) -> dict[str, object]:
        return {"file": self.file, "reasons": list(self.reasons), "stale": list(self.stale)}


def _without(overrides: Overrides, file: str) -> Overrides:
    return Overrides(
        entries={name: entry for name, entry in overrides.entries.items() if name != file},
        copyright=overrides.copyright,
        path=overrides.path,
    )


def check_entry(service: ConnectService, entry: Entry) -> Recheck | None:
    walker, _ = service.walker()
    found = Recheck(entry.file)
    data = walker.source.get(entry.file)
    if data is None:
        found.reasons.append("the library has no such file")
        return found
    if data.description != entry.description:
        found.reasons.append(f"its first line is now {data.description!r}")
    if data.release is not None and data.release > entry.checked_against:
        found.reasons.append(f"it was updated in {data.release}, after {entry.checked_against}")
    if entry.mode == "patch" and entry.remove:
        if "/" in entry.file:
            derived = walker.inside(entry.file)
        else:
            derived = list(derive(walker, service.registry, entry.file, _without(service.overrides(), entry.file)).info.connectors)
        stale = entry.check(derived)[1]
        found.stale = [matcher.as_dict() for matcher in stale]
        if stale:
            found.reasons.append(f"{len(stale)} remove matcher(s) no longer match a derived connector")
    return found if found.reasons else None


def recheck(service: ConnectService) -> list[Recheck]:
    overrides = service.overrides()
    found = []
    for entry in overrides.entries.values():
        item = check_entry(service, entry)
        if item is not None:
            found.append(item)
    return found
