from __future__ import annotations

import copy
from typing import Any

from app.ldraw import Title, model_header, normalise_name, write_header

from . import transform

META = "meta"
SUB = "s:"
PLACE = "p:"


def key_of(name: str) -> str:
    return normalise_name(name)


def new_step(name: str | None = None) -> dict:
    return {"name": name, "closed": False, "items": []}


def new_submodel(name: str, title: str | None, header: list | None = None) -> dict:
    if header is None:
        records = write_header(model_header(title or name.rsplit(".", 1)[0], name, ""))
        header = [{"title": r.text} if isinstance(r, Title) else r.to_text() for r in records]
    return {"name": name, "header": header, "trailer": [], "steps": [new_step()]}


def new_placement(part: str, colour: int, position, rotation=None) -> dict:
    return {
        "part": part,
        "colour": int(colour),
        "position": transform.vec(position),
        "rotation": transform.vec(rotation or transform.IDENTITY),
        "hidden": False,
        "open": False,
        "invert": False,
    }


class Model:
    def __init__(self, items: dict[str, Any] | None = None, next_id: int = 1) -> None:
        self.items: dict[str, Any] = items if items is not None else {}
        self.next_id = next_id
        self._fresh: set[str] = set()
        self._where: dict[str, tuple[str, int, int]] | None = None

    def begin(self) -> None:
        self._fresh = set()

    def get(self, key: str):
        return self.items.get(key)

    def put(self, key: str, value) -> None:
        self.items[key] = value
        self._fresh.add(key)
        if key.startswith(SUB) or key == META:
            self._where = None

    def remove(self, key: str) -> None:
        self.items.pop(key, None)
        self._fresh.discard(key)
        self._where = None

    def writable(self, key: str):
        if key not in self._fresh:
            self.put(key, copy.deepcopy(self.items[key]))
        if key.startswith(SUB):
            self._where = None
        return self.items[key]

    def changed_from(self, before: dict[str, Any]) -> dict[str, tuple]:
        out = {}
        for key in set(before) | set(self.items):
            old, new = before.get(key), self.items.get(key)
            if old is not new and old != new:
                out[key] = (old, new)
        return out

    def reindex(self) -> None:
        self._where = None

    @property
    def meta(self) -> dict:
        return self.items[META]

    @property
    def main(self) -> str:
        return self.meta["main"]

    def keys(self) -> list[str]:
        return [b["model"] for b in self.meta["blocks"] if "model" in b]

    def submodel(self, key: str) -> dict | None:
        return self.items.get(SUB + key)

    def edit_submodel(self, key: str) -> dict:
        return self.writable(SUB + key)

    def placement(self, pid: str) -> dict | None:
        return self.items.get(PLACE + pid)

    def edit_placement(self, pid: str) -> dict:
        return self.writable(PLACE + pid)

    def name_of(self, key: str) -> str:
        return self.submodel(key)["name"]

    def find(self, name: str) -> str | None:
        key = key_of(name)
        return key if SUB + key in self.items else None

    def where(self, pid: str) -> tuple[str, int, int] | None:
        if self._where is None:
            index: dict[str, tuple[str, int, int]] = {}
            for key in self.keys():
                for s, step in enumerate(self.submodel(key)["steps"]):
                    for i, item in enumerate(step["items"]):
                        if isinstance(item, str):
                            index[item] = (key, s, i)
            self._where = index
        return self._where.get(pid)

    def ids(self, key: str) -> list[str]:
        return [i for step in self.submodel(key)["steps"] for i in step["items"] if isinstance(i, str)]

    def all_ids(self) -> list[str]:
        return [pid for key in self.keys() for pid in self.ids(key)]

    def step_count(self, key: str) -> int:
        return len(self.submodel(key)["steps"])

    def new_id(self) -> str:
        pid = "p%d" % self.next_id
        self.next_id += 1
        return pid

    def uses(self, key: str) -> list[str]:
        return [pid for pid in self.all_ids() if key_of(self.placement(pid)["part"]) == key]

    def is_use(self, part: str) -> bool:
        return self.find(part) is not None

    def reaches(self, outer: str, inner: str) -> bool:
        seen: set[str] = set()
        todo = [outer]
        while todo:
            key = todo.pop()
            if key == inner:
                return True
            if key in seen or self.submodel(key) is None:
                continue
            seen.add(key)
            todo.extend(key_of(self.placement(pid)["part"]) for pid in self.ids(key) if self.is_use(self.placement(pid)["part"]))
        return False

    def insert(self, key: str, step: int, placement: dict, at: int | None = None, pid: str | None = None) -> str:
        pid = pid or self.new_id()
        self.put(PLACE + pid, placement)
        items = self.edit_submodel(key)["steps"][step]["items"]
        items.insert(len(items) if at is None else at, pid)
        return pid

    def take_out(self, pid: str) -> dict:
        key, step, index = self.where(pid)
        self.edit_submodel(key)["steps"][step]["items"].pop(index)
        found = self.placement(pid)
        self.remove(PLACE + pid)
        return found

    def add_block(self, key: str, after: str | None = None) -> None:
        meta = self.writable(META)
        blocks = meta["blocks"]
        position = len(blocks)
        if after is not None:
            position = next((i + 1 for i, b in enumerate(blocks) if b.get("model") == after), position)
        blocks.insert(position, {"model": key})

    def drop_block(self, key: str) -> None:
        meta = self.writable(META)
        meta["blocks"] = [b for b in meta["blocks"] if b.get("model") != key]
        self.remove(SUB + key)
