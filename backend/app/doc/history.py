from __future__ import annotations

from dataclasses import dataclass, field

LIMIT = 1000


@dataclass
class Entry:
    label: str
    diff: dict
    view_before: dict
    view_after: dict
    serial_before: int
    serial_after: int

    def to_json(self) -> list:
        return [self.label, {k: list(v) for k, v in self.diff.items()}, self.view_before, self.view_after, self.serial_before, self.serial_after]

    @classmethod
    def from_json(cls, data) -> Entry | None:
        if not isinstance(data, list) or len(data) != 6 or not isinstance(data[1], dict):
            return None
        diff = {k: tuple(v) for k, v in data[1].items() if isinstance(v, list) and len(v) == 2}
        return cls(str(data[0]), diff, dict(data[2] or {}), dict(data[3] or {}), int(data[4]), int(data[5]))


@dataclass
class History:
    undo: list[Entry] = field(default_factory=list)
    redo: list[Entry] = field(default_factory=list)

    def push(self, entry: Entry) -> None:
        self.undo.append(entry)
        del self.undo[:-LIMIT]
        self.redo.clear()

    def clear(self) -> None:
        self.undo.clear()
        self.redo.clear()

    def labels(self) -> dict:
        return {"undo": [e.label for e in reversed(self.undo)], "redo": [e.label for e in reversed(self.redo)]}

    def to_json(self) -> dict:
        return {"undo": [e.to_json() for e in self.undo], "redo": [e.to_json() for e in self.redo]}

    @classmethod
    def from_json(cls, data) -> History:
        out = cls()
        if isinstance(data, dict):
            out.undo = [e for e in (Entry.from_json(d) for d in data.get("undo", [])) if e is not None]
            out.redo = [e for e in (Entry.from_json(d) for d in data.get("redo", [])) if e is not None]
        return out


def apply(items: dict, diff: dict, side: int) -> None:
    for key, pair in diff.items():
        value = pair[side]
        if value is None:
            items.pop(key, None)
        else:
            items[key] = value
