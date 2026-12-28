import logging
import os
import threading
import time
from pathlib import Path

from app.core import config, settings
from app.library import Cancelled, FetchConsent, FetchError, LibraryService, NoLibrary, library_card
from app.library.fetch import require_consent, restore_old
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
    data = config.library_dir()
    key = _key(data)
    with _LOCK:
        if _HELD["key"] != key:
            values = settings.store().get()
            restore_old(data)
            _HELD.update(key=key, service=LibraryService(data, folder=values["library_folder"], quality=values["quality"], cache_dir=config.data_dir()), size=None)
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
        "fetch": job(),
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


def update_name() -> str | None:
    held = service()
    try:
        if held.library() is None:
            return None
        manifest = held.manifest()
        found = held.library()
        if manifest is not None and found is not None and Path(manifest.folder) == found.root and manifest.release:
            return manifest.release
        return held.index().release or None
    except NoLibrary:
        return None


class Busy(RuntimeError):
    pass


_JOB: dict = {"running": False, "stage": "", "done": 0, "total": None, "outcome": "", "error": "", "started": None, "finished": None}
_CANCEL = threading.Event()
_TICK = {"at": 0.0}


def job() -> dict:
    with _LOCK:
        return dict(_JOB)


def _stage(name: str, done: int, total: int | None) -> None:
    with _LOCK:
        changed = name != _JOB["stage"]
        _JOB.update(stage=name, done=done, total=total)
    now = time.monotonic()
    if not changed and now - _TICK["at"] < PROGRESS_EVERY and done != total:
        return
    _TICK["at"] = now
    publish({"type": "library", "stage": "fetch", "step": name, "done": done, "total": total})


def _fetch_run(held: LibraryService, consent: FetchConsent) -> None:
    outcome, error = "done", ""
    try:
        held.fetch(consent, progress=_stage, cancel=_CANCEL)
        settings.store().update({"library_folder": None})
    except Cancelled:
        outcome = "cancelled"
    except FetchError as exc:
        outcome, error = "failed", str(exc)
    except Exception as exc:
        log.exception("fetching the library failed")
        outcome, error = "failed", str(exc) or exc.__class__.__name__
    with _LOCK:
        _JOB.update(running=False, outcome=outcome, error=error, finished=time.time())
    publish({"type": "library", "stage": "fetched", "outcome": outcome, "error": error})
    if outcome == "done":
        warm()


def fetch(consent: FetchConsent | None, wait: bool = False) -> dict:
    require_consent(consent)
    held = service()
    with _LOCK:
        if _JOB["running"]:
            raise Busy("A fetch of the library is already running.")
        _JOB.update(running=True, stage="start", done=0, total=None, outcome="", error="", started=time.time(), finished=None)
        _CANCEL.clear()
    publish({"type": "library", "stage": "fetch", "step": "start", "done": 0, "total": None})
    if wait:
        _fetch_run(held, consent)
    else:
        threading.Thread(target=_fetch_run, args=(held, consent), name="formblocks-fetch", daemon=True).start()
    return job()


def cancel() -> dict:
    with _LOCK:
        running = _JOB["running"]
    if running:
        _CANCEL.set()
    return {"cancelling": running, "fetch": job()}


def check_update() -> dict:
    held = service()
    answer = held.check_update()
    base = held.status()
    answer["in_use"] = {"folder": base["folder"], "source": base["source"], "update": base["update"]}
    size = (answer.get("server") or {}).get("size")
    if size:
        _HELD["size"] = size
    answer["card"] = card()
    return answer


def apply_settings(values: dict) -> None:
    held = service()
    if values["quality"] != held.quality.value:
        held.set_quality(values["quality"])
