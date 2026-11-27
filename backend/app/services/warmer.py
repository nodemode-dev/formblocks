from __future__ import annotations

import logging
import threading

from app.doc import events

log = logging.getLogger("formblocks.warmer")
_WAKE = threading.Event()
_STATE: dict = {"thread": None, "started": False}
_LOCK = threading.Lock()


def _warm_once() -> None:
    from app.cmd import fitting
    from app.doc.document import document
    from app.library import NoLibrary
    from app.services import connect_host, picking

    doc = document()
    try:
        with doc.lock:
            key = doc.editing
            stamp = fitting.stamp_of(doc)
            parts = {doc.model.placement(pid)["part"] for pid in doc.model.ids(key)}
            picking.boxes(doc.model, key, stamp)
            connect_host.hidden(doc.model, key, stamp)
        for part in sorted(parts):
            if _WAKE.is_set():
                return
            if doc.model.find(part) is None:
                picking.triangles(part)
    except NoLibrary:
        return


def _run() -> None:
    while True:
        _WAKE.wait()
        _WAKE.clear()
        try:
            _warm_once()
        except Exception:
            log.exception("warming the pointer's index failed")


def _heard(message: dict) -> None:
    if message.get("type") != "doc":
        return
    with _LOCK:
        if _STATE["thread"] is None:
            thread = threading.Thread(target=_run, name="formblocks-warmer", daemon=True)
            _STATE["thread"] = thread
            thread.start()
    _WAKE.set()


def start() -> None:
    with _LOCK:
        if _STATE["started"]:
            return
        _STATE["started"] = True
    events.subscribe(_heard)
    _heard({"type": "doc"})
