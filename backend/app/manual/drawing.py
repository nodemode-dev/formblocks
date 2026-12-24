from __future__ import annotations

import hashlib
import json
import os
import threading
from pathlib import Path

from app.core import config
from app.doc import events
from app.services.picture import PictureProblem, broker

FOLDER = "manual_cache"
KEEP_BYTES = 400 * 1024 * 1024
KEEP_AFTER = 300 * 1024 * 1024
SIDE_MIN = 16
SIDE_MAX = 4096
PART_SIDE = 320
VERSION = 1


def folder() -> Path:
    where = config.data_dir() / FOLDER
    where.mkdir(parents=True, exist_ok=True)
    return where


def file_of(pid: str) -> Path | None:
    if not pid or not all(c in "0123456789abcdef" for c in pid) or len(pid) != 24:
        return None
    return folder() / ("%s.png" % pid)


def key_of(*values) -> str:
    return hashlib.sha256(json.dumps([VERSION, *values], sort_keys=True, separators=(",", ":"), default=str).encode("utf-8")).hexdigest()[:24]


def ready(pid: str) -> bool:
    path = file_of(pid)
    return path is not None and path.is_file()


def _keep(pid: str, data: bytes) -> Path:
    path = file_of(pid)
    part = path.with_name("%s.%d.part" % (path.name, threading.get_ident()))
    part.write_bytes(data)
    os.replace(part, path)
    return path


def tidy() -> None:
    found = []
    for path in folder().glob("*.png"):
        try:
            stat = path.stat()
            found.append((stat.st_mtime, stat.st_size, path))
        except OSError:
            continue
    total = sum(f[1] for f in found)
    if total <= KEEP_BYTES:
        return
    for _when, size, path in sorted(found):
        if total <= KEEP_AFTER:
            break
        try:
            path.unlink()
            total -= size
        except OSError:
            pass


def draw(pid: str, job: dict, revision: int) -> Path:
    path = file_of(pid)
    if path.is_file():
        try:
            os.utime(path)
        except OSError:
            pass
        return path
    return _keep(pid, broker.ask(job | {"revision": revision}))


class Queue:
    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.wake = threading.Condition(self.lock)
        self.job = 0
        self.todo: list[tuple[str, dict]] = []
        self.total = 0
        self.done = 0
        self.fresh = lambda: True
        self.revision = 0
        self.thread: threading.Thread | None = None
        self.error: str | None = None

    def start(self, todo: list[tuple[str, dict]], revision: int, fresh) -> int:
        with self.lock:
            self.job += 1
            self.todo, self.total, self.done = list(todo), len(todo), 0
            self.revision, self.fresh, self.error = revision, fresh, None
            if todo and (self.thread is None or not self.thread.is_alive()):
                self.thread = threading.Thread(target=self._run, name="manual-preview", daemon=True)
                self.thread.start()
            self.wake.notify_all()
            return self.job

    def cancel(self, job: int | None = None) -> bool:
        with self.lock:
            if job is not None and job != self.job or not self.todo:
                return False
            self.todo = []
            self.wake.notify_all()
            events.to_windows({"type": "manual", "job": self.job, "ready": [], "done": self.done, "of": self.total, "finished": True, "cancelled": True})
            return True

    def wait(self, job: int, seconds: float) -> bool:
        with self.lock:
            return self.wake.wait_for(lambda: self.job != job or self.done >= self.total or self.error is not None, seconds)

    def _run(self) -> None:
        while True:
            with self.lock:
                if not self.todo:
                    self.thread = None
                    self.wake.notify_all()
                    return
                job, (pid, spec), revision, fresh = self.job, self.todo.pop(0), self.revision, self.fresh
            error = None
            try:
                if not fresh():
                    raise PictureProblem("The model changed; ask for the preview again.")
                path = file_of(pid)
                if not path.is_file():
                    data = broker.ask(spec | {"revision": revision})
                    if not fresh():
                        raise PictureProblem("The model changed; ask for the preview again.")
                    _keep(pid, data)
            except (PictureProblem, OSError) as err:
                error = str(err)
            with self.lock:
                if job != self.job:
                    continue
                self.done += 1
                stop = error is not None and not (broker.window_open() and fresh())
                if stop:
                    self.error, self.todo = error, []
                over = not self.todo
                told = {"type": "manual", "job": job, "ready": [] if error else [pid], "failed": [pid] if error else [], "done": self.done, "of": self.total, "finished": over}
                if error:
                    told["error"] = error
                self.wake.notify_all()
            events.to_windows(told)
            if over:
                try:
                    tidy()
                except OSError:
                    pass


queue = Queue()
