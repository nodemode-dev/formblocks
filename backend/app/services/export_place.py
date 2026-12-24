import threading
from pathlib import Path

from app.core import config

FOLDER = "Exports"
NAME_MAX = 120
_LOCK = threading.Lock()
_TAKEN: set[str] = set()


class ExportPlaceError(ValueError):
    pass


def home() -> Path | None:
    docs = config.documents_dir()
    return docs / FOLDER if docs else None


def shown(path: Path) -> str:
    docs = config.documents_dir()
    label = "Documents/FormBlocks" if config.is_android() else config.APP_NAME
    return "/".join([label, *path.relative_to(docs).parts]) if docs else str(path)


def _clean(name: str) -> str:
    kept = "".join("_" if c in '/\\:*?"<>|' or ord(c) < 32 else c for c in name).strip(" .")
    if len(kept) > NAME_MAX:
        stem, dot, ending = kept.rpartition(".")
        kept = f"{stem[: NAME_MAX - len(ending) - 1]}.{ending}" if dot and len(ending) < 12 else kept[:NAME_MAX]
    return kept or config.APP_NAME


def fresh(name: str, folder: bool = False) -> dict:
    """A path nothing uses yet for one export in the person's Exports folder, on a phone or tablet only."""
    base = home()
    if base is None:
        raise ExportPlaceError("Exports are kept in one folder only in FormBlocks for Android, iPhone and iPad.")
    kept = _clean(name)
    stem, dot, ending = ("", "", "") if folder else kept.rpartition(".")
    stem = stem or kept
    ending = f".{ending}" if dot and stem != kept else ""
    with _LOCK:
        try:
            base.mkdir(parents=True, exist_ok=True)
            target, n = base / kept, 2
            while str(target) in _TAKEN or target.exists():
                target, n = base / f"{stem} ({n}){ending}", n + 1
            if folder:
                target.mkdir()
        except OSError as exc:
            raise ExportPlaceError(f"FormBlocks cannot write in {shown(base)}: {exc.strerror or exc}.") from exc
        _TAKEN.add(str(target))
    return {"path": str(target), "name": target.name, "folder": shown(target.parent), "shown": shown(target)}
