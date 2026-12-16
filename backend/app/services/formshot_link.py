"""Send to FormShot: a GLB and a GoF manifest entry in the family's shared hand-off folder, then FormShot started with it."""
from __future__ import annotations

import hashlib
import json
import logging
import os
import re
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path

from app import __version__
from app.core import settings
from app.services import formportal_paths

log = logging.getLogger("formblocks.formshot")
MANIFEST = "gof.json"
APP = "formblocks"
SYNC_DELAY = 1.5
_LOCK = threading.RLock()
_SYNC: dict = {"on": False, "timer": None, "path": None, "last": None, "error": "", "revision": None}


class LinkProblem(RuntimeError):
    pass


def gof_folder() -> Path:
    given = os.environ.get("FORMSCULPT_GOF")
    return Path(given).expanduser() if given else Path.home() / "Formsculpt" / "GoF"


def app_candidates() -> list[list[str]]:
    chosen = settings.store().get().get("formshot_path")
    found: list[list[str]] = []
    if chosen:
        found.append([chosen])
    if os.environ.get("FORMSHOT_APP"):
        found.append([os.environ["FORMSHOT_APP"]])
    portal = formportal_paths.program("formshot", ("formshot", "FormShot"))
    if portal is not None:
        found.append(["open", "-a", str(portal)] if sys.platform == "darwin" and portal.suffix == ".app" else [str(portal)])
    for name in ("formshot", "FormShot"):
        where = shutil.which(name)
        if where:
            found.append([where])
    if sys.platform == "darwin":
        for base in ("/Applications", str(Path.home() / "Applications")):
            if Path(base, "FormShot.app").is_dir():
                found.append(["open", "-a", str(Path(base, "FormShot.app"))])
    if os.name == "nt":
        for base in (os.environ.get("LOCALAPPDATA", ""), os.environ.get("ProgramFiles", "")):
            exe = Path(base, "FormShot", "FormShot.exe")
            if base and exe.is_file():
                found.append([str(exe)])
    return found


def find_app() -> list[str] | None:
    for cmd in app_candidates():
        head = cmd[0]
        if head == "open" or Path(head).is_file():
            return cmd
    return None


def safe_name(text: str) -> str:
    stem = re.sub(r"[^A-Za-z0-9._-]+", "-", text.rsplit(".", 1)[0]).strip("-")
    return stem or "model"


def entry_id(key: str) -> int:
    return int(hashlib.sha256(key.encode("utf-8")).hexdigest()[:12], 16)


def read_manifest(folder: Path) -> dict:
    path = folder / MANIFEST
    if not path.is_file():
        return {"gof": 1, "objects": []}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as err:
        raise LinkProblem("%s in %s cannot be read (%s); FormBlocks will not overwrite it." % (MANIFEST, folder, err))
    if not isinstance(data, dict):
        raise LinkProblem("%s in %s is not a JSON object; FormBlocks will not overwrite it." % (MANIFEST, folder))
    data.setdefault("objects", [])
    return data


def write_entry(folder: Path, entry: dict) -> dict:
    """Adds or replaces this model's entry, keeping every other app's entries as they are."""
    folder.mkdir(parents=True, exist_ok=True)
    data = read_manifest(folder)
    objects = [o for o in data.get("objects", []) if not (isinstance(o, dict) and o.get("file") == entry["file"])]
    objects.append(entry)
    data.update({"gof": data.get("gof") or 1, "app": APP, "version": __version__, "up_axis": "y", "objects": objects})
    target = folder / MANIFEST
    spare = target.with_name(MANIFEST + ".formblocks-tmp")
    spare.write_text(json.dumps(data, indent=2), encoding="utf-8")
    os.replace(spare, target)
    return data


def send(glb: bytes, counts: dict, name: str, key: str, revision: int, open_app: bool = True) -> dict:
    folder = gof_folder()
    file = "formblocks-%s.glb" % safe_name(name)
    folder.mkdir(parents=True, exist_ok=True)
    spare = folder / (file + ".formblocks-tmp")
    spare.write_bytes(glb)
    os.replace(spare, folder / file)
    entry = {
        "id": entry_id(key), "name": name, "file": file, "format": "glb", "target": "formshot", "app": APP,
        "revision": int(revision), "vertices": int(counts.get("vertices", 0)), "triangles": int(counts.get("triangles", 0)),
        "sent": int(time.time()), "returns": False, "units": "m", "scale": 0.0004,
    }
    write_entry(folder, entry)
    started = None
    if open_app:
        started = start_app(folder / file)
    return {"folder": str(folder), "file": str(folder / file), "entry": entry, "started": started}


def start_app(path: Path) -> dict:
    cmd = find_app()
    if cmd is None:
        return {"started": False, "why": "FormShot was not found. Install it, or set its path in Preferences; the file is waiting in the GoF folder and FormShot offers it when it starts."}
    try:
        kwargs = {"stdin": subprocess.DEVNULL, "stdout": subprocess.DEVNULL, "stderr": subprocess.DEVNULL}
        if os.name == "nt":
            kwargs["creationflags"] = getattr(subprocess, "DETACHED_PROCESS", 0) | getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)
        else:
            kwargs["start_new_session"] = True
        subprocess.Popen([*cmd, str(path)], **kwargs)
    except OSError as err:
        return {"started": False, "why": "FormShot could not be started: %s." % err}
    return {"started": True, "app": " ".join(cmd)}


def sync_state() -> dict:
    with _LOCK:
        return {"on": _SYNC["on"], "file": _SYNC["path"], "last": _SYNC["last"], "error": _SYNC["error"], "revision": _SYNC["revision"]}


def set_sync(on: bool, resend) -> dict:
    """resend() exports and sends again without starting FormShot; it is called a moment after each change while on."""
    from app.doc import events

    with _LOCK:
        _SYNC["on"] = bool(on)
        _SYNC["resend"] = resend
        if _SYNC["timer"] is not None:
            _SYNC["timer"].cancel()
            _SYNC["timer"] = None
    if on:
        events.subscribe(_changed)
    else:
        events.unsubscribe(_changed)
    return sync_state()


def _changed(message: dict) -> None:
    if message.get("type") != "doc":
        return
    with _LOCK:
        if not _SYNC["on"]:
            return
        if _SYNC["timer"] is not None:
            _SYNC["timer"].cancel()
        timer = threading.Timer(SYNC_DELAY, _resend)
        timer.daemon = True
        _SYNC["timer"] = timer
        timer.start()


def _resend() -> None:
    with _LOCK:
        work = _SYNC.get("resend")
        _SYNC["timer"] = None
    if work is None:
        return
    try:
        sent = work()
        with _LOCK:
            _SYNC.update(path=sent["file"], last=int(time.time()), error="", revision=sent["entry"]["revision"])
    except Exception as err:
        log.exception("keeping FormShot in sync failed")
        with _LOCK:
            _SYNC["error"] = str(err) or err.__class__.__name__
