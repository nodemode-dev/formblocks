import importlib
import math
import pkgutil
import threading
from dataclasses import dataclass, field
from typing import Callable

TYPES = {"string": str, "integer": int, "number": (int, float), "boolean": bool, "array": list, "object": dict}
KINDS = ("read", "view", "change", "file", "setting")
_lock = threading.Lock()
_loaded = {"done": False}


class CommandError(ValueError):
    pass


def _fits(value, kind: str) -> bool:
    if isinstance(value, bool) and kind != "boolean" or not isinstance(value, TYPES[kind]):
        return False
    return kind != "number" or math.isfinite(value)


@dataclass(frozen=True)
class Param:
    name: str
    type: str
    summary: str
    required: bool = True
    max_length: int = 0
    items: str = ""
    min_items: int = 0

    def entry(self) -> dict:
        out = {"name": self.name, "type": self.type, "summary": self.summary, "required": self.required}
        if self.max_length:
            out["maxItems" if self.type == "array" else "maxLength"] = self.max_length
        if self.type == "array":
            out["items"] = self.items
            out["minItems"] = self.min_items
        return out

    def schema(self) -> dict:
        out = {"type": self.type, "description": self.summary}
        if self.type == "string" and self.max_length:
            out["maxLength"] = self.max_length
        if self.type == "array":
            out["items"] = {"type": self.items}
            out["minItems"] = self.min_items
            if self.max_length:
                out["maxItems"] = self.max_length
        return out

    def check(self, value, command: str):
        if self.type == "string" and isinstance(value, int) and not isinstance(value, bool):
            value = str(value)
        if not _fits(value, self.type):
            raise CommandError("%s of %s is a%s %s." % (self.name, command, "n" if self.type[0] in "aeiou" else "", self.type))
        if self.type == "string" and self.max_length and len(value) > self.max_length:
            raise CommandError("%s of %s is at most %d characters." % (self.name, command, self.max_length))
        if self.type != "array":
            return value
        if len(value) < self.min_items or self.max_length and len(value) > self.max_length:
            size = "exactly %d" % self.min_items if self.min_items == self.max_length else "from %d to %d" % (self.min_items, self.max_length or 100000)
            raise CommandError("%s of %s holds %s items." % (self.name, command, size))
        for index, item in enumerate(value):
            if not _fits(item, self.items):
                raise CommandError("%s of %s holds %ss; item %d is not one." % (self.name, command, self.items, index + 1))
        return list(value)


@dataclass
class Command:
    name: str
    title: str
    summary: str
    run: Callable
    params: tuple[Param, ...] = ()
    read_only: bool = False
    extra: dict = field(default_factory=dict)
    kind: str = "change"

    def entry(self) -> dict:
        return {"name": self.name, "title": self.title, "summary": self.summary, "params": [p.entry() for p in self.params], "readOnly": self.read_only, "kind": self.kind}

    def schema(self) -> dict:
        return {
            "type": "object",
            "properties": {p.name: p.schema() for p in self.params},
            "required": [p.name for p in self.params if p.required],
            "additionalProperties": False,
        }

    def clean(self, given) -> dict:
        if given is None:
            given = {}
        if not isinstance(given, dict):
            raise CommandError("The parameters of %s are an object." % self.name)
        known = {p.name: p for p in self.params}
        extra = sorted(set(given) - set(known))
        if extra:
            raise CommandError("%s takes no parameter %s." % (self.name, ", ".join(extra)))
        out = {}
        for p in self.params:
            if p.name not in given or given[p.name] is None and not p.required:
                if p.required:
                    raise CommandError("%s needs %s (%s)." % (self.name, p.name, p.type))
                continue
            out[p.name] = p.check(given[p.name], self.name)
        return out


COMMANDS: dict[str, Command] = {}
PRECHECKS: dict[str, Callable] = {}


def precheck(name: str):
    def wrap(fn):
        PRECHECKS[name] = fn
        return fn

    return wrap


def check_first(doc, entry: "Command", given) -> dict:
    params = entry.clean(given)
    early = PRECHECKS.get(entry.name)
    if early is not None:
        early(doc, **params)
    return params


def command(name: str, title: str, summary: str, params=(), read_only: bool = False, kind: str = ""):
    kind = kind or ("read" if read_only else "change")
    if kind not in KINDS:
        raise ValueError("A command's kind is one of %s." % ", ".join(KINDS))

    def wrap(fn):
        COMMANDS[name] = Command(name, title, summary, fn, tuple(params), read_only or kind in ("read", "view"), kind=kind)
        return fn

    return wrap


def load_modules() -> None:
    with _lock:
        if _loaded["done"]:
            return
        from app.cmd import commands

        for info in pkgutil.iter_modules(commands.__path__):
            importlib.import_module("app.cmd.commands." + info.name)
        _loaded["done"] = True


def resolve(name: str) -> Command | None:
    load_modules()
    return COMMANDS.get(str(name).strip())


def catalogue() -> list[dict]:
    load_modules()
    return [c.entry() for c in sorted(COMMANDS.values(), key=lambda c: c.name)]


def commands() -> list[Command]:
    load_modules()
    return sorted(COMMANDS.values(), key=lambda c: c.name)
