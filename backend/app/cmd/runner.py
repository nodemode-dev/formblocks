from app.cmd import registry
from app.cmd.registry import CommandError
from app.doc.document import document
from app.doc.files import FileProblem


def run(name: str, params=None) -> dict:
    entry = registry.resolve(name)
    if entry is None:
        raise LookupError("There is no command %s. The catalogue lists every command." % name)
    clean = entry.clean(params)
    doc = document()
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
    out = {"ok": True, "command": entry.name, "result": result, "revision": doc.revision}
    if label:
        out["undo"] = label
    return out


def undo(steps: int = 1) -> dict:
    return document().undo(steps)


def redo(steps: int = 1) -> dict:
    return document().redo(steps)


__all__ = ["CommandError", "redo", "run", "undo"]
