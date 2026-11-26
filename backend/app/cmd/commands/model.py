from app.cmd import args
from app.cmd.registry import CommandError, Param, command
from app.doc import convert, files, views

PATH = 4096
DISCARD = Param("discard", "boolean", "Drop unsaved changes to the open model; without it a model with unsaved changes is kept and the command refused.", False)


def _guard(doc, discard: bool | None) -> None:
    if doc.dirty and not discard:
        raise CommandError("discard: the open model has unsaved changes; save it first, or pass discard true to drop them.")


def _summary(doc) -> dict:
    m = doc.model
    return {
        "path": doc.file,
        "kind": doc.file_kind,
        "main": m.name_of(m.main),
        "placements": len(m.all_ids()),
        "submodels": len(m.keys()),
        "steps": m.step_count(m.main),
        "dirty": doc.dirty,
    }


@command("model.new", "New Model", "Start a new model named Untitled with one empty step, and a new history.", params=(DISCARD,), kind="file")
def new(doc, discard: bool | None = None) -> dict:
    _guard(doc, discard)
    doc.replace(files.blank(), None, None, {"issues": [], "encoding": "utf-8"})
    return _summary(doc)


@command(
    "model.open",
    "Open",
    "Open a .fblk, .ldr, .mpd or .dat file by its full path; a library part file opens as a new model holding one placement of the part.",
    params=(Param("path", "string", "The file's full path.", True, PATH), DISCARD),
    kind="file",
)
def open_model(doc, path: str, discard: bool | None = None) -> dict:
    _guard(doc, discard)
    target = files.resolve(path)
    model, info = files.read(target)
    is_part = "part" in info
    report = {"issues": info["issues"], "encoding": info["encoding"]}
    doc.replace(model, None if is_part else str(target), None if is_part else files.kind_of(target), report, info.get("show"))
    out = _summary(doc) | {"issueCount": len(info["issues"]), "issues": info["issues"][:20], "encoding": info["encoding"]}
    if is_part:
        out["part"] = info["part"]
    return out


def _write(doc, target, kind: str) -> int:
    data = convert.write(doc.model, kind, doc.show_state() if kind == "fblk" else None)
    files.write(target, data)
    return len(data)


@command("model.save", "Save", "Save the model to the project file it came from; a model from an LDraw file or never saved needs model.save_as with a .fblk path.", kind="file")
def save(doc) -> dict:
    if doc.file is None or doc.file_kind != "fblk":
        raise CommandError("path: the model has no project file yet; use model.save_as with a path ending in .fblk.")
    size = _write(doc, files.resolve(doc.file), "fblk")
    doc.mark_saved(doc.file, "fblk")
    return _summary(doc) | {"bytes": size}


@command(
    "model.save_as",
    "Save As",
    "Write the model to a new path: .fblk saves the project file and makes it the model's file; .ldr or .mpd exports LDraw without FormBlocks' own state.",
    params=(Param("path", "string", "The full path to write, ending in .fblk, .ldr or .mpd.", True, PATH),),
    kind="file",
)
def save_as(doc, path: str) -> dict:
    target = files.resolve(path)
    kind = files.kind_of(target, allowed=("fblk", "ldr", "mpd"))
    size = _write(doc, target, kind)
    if kind == "fblk":
        doc.mark_saved(str(target), "fblk")
    return _summary(doc) | {"written": str(target), "writtenKind": kind, "bytes": size}


@command(
    "model.tree",
    "Model Tree",
    "Read one submodel's steps and placements, each with its id, part, colour, position, rotation, step and hidden mark, and the submodels with their uses.",
    params=(args.submodel_param(),),
    kind="read",
)
def tree(doc, submodel: str | None = None) -> dict:
    key = args.submodel(doc, submodel)
    counts = views.use_counts(doc.model)
    return {
        "submodel": views.submodel_json(doc.model, key, counts),
        "submodels": [{"name": doc.model.name_of(k), "uses": counts.get(k, 0), "main": k == doc.model.main} for k in doc.model.keys()],
    }


@command("model.report", "Open Report", "Read what opening the model reported: lines that could not be read, with their line numbers, and the text encoding.", kind="read")
def report(doc) -> dict:
    return {"path": doc.file, "issues": list(doc.report.get("issues", [])), "encoding": doc.report.get("encoding", "utf-8")}
