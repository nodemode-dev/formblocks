from app.cmd import registry
from app.cmd.fitting import NO_LIBRARY
from app.cmd.registry import CommandError
from app.core import settings
from app.doc.document import document
from app.doc.files import FileProblem
from app.library import NoLibrary


def run(name: str, params=None) -> dict:
    entry = registry.resolve(name)
    if entry is None:
        raise LookupError("There is no command %s. The catalogue lists every command." % name)
    clean = entry.clean(params)
    doc = document()
    settled = settings.store().serial
    label = None
    try:
        if entry.kind == "view":
            result = doc.look(lambda d: entry.run(d, **clean))
        elif entry.kind in ("read", "file", "setting"):
            with doc.lock:
                result = entry.run(doc, **clean)
        else:
            result, label = doc.change(entry.title, lambda d: entry.run(d, **clean))
    except FileProblem as err:
        raise CommandError(str(err)) from None
    except NoLibrary:
        raise CommandError(NO_LIBRARY) from None
    shown = document()
    out = {"ok": True, "command": entry.name, "result": result, "revision": shown.revision, "tab": shown.tab}
    if settings.store().serial != settled:
        out["settings"] = True
    if label:
        out["undo"] = label
    return out


def undo(steps: int = 1) -> dict:
    doc = document()
    return doc.undo(steps) | {"tab": doc.tab}


def redo(steps: int = 1) -> dict:
    doc = document()
    return doc.redo(steps) | {"tab": doc.tab}


__all__ = ["CommandError", "redo", "run", "undo"]
