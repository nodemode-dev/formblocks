import logging
import os
import shutil
import threading
import time
import zipfile
import zlib
from pathlib import Path

from app.connect.shadow import FOLDERS, ShadowLibrary
from app.core import config, settings
from app.library.download import Cancelled, FetchError, download
from app.library.unpack import unpack

log = logging.getLogger("formblocks.shadow")
ADDRESS = "https://github.com/RolandMelkert/LDCadShadowLibrary/archive/HEAD.zip"
LICENCE = "CC BY-SA 4.0"
LICENCE_URL = "https://creativecommons.org/licenses/by-sa/4.0/"
FETCHED = ("shadow", "library")
ARCHIVE = ("shadow", "download", "shadow.zip")
SEARCH_DEPTH = 4
CARD = {
    "address": ADDRESS,
    "licence": LICENCE,
    "licence_urls": [LICENCE_URL],
    "what": (
        "An optional, community-made library of connection data for LDraw parts. When it is installed and a "
        "model uses a part it covers, FormBlocks reads that part's snap data to add pins, pin holes, axles, axle "
        "holes, bars and clips it would otherwise miss. Nothing changes for parts it does not cover, and nothing "
        "is read until you install it."
    ),
    "caution": (
        "It is made and kept by a third party, not by FormBlocks. It may lag behind the parts library, may or may "
        "not be maintained, and a change on its side may break or change how parts connect. That is on its "
        "maintainers, not on FormBlocks, and FormBlocks gives no warranty for it. Remove it at any time to go back "
        "to FormBlocks' own connections."
    ),
    "consent": (
        "FormBlocks will download the shadow library from the address shown and keep it on this computer. "
        "It is licensed by its authors under CC BY-SA 4.0; FormBlocks reads it and does not change or pass it on. "
        "FormBlocks fetches nothing else."
    ),
    "attribution": "Connection data: the shadow library by its authors, licensed CC BY-SA 4.0, used unchanged when installed.",
}
_LOCK = threading.RLock()
_HELD: dict = {"folder": None, "library": None}
_JOB: dict = {"running": False, "stage": "", "done": 0, "total": None, "outcome": "", "error": "", "started": None, "finished": None}
_CANCEL = threading.Event()


class UseError(ValueError):
    pass


class ConsentRequired(ValueError):
    pass


class Busy(RuntimeError):
    pass


def publish(message: dict) -> None:
    try:
        from app.routers.live import hub
    except Exception:
        return
    hub.publish(message)


def fetched_folder() -> Path:
    return Path(config.library_dir()).joinpath(*FETCHED)


def find_root(folder: Path) -> Path | None:
    layer = [Path(folder)]
    for _ in range(SEARCH_DEPTH + 1):
        nxt = []
        for here in layer:
            if any((here / name).is_dir() for name in FOLDERS) and any(_has_dat(here / name) for name in FOLDERS):
                return here
            try:
                nxt.extend(sorted(p for p in here.iterdir() if p.is_dir() and not p.name.startswith(".")))
            except OSError:
                continue
        layer = nxt
    return None


def _has_dat(folder: Path) -> bool:
    if not folder.is_dir():
        return False
    for _here, _dirs, names in os.walk(folder):
        if any(n.lower().endswith(".dat") for n in names):
            return True
    return False


def folder() -> Path | None:
    chosen = settings.store().get().get("shadow_folder")
    if chosen:
        return Path(chosen)
    root = fetched_folder()
    return find_root(root) if root.is_dir() else None


def active() -> ShadowLibrary | None:
    where = folder()
    with _LOCK:
        if where is None or not where.is_dir():
            _HELD.update(folder=None, library=None)
            return None
        if _HELD["folder"] != str(where) or _HELD["library"] is None:
            _HELD.update(folder=str(where), library=ShadowLibrary(where))
        return _HELD["library"]


def _apply() -> None:
    from app.services import connect_host

    connect_host.service().use_shadow(active())


def job() -> dict:
    with _LOCK:
        return dict(_JOB)


def status() -> dict:
    held = active()
    chosen = settings.store().get().get("shadow_folder")
    return {
        "installed": held is not None,
        "folder": str(held.root) if held is not None else None,
        "source": None if held is None else ("folder" if chosen else "fetched"),
        "files": len(held) if held is not None else 0,
        "fetch": job(),
        "card": CARD,
    }


def use(path: str | None) -> dict:
    if not path:
        settings.store().update({"shadow_folder": None})
    else:
        target = Path(path).expanduser()
        if not target.is_dir():
            raise UseError(f"{target} is not a folder on this computer.")
        root = find_root(target)
        if root is None:
            raise UseError(f"{target} holds no shadow library: no parts or p folder with .dat files was found in it.")
        settings.store().update({"shadow_folder": str(root)})
    _apply()
    publish({"type": "shadow", "stage": "located"})
    return status()


def remove() -> dict:
    settings.store().update({"shadow_folder": None})
    with _LOCK:
        if _JOB["running"]:
            raise Busy("A fetch of the shadow library is running; cancel it first.")
    shutil.rmtree(fetched_folder().parent, ignore_errors=True)
    _apply()
    publish({"type": "shadow", "stage": "removed"})
    return status()


def _install(archive: Path, **how) -> bool:
    """Unpacks beside the library in use and takes its place only when the whole of it is there; False for a zip that
    holds no shadow library."""
    target = fetched_folder()
    staging, old = target.with_name("staging"), target.with_name("previous")
    _restore_previous()
    for left in (staging, old):
        shutil.rmtree(left, ignore_errors=True)
    try:
        unpack(archive, staging, strip_top=None, **how)
        if find_root(staging) is None:
            return False
        if target.exists():
            target.rename(old)
        try:
            staging.rename(target)
        except OSError:
            if old.exists():
                old.rename(target)
            raise
        with _LOCK:
            _HELD.update(folder=None, library=None)
        return True
    finally:
        shutil.rmtree(staging, ignore_errors=True)
        # With nothing at the target, the previous folder is the only copy.
        if target.exists():
            shutil.rmtree(old, ignore_errors=True)


def _restore_previous() -> None:
    target = fetched_folder()
    old = target.with_name("previous")
    if old.is_dir() and not target.exists():
        try:
            old.rename(target)
        except OSError:
            pass


def add_archive(data: bytes) -> dict:
    """A zip of the shadow library the person picked (on Android a folder cannot be chosen): unpacked where a fetch
    puts it, and used in place of any folder chosen before."""
    with _LOCK:
        if _JOB["running"]:
            raise Busy("A fetch of the shadow library is running; cancel it first.")
    archive = Path(config.library_dir()).joinpath(*ARCHIVE)
    archive.parent.mkdir(parents=True, exist_ok=True)
    archive.write_bytes(data)
    try:
        if not _install(archive):
            raise UseError("The zip holds no shadow library: no parts or p folder with .dat files was found in it.")
    except (FetchError, OSError, EOFError, RuntimeError, NotImplementedError, zlib.error, zipfile.BadZipFile) as exc:
        raise UseError(f"The zip cannot be used: {exc}.") from exc
    finally:
        archive.unlink(missing_ok=True)
    settings.store().update({"shadow_folder": None})
    _apply()
    publish({"type": "shadow", "stage": "located"})
    return status()


def require_consent(address: str | None, licence: str | None) -> None:
    if address != ADDRESS:
        raise ConsentRequired(f"the consent names {address!r}, not {ADDRESS!r}")
    if licence != LICENCE:
        raise ConsentRequired(f"the consent names the licence {licence!r}, not {LICENCE!r}")


def _stage(name: str):
    def report(done: int, total: int | None) -> None:
        with _LOCK:
            _JOB.update(stage=name, done=done, total=total)
        publish({"type": "shadow", "stage": "fetch", "step": name, "done": done, "total": total})

    return report


def _fetch_run() -> None:
    outcome, error = "done", ""
    data = Path(config.library_dir())
    archive = data.joinpath(*ARCHIVE)
    try:
        download(ADDRESS, archive, progress=_stage("download"), cancel=_CANCEL)
        if not _install(archive, progress=_stage("unpack"), cancel=_CANCEL):
            raise FetchError("the download holds no parts or p folder with .dat files")
        settings.store().update({"shadow_folder": None})
        archive.unlink(missing_ok=True)
    except Cancelled:
        outcome = "cancelled"
    except FetchError as exc:
        outcome, error = "failed", str(exc)
    except Exception as exc:
        log.exception("fetching the shadow library failed")
        outcome, error = "failed", str(exc) or exc.__class__.__name__
    with _LOCK:
        _JOB.update(running=False, outcome=outcome, error=error, finished=time.time())
    if outcome == "done":
        _apply()
    publish({"type": "shadow", "stage": "fetched", "outcome": outcome, "error": error})


def fetch(address: str | None, licence: str | None) -> dict:
    require_consent(address, licence)
    with _LOCK:
        if _JOB["running"]:
            raise Busy("A fetch of the shadow library is already running.")
        _JOB.update(running=True, stage="start", done=0, total=None, outcome="", error="", started=time.time(), finished=None)
        _CANCEL.clear()
    threading.Thread(target=_fetch_run, name="formblocks-shadow-fetch", daemon=True).start()
    return job()


def cancel() -> dict:
    with _LOCK:
        running = _JOB["running"]
    if running:
        _CANCEL.set()
    return {"cancelling": running, "fetch": job()}
