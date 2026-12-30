from app.cmd import args
from app.cmd.registry import CommandError, Param, command, precheck
from app.doc import convert, files, manual_layout, recent, views
from app.doc.document import digest_of
from app.doc.model import META, PLACE, SUB, key_of, new_placement
from app.core import config, settings
from app.ldraw import Snap
from app.services import library_host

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
    "Open a .fblk, .ldr, .mpd or .dat file by its full path, or the LDraw model inside a .io or .zip archive; a library part file opens as a new model holding one placement of the part.",
    params=(Param("path", "string", "The file's full path.", True, PATH), DISCARD, Param("large", "boolean", "Open a file of more than 25,000 part lines anyway; without it such a file is answered with a sentence and not opened.", False)),
    kind="file",
)
def open_model(doc, path: str, discard: bool | None = None, large: bool | None = None) -> dict:
    _guard(doc, discard)
    target = files.resolve(path)
    model, info = files.read(target, large=bool(large))
    is_part = "part" in info
    report = {"issues": info["issues"], "encoding": info["encoding"]}
    doc.replace(model, None if is_part else str(target), None if is_part else files.kind_of(target), report, info.get("show"))
    _apply_snap(model)
    out = _summary(doc) | {"issueCount": len(info["issues"]), "issues": info["issues"][:20], "encoding": info["encoding"]}
    if is_part:
        out["part"] = info["part"]
    return out


def _snap_line() -> str:
    values = settings.store().get()
    return Snap(on=values["snap"], grid=values["grid_step"].upper()).to_text()


def _apply_snap(model) -> dict | None:
    text = (model.meta.get("project") or {}).get("snap")
    if not text:
        return None
    words = text.split()
    if len(words) != 5 or words[3] not in ("ON", "OFF") or words[4].lower() not in settings.GRID_STEPS:
        return None
    return settings.store().update({"snap": words[3] == "ON", "grid_step": words[4].lower()})


def _write(doc, target, kind: str) -> int:
    project = kind == "fblk"
    library = library_host.update_name() if project else None
    if project:
        data = convert.write(doc.model, kind, doc.show_state(), library, _snap_line())
    else:
        data = convert.write(doc.model, kind)
    files.write(target, data)
    if project:
        doc.report = doc.report | {"savedWith": library or (doc.model.meta.get("project") or {}).get("library")}
    return len(data)


@command("model.save", "Save", "Save the model to the project file it came from; a model from an LDraw file or never saved needs model.save_as with a .fblk path.", kind="file")
def save(doc) -> dict:
    if doc.file is None or doc.file_kind != "fblk":
        raise CommandError("path: the model has no project file yet; use model.save_as with a path ending in .fblk.")
    target = files.resolve(doc.file)
    on_disk = digest_of(str(target))
    if doc.file_digest and on_disk and on_disk != doc.file_digest:
        raise CommandError("path: %s was changed on disk since this model was opened or last saved, so it was not written over; use Save As to replace it or to keep both." % target.name)
    size = _write(doc, target, "fblk")
    doc.mark_saved(doc.file, "fblk")
    return _summary(doc) | {"bytes": size}


@command(
    "model.save_as",
    "Save As",
    "Write the model to a new path: .fblk saves the project file and makes it the model's file; .ldr or .mpd exports LDraw without FormBlocks' own state, keeping only step names and each part's kept pivot and glow.",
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


@precheck("model.save_as")
def save_as_first(doc, path: str) -> None:
    files.kind_of(files.resolve(path), allowed=("fblk", "ldr", "mpd"))


@command(
    "model.insert",
    "Insert LDraw Model",
    "Bring another .ldr, .mpd or .fblk file, or the LDraw model inside a .io or .zip archive, into the open model as new submodels and place one use of its main model.",
    params=(
        Param("path", "string", "The file's full path.", True, PATH),
        args.vector_param("position", "Where the use goes, in LDU; the origin when left out.", False),
        args.submodel_param(),
    ),
)
def insert(doc, path: str, position: list | None = None, submodel: str | None = None) -> dict:
    m = doc.model
    key = args.submodel(doc, submodel)
    target = files.resolve(path)
    files.kind_of(target, allowed=("ldr", "mpd", "fblk", "archive"))
    other, info = files.read(target)
    names: dict[str, str] = {}
    for inner in other.keys():
        name = other.name_of(inner)
        names[inner] = args.free_name(doc, name) if args.taken(doc, name) else name
        m.put(SUB + key_of(names[inner]), {"name": names[inner], "header": [], "trailer": [], "steps": []})
        m.add_block(key_of(names[inner]))
    for inner, name in names.items():
        source = other.submodel(inner)
        steps = []
        twins: dict[str, str] = {}
        for step in source["steps"]:
            items = []
            for item in step["items"]:
                if isinstance(item, str):
                    p = dict(other.placement(item))
                    used = other.find(p["part"])
                    if used is not None:
                        p["part"] = names[used]
                    twins[item] = item = m.new_id()
                    m.put(PLACE + item, p)
                items.append(item)
            camera = step.get("camera")
            steps.append({"name": step["name"], "closed": step["closed"], "items": items} | ({"camera": dict(camera)} if isinstance(camera, dict) else {}))
        header = ["0 Name: %s" % name if isinstance(h, str) and h.startswith("0 Name:") else h for h in source["header"]]
        m.put(SUB + key_of(name), {"name": name, "header": header, "trailer": list(source["trailer"]), "steps": steps})
        layout = manual_layout.stored(other, inner)
        if layout is not None:
            manual_layout.put(m, key_of(name), manual_layout.copied(layout, twins, {k: key_of(v) for k, v in names.items()}))
    skipped = []
    for block in other.meta["blocks"]:
        if "data" in block:
            if args.taken(doc, block["data"]):
                skipped.append(block["data"])
            else:
                m.writable(META)["blocks"].append(dict(block))
    main = names[other.main]
    use = m.insert(key, doc.target_step(key), new_placement(main, 16, args.position(position) if position else [0.0, 0.0, 0.0]))
    if key == doc.editing:
        doc.view["selection"] = [use]
    doc.label = "Insert %s" % target.name
    return {"use": views.placement_json(m, use), "submodels": list(names.values()), "skippedData": skipped, "issues": info["issues"][:20]}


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


@command("model.recent", "Open Recent", "Read the last ten files opened or saved, newest first, each with whether it still exists.", kind="read")
def recent_files(doc) -> dict:
    return {"files": recent.listing(config.data_dir())}


@command("model.examples", "Example Models", "List the example models that come with the LDraw parts library (its models folder): each one's name and full path, to open with model.open. Empty when the library is not set up.", kind="read")
def examples(doc) -> dict:
    found = library_host.service().library()
    if found is None:
        return {"examples": []}
    folder = found.root / "models"
    if not folder.is_dir():
        return {"examples": []}
    rows = []
    for path in sorted(folder.iterdir(), key=lambda p: p.name.lower()):
        if path.is_file() and path.suffix.lower() in (".ldr", ".mpd"):
            rows.append({"name": path.stem, "path": str(path)})
    return {"examples": rows}


@command("model.report", "Open Report", "Read what opening the model reported: lines that could not be read, with their line numbers, and the text encoding.", kind="read")
def report(doc) -> dict:
    return {"path": doc.file, "issues": list(doc.report.get("issues", [])), "encoding": doc.report.get("encoding", "utf-8")}
