import logging
import os
import threading
import time
from pathlib import Path

from app.core import config, settings
from app.library import LibraryService, NoLibrary, library_card
from app.library.locate import check_folder_or_inner

log = logging.getLogger("formblocks.library")
_LOCK = threading.RLock()
_HELD: dict = {"key": None, "service": None, "size": None}
_WARM: dict = {"thread": None}
PROGRESS_EVERY = 0.25


class UseError(ValueError):
    pass


def publish(message: dict) -> None:
    try:
        from app.routers.live import hub
    except Exception:
        return
    hub.publish(message)


def _key(folder: Path) -> str:
    return os.path.normcase(str(folder.resolve()))


def service() -> LibraryService:
    data = config.data_dir()
    key = _key(data)
    with _LOCK:
        if _HELD["key"] != key:
            values = settings.store().get()
            _HELD.update(key=key, service=LibraryService(data, folder=values["library_folder"], quality=values["quality"]), size=None)
        return _HELD["service"]


def require() -> LibraryService:
    held = service()
    held.require()
    return held


def known_size() -> int | None:
    if _HELD["size"]:
        return _HELD["size"]
    manifest = service().manifest()
    return manifest.bytes if manifest else None


def card(ask_server: bool = False) -> dict:
    if not ask_server:
        return library_card(known_size())
    shown = service().card(True)
    if shown.get("size"):
        _HELD["size"] = shown["size"]
    return shown


def status(ask_server: bool = False) -> dict:
    held = service()
    base = held.status()
    if base["installed"] and not base["index_ready"]:
        warm()
    shown = card(ask_server)
    return {
        "found": base["installed"],
        "folder": base["folder"],
        "source": base["source"],
        "update": base["update"],
        "quality": base["quality"],
        "index_ready": base["index_ready"],
        "indexing": base["indexing"],
        "parts": base["parts"],
        "check": base["check"],
        "tried": base["tried"],
        "manifest": base["manifest"],
        "card": shown,
        "consent": shown["consent"],
        "attribution": shown["attribution"],
    }


def _throttled(stage: str):
    last = {"at": 0.0}

    def report(done: int, total: int | None) -> None:
        now = time.monotonic()
        if now - last["at"] < PROGRESS_EVERY and done != total:
            return
        last["at"] = now
        publish({"type": "library", "stage": stage, "done": done, "total": total})

    return report


def _warm_run(held: LibraryService) -> None:
    try:
        index = held.index(progress=_throttled("index"))
        publish({"type": "library", "stage": "ready", "update": index.release or "unknown", "parts": len(index.listed())})
    except NoLibrary:
        pass
    except Exception:
        log.exception("building the parts index failed")
        publish({"type": "library", "stage": "index_failed"})


def warm() -> bool:
    held = service()
    if held.library() is None:
        return False
    with _LOCK:
        running = _WARM["thread"]
        if running is not None and running.is_alive():
            return True
        thread = threading.Thread(target=_warm_run, args=(held,), name="formblocks-index", daemon=True)
        _WARM["thread"] = thread
        thread.start()
        return True


def use(folder: str | None) -> dict:
    held = service()
    if folder is None or folder == "":
        with _LOCK:
            held.folder_setting = None
            held.locate()
        settings.store().update({"library_folder": None})
    else:
        target = Path(folder).expanduser()
        if not target.is_dir():
            raise UseError(f"{target} is not a folder on this computer.")
        check = check_folder_or_inner(target)
        if not check.complete:
            raise UseError(f"{target} is not an LDraw parts library: it lacks {', '.join(check.missing)}.")
        held.locate(check.root)
        settings.store().update({"library_folder": str(check.root)})
    publish({"type": "library", "stage": "located"})
    warm()
    return status()


def apply_settings(values: dict) -> None:
    held = service()
    if values["quality"] != held.quality.value:
        held.set_quality(values["quality"])
