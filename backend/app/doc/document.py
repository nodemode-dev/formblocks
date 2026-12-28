from __future__ import annotations

import copy
import hashlib
import json
import os
import threading
from pathlib import Path

from app.core import config
from app.doc import animations, events, recent, views
from app.doc.changes import Feed
from app.doc.files import blank
from app.doc.history import LIMIT, Entry, History, apply
from app.doc.model import META, SUB, Model

FILE_NAME = "open-model.json"
HISTORY_NAME = "open-history.json"
FORMAT = "formblocks-open-model"


def fresh_view(model: Model) -> dict:
    return {"selection": [], "editing": [model.main], "shown": {}}


def digest_of(path: str | None) -> str | None:
    if path is None:
        return None
    try:
        return hashlib.sha256(Path(path).read_bytes()).hexdigest()
    except OSError:
        return None


class Document:
    def __init__(self, store: Path, tab: str = "1") -> None:
        self.store = store
        self.tab = tab
        self.lock = threading.RLock()
        self.revision = 0
        self.serial = 0
        self.saved = 0
        self.next_serial = 1
        self.file: str | None = None
        self.file_kind: str | None = None
        self.file_digest: str | None = None
        self.report: dict = {"issues": [], "encoding": "utf-8"}
        self.history = History()
        self.history_mark = ""
        self._filed: tuple[str, int] | None = None
        self._added: tuple[str, Entry] | None = None
        self._appended = 0
        self.feed = Feed()
        self.label: str | None = None
        self._told: dict = {}
        self.model = blank()
        self.view = fresh_view(self.model)
        self.load()

    @property
    def dirty(self) -> bool:
        return self.serial != self.saved

    @property
    def editing(self) -> str:
        return self.view["editing"][-1]

    def shown(self, key: str) -> int:
        count = self.model.step_count(key)
        return max(1, min(int(self.view["shown"].get(key, count)), count))

    @property
    def step(self) -> int:
        return self.shown(self.editing)

    def target_step(self, key: str) -> int:
        return self.shown(key) - 1 if key == self.editing else self.model.step_count(key) - 1

    def selection(self) -> list[str]:
        return list(self.view["selection"])

    def settle(self) -> None:
        m = self.model
        editing = [k for k in self.view["editing"] if m.submodel(k) is not None]
        if not editing or editing[0] != m.main:
            editing = [m.main]
        self.view["editing"] = editing
        key = editing[-1]
        chosen: list[str] = []
        for pid in self.view["selection"]:
            p, found = m.placement(pid), m.where(pid)
            if p is not None and not p["hidden"] and not p.get("frozen") and found and found[0] == key and pid not in chosen:
                chosen.append(pid)
        self.view["selection"] = chosen
        self.view["shown"] = {k: max(1, min(int(v), m.step_count(k))) for k, v in self.view["shown"].items() if m.submodel(k) is not None}

    def _bump(self, diff: dict | None) -> None:
        self.revision += 1
        self.feed.record(self.revision, diff)
        self.save()
        events.publish({"type": "doc", "revision": self.revision})
        selection = self.selection()
        if selection != self._told.get("selection"):
            self._told["selection"] = selection
            events.publish({"type": "selection", "selection": selection, "count": len(selection), "revision": self.revision})
        moving = animations.held(self.model)
        if moving != self._told.get("animations", ([], [])):
            self._told["animations"] = moving
            events.publish({"type": "animations", "animations": len(moving[0]), "paths": len(moving[1]), "revision": self.revision})
        where = {"submodel": self.model.name_of(self.editing), "step": self.step, "of": self.model.step_count(self.editing)}
        if where != self._told.get("step"):
            self._told["step"] = where
            events.publish({"type": "step", "editing": [self.model.name_of(k) for k in self.view["editing"]], "revision": self.revision} | where)

    def _new_serial(self) -> int:
        value = self.next_serial
        self.next_serial += 1
        return value

    def _mark(self, pushed: Entry | None = None) -> None:
        filed = self._filed is not None and self._filed[0] == self.history_mark
        self._added = (self.history_mark, pushed) if pushed is not None and filed else None
        self.history_mark = os.urandom(8).hex()

    def change(self, label: str, work):
        with self.lock:
            m = self.model
            before = dict(m.items)
            view_before = copy.deepcopy(self.view)
            m.begin()
            self.label = None
            try:
                result = work(self)
                animations.follow(m, before)
                self.settle()
            except BaseException:
                m.items = before
                m.reindex()
                self.view = view_before
                raise
            diff = m.changed_from(before)
            label = self.label or label
            if diff:
                serial_before, self.serial = self.serial, self._new_serial()
                entry = Entry(label, diff, view_before, copy.deepcopy(self.view), serial_before, self.serial)
                self.history.push(entry)
                self._mark(entry)
                self._bump(diff)
                return result, label
            if self.view != view_before:
                self._bump({})
            return result, None

    def look(self, work):
        with self.lock:
            view_before = copy.deepcopy(self.view)
            try:
                result = work(self)
                self.settle()
            except BaseException:
                self.view = view_before
                raise
            if self.view != view_before:
                self._bump({})
            return result

    def replace(self, model: Model, file: str | None, kind: str | None, report: dict, show: dict | None = None) -> None:
        with self.lock:
            self.model = model
            self.view = fresh_view(model)
            if show and model.submodel(show["submodel"]) is not None:
                self.view["shown"][show["submodel"]] = show["step"]
            self.file, self.file_kind = file, kind
            self.file_digest = digest_of(file)
            self.report = report
            self.history.clear()
            self._mark()
            self.serial = self.saved = self._new_serial()
            self.settle()
            self._bump(None)
            if file is not None:
                recent.remember(config.data_dir(), file, kind)

    def mark_saved(self, file: str | None, kind: str | None) -> None:
        with self.lock:
            if file is not None:
                self.file, self.file_kind = file, kind
                self.file_digest = digest_of(file)
                self.saved = self.serial
                recent.remember(config.data_dir(), file, kind)
            self._bump({})

    def show_state(self) -> dict:
        return {"submodel": self.editing, "step": self.step}

    def _step(self, source: list, target: list, redo: bool, steps: int) -> dict:
        labels: list[str] = []
        with self.lock:
            m = self.model
            before = dict(m.items)
            for _ in range(max(1, steps)):
                if not source:
                    break
                entry = source.pop()
                apply(m.items, entry.diff, 1 if redo else 0)
                m.reindex()
                self.view = copy.deepcopy(entry.view_after if redo else entry.view_before)
                self.serial = entry.serial_after if redo else entry.serial_before
                target.append(entry)
                labels.append(entry.label)
            if labels:
                self._mark()
                self.settle()
                self._bump(m.changed_from(before))
            return {"revision": self.revision, "labels": labels, "label": labels[-1] if labels else "", "dirty": self.dirty}

    def undo(self, steps: int = 1) -> dict:
        return self._step(self.history.undo, self.history.redo, False, steps)

    def redo(self, steps: int = 1) -> dict:
        return self._step(self.history.redo, self.history.undo, True, steps)

    def history_labels(self) -> dict:
        with self.lock:
            return self.history.labels()

    def shows(self) -> dict:
        key = self.editing
        step = self.step
        steps = self.model.submodel(key)["steps"]
        drawn = [i for s in steps[:step] for i in s["items"] if isinstance(i, str)]
        added = [i for i in steps[step - 1]["items"] if isinstance(i, str)] if steps else []
        return {"submodel": self.model.name_of(key), "step": step, "of": len(steps), "placements": drawn, "added": added}

    def state(self) -> dict:
        return {
            "selection": self.selection(),
            "shows": self.shows(),
            "step": self.step,
            "steps": self.model.step_count(self.editing),
            "submodel": self.model.name_of(self.editing),
            "editing": [self.model.name_of(k) for k in self.view["editing"]],
            "path": self.file,
            "kind": self.file_kind,
            "dirty": self.dirty,
            "undo": self.history.undo[-1].label if self.history.undo else None,
            "redo": self.history.redo[-1].label if self.history.redo else None,
            "revision": self.revision,
            "tab": self.tab,
        }

    def snapshot(self) -> dict:
        with self.lock:
            return {"model": views.model_json(self.model)} | self.state()

    def changes(self, since: int, tab: str | None = None) -> dict:
        with self.lock:
            other = tab is not None and tab != self.tab
            first = None if other or since > self.revision else self.feed.since(since, self.revision)
            base = {"since": since} | self.state()
            if first is None:
                return base | {"reset": True, "doc": self.snapshot()}
            return base | {"reset": False} | views.changes_json(self.model, first)

    def history_path(self) -> Path:
        return self.store.with_name(HISTORY_NAME)

    def _write(self, path: Path, body: dict) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        part = path.with_name(path.name + f".part-{os.getpid()}")
        part.write_text(json.dumps(body, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
        os.replace(part, path)

    def save(self) -> None:
        body = {
            "format": FORMAT,
            "version": 1,
            "revision": self.revision,
            "serial": self.serial,
            "saved": self.saved,
            "nextSerial": self.next_serial,
            "next": self.model.next_id,
            "file": self.file,
            "kind": self.file_kind,
            "fileDigest": self.file_digest,
            "view": self.view,
            "report": self.report,
            "items": self.model.items,
            "history": self.history_mark,
        }
        self._write(self.store, body)
        self._save_history()

    def _save_history(self) -> None:
        path = self.history_path()
        try:
            size = path.stat().st_size
        except OSError:
            size = -1
        filed, self._filed = self._filed, None
        added, self._added = self._added, None
        if filed == (self.history_mark, size):
            self._filed = filed
            return
        if added is not None and filed == (added[0], size) and self._appended < LIMIT:
            with path.open("a", encoding="utf-8") as out:
                out.write(json.dumps([added[0], self.history_mark, added[1].to_json()], ensure_ascii=False, separators=(",", ":")) + "\n")
            self._appended += 1
        else:
            self._write(path, {"mark": self.history_mark, "history": self.history.to_json()})
            self._appended = 0
        self._filed = (self.history_mark, path.stat().st_size)

    def _load_history(self, mark: str | None) -> None:
        try:
            raw = self.history_path().read_bytes()
            first, *rest = raw.decode("utf-8").rstrip("\n").split("\n")
            base = json.loads(first)
            if mark is None:
                if base.get("revision") == self.revision:
                    self.history = History.from_json(base.get("history"))
                return
            history, at = History.from_json(base.get("history")), base.get("mark")
            for line in rest:
                before, after, data = json.loads(line)
                entry = Entry.from_json(data)
                if before != at or entry is None:
                    return
                history.push(entry)
                at = after
        except (OSError, ValueError, TypeError, AttributeError):
            return
        if at == mark:
            self.history, self._filed, self._appended = history, (mark, len(raw)), len(rest)

    def load(self) -> None:
        try:
            data = json.loads(self.store.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return
        if not isinstance(data, dict) or data.get("format") != FORMAT or not isinstance(data.get("items"), dict):
            return
        items = data["items"]
        meta = items.get(META)
        if not isinstance(meta, dict) or SUB + str(meta.get("main")) not in items:
            return
        try:
            self.model = Model(items, max(int(data.get("next") or 1), 1))
            self.revision = int(data.get("revision") or 0)
            self.serial = int(data.get("serial") or 0)
            self.saved = int(data.get("saved") or 0)
            self.next_serial = max(int(data.get("nextSerial") or 1), self.serial + 1, self.saved + 1)
            self.file, self.file_kind = data.get("file"), data.get("kind")
            self.file_digest = data.get("fileDigest")
            self.report = data.get("report") or self.report
            view = data.get("view")
            self.view = view if isinstance(view, dict) and {"selection", "editing", "shown"} <= set(view) else fresh_view(self.model)
            self.settle()
        except (TypeError, ValueError, KeyError):
            self.model = blank()
            self.view = fresh_view(self.model)
            return
        mark = data.get("history")
        self.history_mark = str(mark or "")
        self._load_history(None if mark is None else self.history_mark)


def document() -> Document:
    from app.doc.tabs import tabs

    return tabs().active()
