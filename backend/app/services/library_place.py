import json
import logging
import os
import shutil
import threading
import time
from pathlib import Path

from app.core import config

log = logging.getLogger("formblocks.library")
FOLDERS = ("library", "my-parts", "shadow")
PLACE_FILE = "library-place.json"
PLACES = ("app", "documents")
DOCUMENTS_ENV = "FORMBLOCKS_DOCUMENTS_DIR"
ACCESS_ENV = "FORMBLOCKS_FILES_ACCESS"
HOME_ENV = "FORMBLOCKS_LIBRARY_HOME"
SPARE_BYTES = 64 * 1024 * 1024
PROGRESS_EVERY = 0.25
_LOCK = threading.RLock()
_JOB: dict = {"running": False, "to": "", "done": 0, "total": 0, "skipped": 0, "outcome": "", "error": "", "finished": None}


class PlaceError(ValueError):
    pass


class Busy(RuntimeError):
    pass


def publish(message: dict) -> None:
    try:
        from app.routers.live import hub
    except Exception:
        return
    hub.publish(message)


def documents() -> Path | None:
    raw = os.environ.get(DOCUMENTS_ENV, "").strip()
    return Path(raw) if raw and config.is_android() else None


def _record_path(data: Path) -> Path:
    return Path(data) / PLACE_FILE


def _record(data: Path) -> dict:
    try:
        held = json.loads(_record_path(data).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {"place": "app", "left": None}
    place = held.get("place") if held.get("place") in PLACES else "app"
    left = held.get("left") if isinstance(held.get("left"), str) else None
    return {"place": place, "left": left}


def _keep(data: Path, record: dict) -> None:
    path = _record_path(data)
    tmp = path.with_suffix(".json.part")
    tmp.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, path)


def choose(data: Path, docs: str, access: bool) -> Path:
    """Run by the Android entry before the engine loads: the library home for this whole run. Documents only when it is
    the person's choice and Android has given FormBlocks All files access; otherwise the private data folder."""
    os.environ[DOCUMENTS_ENV] = docs
    os.environ[ACCESS_ENV] = "1" if access else "0"
    record = _record(data)
    if docs and access and record["place"] == "documents":
        home = Path(docs)
        try:
            home.mkdir(parents=True, exist_ok=True)
        except OSError:
            log.exception("Documents/FormBlocks cannot be made; the library stays in the app's own folder")
            os.environ.pop(HOME_ENV, None)
            return Path(data)
        os.environ[HOME_ENV] = str(home)
        _settle(Path(data), home, record)
        return home
    os.environ.pop(HOME_ENV, None)
    return Path(data)


def _settle(data: Path, home: Path, record: dict) -> None:
    left = record.get("left")
    if not left or Path(left) != data or home == data:
        return
    for name in FOLDERS:
        shutil.rmtree(data / name, ignore_errors=True)
    _keep(data, {"place": record["place"], "left": None})


def _in_use() -> str:
    return "documents" if os.environ.get(HOME_ENV) else "app"


def job() -> dict:
    with _LOCK:
        return dict(_JOB)


def busy() -> bool:
    with _LOCK:
        return bool(_JOB["running"])


def status() -> dict:
    data = config.data_dir()
    docs = documents()
    chosen = _record(data)["place"]
    return {
        "available": docs is not None,
        "chosen": chosen,
        "in_use": _in_use(),
        "folder": str(config.library_dir()),
        "documents": str(docs) if docs else "",
        "access_at_start": os.environ.get(ACCESS_ENV) == "1",
        "job": job(),
    }


def _files(source: Path) -> list[tuple[Path, int]]:
    found: list[tuple[Path, int]] = []
    for name in FOLDERS:
        top = source / name
        if not top.is_dir():
            continue
        for here, _dirs, names in os.walk(top):
            for item in names:
                path = Path(here) / item
                try:
                    found.append((path, path.stat().st_size))
                except OSError:
                    found.append((path, 0))
    return found


def _copy_run(source: Path, target: Path, place: str, files: list[tuple[Path, int]]) -> None:
    outcome, error, skipped = "done", "", 0
    shown = 0.0
    try:
        for done, (path, _size) in enumerate(files, 1):
            out = target / path.relative_to(source)
            try:
                out.parent.mkdir(parents=True, exist_ok=True)
                tmp = out.with_name(out.name + ".moving")
                shutil.copyfile(path, tmp)
                os.replace(tmp, out)
            except PermissionError:
                skipped += 1
            now = time.monotonic()
            if now - shown >= PROGRESS_EVERY or done == len(files):
                shown = now
                with _LOCK:
                    _JOB.update(done=done, skipped=skipped)
                publish({"type": "library-place", "stage": "copy", "done": done, "total": len(files)})
        data = config.data_dir()
        _keep(data, {"place": place, "left": str(source) if source == data and place == "documents" and not skipped else None})
    except OSError as exc:
        log.exception("copying the library to %s failed", target)
        outcome, error = "failed", str(exc) or exc.__class__.__name__
    with _LOCK:
        _JOB.update(running=False, outcome=outcome, error=error, skipped=skipped, finished=time.time())
    publish({"type": "library-place", "stage": "done", "outcome": outcome, "error": error})


def move(place: str, access: bool) -> dict:
    """The person's choice in Preferences, on Android only: copy the library, their own parts and the shadow library
    from the folder in use to the chosen one, and remember the choice for the next start. The folder in use is never
    changed while the engine runs."""
    if place not in PLACES:
        raise PlaceError(f"{place} is not a place for the library: use app or documents.")
    docs = documents()
    if docs is None:
        raise PlaceError("The library can be kept in Documents only in FormBlocks for Android.")
    if place == "documents" and not access:
        raise PlaceError("Android has not given FormBlocks All files access, so the library stays in the app's own folder.")
    from app.services import library_host, shadow_host

    if library_host.job().get("running") or shadow_host.job().get("running"):
        raise Busy("A library fetch is running; wait for it to finish first.")
    data = config.data_dir()
    source = config.library_dir()
    target = docs if place == "documents" else data
    with _LOCK:
        if _JOB["running"]:
            raise Busy("The library is already being copied.")
        if Path(target) == Path(source):
            _keep(data, {"place": place, "left": None})
            return status()
        files = _files(Path(source))
        need = sum(size for _path, size in files)
        try:
            Path(target).mkdir(parents=True, exist_ok=True)
            free = shutil.disk_usage(target).free
        except OSError as exc:
            raise PlaceError(f"{target} cannot be used: {exc}.") from exc
        if need + SPARE_BYTES > free:
            raise PlaceError(f"There is not enough free space for the library in {target}: it needs {need // (1024 * 1024) + 1} MB.")
        _JOB.update(running=True, to=place, done=0, total=len(files), skipped=0, outcome="", error="", finished=None)
    threading.Thread(target=_copy_run, args=(Path(source), Path(target), place, files), name="formblocks-library-place", daemon=True).start()
    return status()
