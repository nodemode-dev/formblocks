from __future__ import annotations

import datetime
import hashlib
import json
import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from pathlib import Path

from .connector import MATE_DISTANCE, Connector, ConnectorError, aligned, from_dict, sort
from .vec import Vec3, distance

FORMAT = "formblocks-connector-overrides"
VERSION = 1
LICENSE = "Apache-2.0"
DEFAULT_PATH = Path(__file__).with_name("overrides.json")
MODES = ("patch", "replace")

_HEADER_KEYS = {"format", "version", "license", "copyright", "entries"}
_ENTRY_KEYS = {
    "file",
    "description",
    "checked_against",
    "author",
    "date",
    "license",
    "reason",
    "mode",
    "remove",
    "add",
    "connectors",
}
_REQUIRED = ("file", "description", "checked_against", "author", "date", "license", "reason", "mode")
_RELEASE = re.compile(r"\d{4}-\d{2}")
_MATCHER_KEYS = {"kind", "position", "axis"}


class OverridesError(ValueError):
    pass


@dataclass(frozen=True, slots=True)
class Matcher:
    kind: str
    position: Vec3
    axis: Vec3 | None = None

    def matches(self, connector: Connector) -> bool:
        if connector.kind != self.kind:
            return False
        if distance(connector.position, self.position) >= MATE_DISTANCE:
            return False
        if self.axis is None or aligned(connector.axis, self.axis):
            return True
        from .kinds import load

        kind = load().get(connector.kind)
        return kind is not None and kind.line and aligned(connector.axis, (-self.axis[0], -self.axis[1], -self.axis[2]))

    def as_dict(self) -> dict[str, object]:
        found: dict[str, object] = {"kind": self.kind, "position": list(self.position)}
        if self.axis is not None:
            found["axis"] = list(self.axis)
        return found


@dataclass(frozen=True, slots=True)
class Entry:
    file: str
    description: str
    checked_against: str
    author: str
    date: str
    license: str
    reason: str
    mode: str
    remove: tuple[Matcher, ...] = ()
    add: tuple[Connector, ...] = ()
    connectors: tuple[Connector, ...] = ()
    digest: str = ""

    def apply(self, derived: Sequence[Connector]) -> list[Connector]:
        return self.check(derived)[0]

    def check(self, derived: Sequence[Connector]) -> tuple[list[Connector], list[Matcher]]:
        if self.mode == "replace":
            return sort(self.connectors), []
        kept = list(derived)
        stale: list[Matcher] = []
        for matcher in self.remove:
            left = [c for c in kept if not matcher.matches(c)]
            if len(left) == len(kept):
                stale.append(matcher)
            kept = left
        return sort([*kept, *self.add]), stale


@dataclass(frozen=True, slots=True)
class Overrides:
    entries: Mapping[str, Entry] = field(default_factory=dict)
    copyright: str = ""
    path: Path | None = None
    digest: str = ""

    def get(self, file: str) -> Entry | None:
        return self.entries.get(file)

    def __len__(self) -> int:
        return len(self.entries)


EMPTY = Overrides()


def _text(record: Mapping[str, object], key: str, where: str) -> str:
    value = record.get(key)
    if not isinstance(value, str) or not value.strip():
        raise OverridesError(f"{where}: '{key}' must be a non-empty text")
    return value


def _matcher(record: object, where: str) -> Matcher:
    if not isinstance(record, dict):
        raise OverridesError(f"{where}: a matcher must be an object with 'kind' and 'position'")
    unknown = set(record) - _MATCHER_KEYS
    if unknown:
        raise OverridesError(f"{where}: unknown field {sorted(unknown)[0]!r} in a matcher")
    probe = dict(record)
    probe.setdefault("axis", [0, 1, 0])
    try:
        made = from_dict(probe, where)
    except ConnectorError as error:
        raise OverridesError(str(error)) from error
    return Matcher(made.kind, made.position, made.axis if "axis" in record else None)


def _connectors(value: object, where: str) -> tuple[Connector, ...]:
    if not isinstance(value, list):
        raise OverridesError(f"{where}: must be a list of connectors")
    found = []
    for index, record in enumerate(value):
        if not isinstance(record, dict):
            raise OverridesError(f"{where}[{index}]: a connector must be an object")
        try:
            found.append(from_dict(record, f"{where}[{index}]", source="override"))
        except ConnectorError as error:
            raise OverridesError(str(error)) from error
    return tuple(found)


def _digest(record: object) -> str:
    text = json.dumps(record, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def parse_entry(record: object, where: str) -> Entry:
    if not isinstance(record, dict):
        raise OverridesError(f"{where}: an entry must be an object")
    unknown = set(record) - _ENTRY_KEYS
    if unknown:
        raise OverridesError(f"{where}: unknown field {sorted(unknown)[0]!r}")
    for key in _REQUIRED:
        if key not in record:
            raise OverridesError(f"{where}: '{key}' is missing")
    file = _text(record, "file", where)
    where = f"{where} ({file})"
    if file != file.lower() or "\\" in file or file.startswith("/") or file.strip() != file:
        raise OverridesError(f"{where}: 'file' is written in lower case with '/' for folders, as 's/3001s01.dat'")
    licence = record.get("license")
    if licence != LICENSE:
        raise OverridesError(f"{where}: refused, the entry's licence is {licence!r} and only {LICENSE} is accepted")
    checked = _text(record, "checked_against", where)
    if not _RELEASE.fullmatch(checked):
        raise OverridesError(f"{where}: 'checked_against' is a library update written YYYY-RR, as 2026-10")
    date = _text(record, "date", where)
    try:
        datetime.date.fromisoformat(date)
    except ValueError as error:
        raise OverridesError(f"{where}: 'date' is written YYYY-MM-DD") from error
    if len(date) != 10:
        raise OverridesError(f"{where}: 'date' is written YYYY-MM-DD")
    description = record.get("description")
    if not isinstance(description, str):
        raise OverridesError(f"{where}: 'description' must be the file's first line as text")
    mode = record.get("mode")
    if mode not in MODES:
        raise OverridesError(f"{where}: 'mode' is 'patch' or 'replace'")
    remove: tuple[Matcher, ...] = ()
    add: tuple[Connector, ...] = ()
    connectors: tuple[Connector, ...] = ()
    if mode == "patch":
        if "connectors" in record:
            raise OverridesError(f"{where}: a patch entry has 'remove' and 'add', not 'connectors'")
        raw_remove = record.get("remove", [])
        if not isinstance(raw_remove, list):
            raise OverridesError(f"{where}: 'remove' must be a list of matchers")
        remove = tuple(_matcher(item, f"{where} remove[{i}]") for i, item in enumerate(raw_remove))
        add = _connectors(record.get("add", []), f"{where} add")
        if not remove and not add:
            raise OverridesError(f"{where}: a patch entry removes or adds at least one connector")
    else:
        if "remove" in record or "add" in record:
            raise OverridesError(f"{where}: a replace entry has 'connectors', not 'remove' or 'add'")
        if "connectors" not in record:
            raise OverridesError(f"{where}: a replace entry needs 'connectors' (an empty list means none)")
        connectors = _connectors(record["connectors"], f"{where} connectors")
    return Entry(
        file=file,
        description=description,
        checked_against=checked,
        author=_text(record, "author", where),
        date=date,
        license=LICENSE,
        reason=_text(record, "reason", where),
        mode=str(mode),
        remove=remove,
        add=add,
        connectors=connectors,
        digest=_digest(record),
    )


def parse(data: object, path: Path | None = None) -> Overrides:
    where = path.name if path is not None else "overrides"
    if not isinstance(data, dict):
        raise OverridesError(f"{where}: the file must hold one object")
    unknown = set(data) - _HEADER_KEYS
    if unknown:
        raise OverridesError(f"{where}: unknown field {sorted(unknown)[0]!r} in the header")
    if data.get("format") != FORMAT:
        raise OverridesError(f"{where}: 'format' must be {FORMAT!r}")
    version = data.get("version")
    if not isinstance(version, int) or isinstance(version, bool):
        raise OverridesError(f"{where}: 'version' must be a whole number")
    if version != VERSION:
        raise OverridesError(f"{where}: version {version} is not known to this reader, which reads version {VERSION}")
    if data.get("license") != LICENSE:
        raise OverridesError(f"{where}: 'license' must be {LICENSE!r}")
    copyright = _text(data, "copyright", where)
    raw = data.get("entries")
    if not isinstance(raw, list):
        raise OverridesError(f"{where}: 'entries' must be a list")
    entries: dict[str, Entry] = {}
    previous = ""
    for index, record in enumerate(raw):
        entry = parse_entry(record, f"{where} entries[{index}]")
        if entry.file in entries:
            raise OverridesError(f"{where} entries[{index}]: a second entry for {entry.file}; at most one per file")
        if entry.file < previous:
            raise OverridesError(f"{where} entries[{index}]: entries are sorted by 'file'; {entry.file} comes before {previous}")
        previous = entry.file
        entries[entry.file] = entry
    return Overrides(entries=entries, copyright=copyright, path=path, digest=_digest(data))


def load(path: Path | str = DEFAULT_PATH) -> Overrides:
    target = Path(path)
    try:
        text = target.read_text(encoding="utf-8")
    except OSError as error:
        raise OverridesError(f"{target.name}: cannot be read: {error.strerror or error}") from error
    try:
        data = json.loads(text)
    except ValueError as error:
        raise OverridesError(f"{target.name}: not valid JSON: {error}") from error
    return parse(data, target)
