import glob
import os
import threading
from pathlib import Path

from app.core import config
from app.doc.document import document

OUTPUT = "agent-output"
PATHS = {
    "model.open": ("path", "read"),
    "model.insert": ("path", "read"),
    "model.save_as": ("path", "write"),
    "model.export": ("path", "write"),
    "parts.list_save": ("path", "write"),
    "parts.favourites_export": ("path", "write"),
    "parts.favourites_import": ("path", "read"),
    "colours.favourites_export": ("path", "write"),
    "colours.favourites_import": ("path", "read"),
    "anim.preset_export": ("path", "write"),
    "anim.preset_import": ("path", "read"),
    "workspace.export": ("path", "write"),
    "workspace.import": ("path", "read"),
    "picture.save": ("path", "write"),
    "picture.steps": ("folder", "write"),
    "picture.render": ("path", "write"),
    "play.frame": ("path", "write"),
    "play.frames": ("folder", "write"),
    "manual.make": ("folder", "write"),
}
FILLS = frozenset({"play.frames", "manual.make"})
ASK_EVERY_TIME = frozenset({"formshot.send", "manual.open_in_formdesign", "manual.install_templates"})
_opened: set[Path] = set()
_lock = threading.Lock()


def output_folder() -> Path:
    folder = config.data_dir() / OUTPUT
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    try:
        os.chmod(folder, 0o700)
    except OSError:
        pass
    return folder


def _too_wide(folder: Path) -> bool:
    home = Path.home().resolve()
    return len(folder.parts) <= 2 or folder == home or folder in home.parents


def model_folder() -> Path | None:
    current = document().file
    if not current:
        return None
    folder = Path(current).expanduser().resolve().parent
    return None if _too_wide(folder) else folder


def folders() -> list[Path]:
    model = model_folder()
    return [output_folder().resolve()] + ([model] if model else [])


def _granted(folder: Path) -> bool:
    out = output_folder().resolve()
    return folder == out or out in folder.parents or folder == model_folder()


def _in_output(target: Path) -> bool:
    return output_folder().resolve() in target.parents


def _current() -> Path | None:
    current = document().file
    return Path(current).expanduser().resolve() if current else None


def _agent_opened(target: Path | None) -> bool:
    with _lock:
        return target is not None and target in _opened and not _in_output(target)


def note(name: str, params) -> None:
    if name == "model.open" and isinstance(params, dict) and isinstance(params.get("path"), str):
        with _lock:
            _opened.add(Path(params["path"].strip()).expanduser().resolve())


def _outside(target: Path, mode: str) -> str:
    return ("%s is outside the folders an agent may use, so nothing was asked and nothing changed. An agent may %s files only in %s; "
            "ask the person to open or save the model in the folder you need, or use the agent folder." % (target, mode, ", ".join(str(f) for f in folders())))


def _holds_something(folder: Path) -> bool:
    try:
        return folder.exists() and (not folder.is_dir() or any(folder.iterdir()))
    except OSError:
        return True


def _taken(name: str, target: Path, params: dict) -> str | None:
    if name in FILLS:
        if _holds_something(target):
            return "%s already holds files, and an agent never writes over a file: name a new folder in it." % target
        return None
    if name == "picture.steps":
        stem = " ".join((params.get("name") or "step").split()).strip(". ") or "step"
        if glob.glob(os.path.join(glob.escape(str(target)), glob.escape(stem) + "-*.png")):
            return "%s already holds pictures named %s-NN.png, and an agent never writes over a file: choose another name." % (target, stem)
        return None
    same = target == _current() and not _agent_opened(target)
    if target.exists() and not same:
        return "%s already exists, and an agent never writes over a file: choose a new name." % target
    if name == "model.export" and target.suffix.lower() == ".obj" and target.with_suffix(".mtl").exists():
        return "%s already exists, and an agent never writes over a file: choose a new name." % target.with_suffix(".mtl")
    return None


def refusal(name: str, params) -> str | None:
    if name == "model.save" and _agent_opened(_current()):
        return "An agent opened this model, so it may not save over the person's file: use model.save_as with a new name in a folder formblocks_folders lists."
    entry = PATHS.get(name)
    if entry is None or not isinstance(params, dict):
        return None
    field, mode = entry
    if field not in params:
        return None
    given = params[field]
    if not isinstance(given, str) or not given.strip():
        return "%s of %s must be a full path inside a folder an agent may use, or left out: %s." % (field, name, ", ".join(str(f) for f in folders()))
    target = Path(given).expanduser()
    if given != given.strip() or ".." in target.parts or not target.is_absolute():
        return "%s of %s must be a full path inside a folder an agent may use: %s." % (field, name, ", ".join(str(f) for f in folders()))
    target = target.resolve()
    if not _granted(target if field == "folder" else target.parent):
        return _outside(target, mode)
    return _taken(name, target, params) if mode == "write" else None
