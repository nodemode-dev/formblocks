from __future__ import annotations

import json
import os
import shutil
import threading
from pathlib import Path

from app.core import config

INDEX_NAME = "open-tabs.json"
FOLDER = "tabs"
MAX_TABS = 24
FIRST = "1"


class TabProblem(ValueError):
    pass


class Tabs:
    def __init__(self, data: Path, file_name: str) -> None:
        self.data = data
        self.file_name = file_name
        self.lock = threading.RLock()
        self.docs: dict = {}
        self.order: list[str] = [FIRST]
        self.active_id = FIRST
        self.next_id = 2
        self._read()

    def _index(self) -> Path:
        return self.data / INDEX_NAME

    def _read(self) -> None:
        try:
            raw = json.loads(self._index().read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return
        order = [str(t) for t in raw.get("order", []) if isinstance(t, (str, int))]
        if not order:
            return
        self.order = order[:MAX_TABS]
        active = str(raw.get("active", self.order[0]))
        self.active_id = active if active in self.order else self.order[0]
        numbers = [int(t) for t in self.order if t.isdigit()]
        self.next_id = max([int(raw.get("next", 2))] + [n + 1 for n in numbers])

    def _write(self) -> None:
        self.data.mkdir(parents=True, exist_ok=True)
        path = self._index()
        part = path.with_name(path.name + f".part-{os.getpid()}")
        part.write_text(json.dumps({"order": self.order, "active": self.active_id, "next": self.next_id}) + "\n", encoding="utf-8")
        os.replace(part, path)

    def store_of(self, tab: str) -> Path:
        if tab == FIRST:
            return self.data / self.file_name
        return self.data / FOLDER / tab / self.file_name

    def get(self, tab: str):
        from app.doc.document import Document

        with self.lock:
            if tab not in self.order:
                raise TabProblem("There is no open model with the id %s; tabs.list names them." % tab)
            if tab not in self.docs:
                self.docs[tab] = Document(self.store_of(tab), tab)
            return self.docs[tab]

    def active(self):
        with self.lock:
            return self.get(self.active_id)

    def open_new(self):
        with self.lock:
            if len(self.order) >= MAX_TABS:
                raise TabProblem("At most %d models can be open at once; close one first." % MAX_TABS)
            tab = str(self.next_id)
            self.next_id += 1
            store = self.store_of(tab)
            if store.parent.exists():
                shutil.rmtree(store.parent, ignore_errors=True)
            at = self.order.index(self.active_id) + 1
            self.order.insert(at, tab)
            self.active_id = tab
            self._write()
            return self.get(tab)

    def switch(self, tab: str):
        with self.lock:
            doc = self.get(tab)
            if self.active_id != tab:
                self.active_id = tab
                self._write()
            return doc

    def close(self, tab: str):
        with self.lock:
            doc = self.get(tab)
            at = self.order.index(tab)
            self.order.remove(tab)
            self.docs.pop(tab, None)
            store = self.store_of(tab)
            if tab == FIRST:
                for path in (store, doc.history_path()):
                    path.unlink(missing_ok=True)
            else:
                shutil.rmtree(store.parent, ignore_errors=True)
            if not self.order:
                fresh = str(self.next_id)
                self.next_id += 1
                self.order.append(fresh)
            if self.active_id == tab:
                self.active_id = self.order[min(at, len(self.order) - 1)]
            self._write()
            return self.get(self.active_id)

    def listing(self) -> list[dict]:
        with self.lock:
            out = []
            for tab in self.order:
                doc = self.get(tab)
                with doc.lock:
                    out.append({
                        "id": tab,
                        "name": Path(doc.file).name if doc.file else None,
                        "path": doc.file,
                        "dirty": doc.dirty,
                        "parts": len(doc.model.all_ids()),
                        "active": tab == self.active_id,
                    })
            return out


_tabs: dict = {"value": None}
_tabs_lock = threading.Lock()


def tabs() -> Tabs:
    from app.doc.document import FILE_NAME

    with _tabs_lock:
        if _tabs["value"] is None:
            _tabs["value"] = Tabs(config.data_dir(), FILE_NAME)
        return _tabs["value"]
