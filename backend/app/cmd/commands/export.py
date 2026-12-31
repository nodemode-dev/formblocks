from pathlib import Path

from app import __version__
from app.cmd.registry import CommandError, Param, command, precheck
from app.doc import export, files, views
from app.doc.export import Builder, Look, Made
from app.library import NoLibrary
from app.services import materials, sharpen

ENDINGS = {".glb": "glb", ".obj": "obj", ".stl": "stl"}
QUALITIES = ("low", "standard", "high")


def _builder(quality: str | None, quads: bool = True):
    from app.mesh.flatten import part_mesh
    from app.services import library_host

    try:
        held = library_host.require()
    except NoLibrary:
        raise CommandError("No parts library is in use, so there are no part shapes to export; only the person can find or fetch one.") from None
    chosen = quality or held.quality.value
    if chosen not in QUALITIES:
        raise CommandError("quality is low, standard or high, not %s." % chosen)
    table = held.colours()

    def look_of(code: int) -> Look:
        c = table.describe(code)
        return Look(code, c.label, export.hex_rgb(c.value), max(0.0, min(1.0, c.alpha / 255)), c.material or c.finish or "", export.colour_glow(c.luminance))

    return Builder(lambda name: part_mesh(held, name, chosen), look_of, quads, _made_of)


def _made_of(identity: str) -> Made:
    colour, _gain, metal = materials.look_of(identity)
    kept = materials.drawn(identity) or {}
    maps, folder = kept.get("maps") or {}, Path(kept.get("folder") or ".")
    there = {name: folder / file for name, file in maps.items() if (folder / file).is_file()}
    if not there and (made := sharpen.kept(identity)):
        there = dict(zip(("albedo", "normal"), made))
    return Made(materials.name_of(identity), export.hex_rgb(colour), metal, there.get("albedo"), there.get("normal"))


def _title(doc) -> str:
    return views.title_of(doc.model.submodel(doc.model.main)) or doc.model.name_of(doc.model.main)


def build(doc, kind: str, quality=None, mtl_name: str = "model.mtl", size=None, quads=True):
    builder = _builder(quality, quads and kind == "obj")
    title = _title(doc)
    if kind == "glb":
        data, counts = export.write_glb(doc.model, builder, title, __version__, size)
        extra = None
    elif kind == "obj":
        data, extra, counts = export.write_obj(doc.model, builder, title, __version__, mtl_name, size)
    else:
        data, counts = export.write_stl(doc.model, builder, title, size)
        extra = None
    counts["missing"] = builder.missing
    if not counts["triangles"]:
        why = " These parts are not in the library: %s." % ", ".join(builder.missing[:8]) if builder.missing else ""
        raise CommandError("There is nothing to export, so no file was written: the model has no part that is shown and can be drawn." + why)
    return data, extra, counts


def _kind(path: str):
    target = files.resolve(path)
    kind = ENDINGS.get(target.suffix.lower())
    if kind is None:
        raise CommandError("path must end in .glb, .obj or .stl, not %s." % (target.suffix or "no extension"))
    return target, kind


@command(
    "model.export",
    "Export Model",
    "Write the whole model as a 3D file for other programs: .glb (glTF binary: submodels as nested nodes, one material per LDraw colour with transparency and finish, surface materials with their pictures and relief once the window has shown them on this computer and their average colour where not, saved views and step cameras as cameras, the model's lights that are on, +Y up), .obj with a .mtl beside it (smoothing groups, shared corners, quads, +Y up), or .stl (binary, +Z up, for printing). At scene size one file unit is one LDraw unit, a brick 20 units wide, which other 3D programs show at a workable size; at real size a .glb and .obj are in metres and a .stl in millimetres. Hidden parts are left out.",
    params=(
        Param("path", "string", "The full path to write, ending in .glb, .obj or .stl.", True, 4096),
        Param("quality", "string", "low, standard or high curve detail; the library setting when left out.", False, 10),
        Param("size", "string", "scene (one file unit for each LDraw unit) or real (metres, and millimetres for .stl); when left out scene for .glb and .obj, and real for .stl so it prints at its size.", False, 10),
        Param("quads", "boolean", "Join the two triangles of a flat four-sided face into one quad in a .obj; true when left out.", False),
    ),
    kind="file",
)
def model_export(doc, path: str, quality=None, size=None, quads=None) -> dict:
    target, kind = _kind(path)
    mtl = target.with_suffix(".mtl")
    data, extra, counts = build(doc, kind, quality, mtl.name, size, quads is not False)
    files.write(target, data)
    out = {"written": str(target), "format": kind, "size": size or export.FIRST_SIZE[kind], "bytes": len(data)} | counts
    if extra is not None:
        files.write(mtl, extra)
        out["materials"] = str(mtl)
    return out


@precheck("model.export")
def model_export_first(doc, path: str, quality=None, size=None, quads=None) -> None:
    _kind(path)
    if quality is not None and quality not in QUALITIES:
        raise CommandError("quality is low, standard or high, not %s." % quality)
    if size is not None and size not in export.SIZES:
        raise CommandError("size is scene or real, not %s." % size)


def _send(doc, open_app: bool) -> dict:
    from app.core import config
    from app.services import formshot_link

    if config.is_mobile():
        raise CommandError(config.not_on_android("Sending to FormShot"))
    data, _extra, counts = build(doc, "glb", size="real")
    name = _title(doc)
    key = doc.file or doc.model.name_of(doc.model.main)
    try:
        sent = formshot_link.send(data, counts, name, str(key), doc.revision, open_app)
    except (OSError, formshot_link.LinkProblem) as err:
        raise CommandError(str(err)) from None
    return sent | {"triangles": counts["triangles"], "parts": counts["parts"], "missing": counts["missing"]}


@command(
    "formshot.send",
    "Send to FormShot",
    "Export the model as a GLB into the Form family's GoF hand-off folder (FORMSCULPT_GOF, else Formsculpt/GoF in the home folder), add or update its entry in gof.json for FormShot, and start FormShot with it, as one round trip to a renderer. With sync, the model is sent again a moment after every change while this engine runs.",
    params=(
        Param("open", "boolean", "Start FormShot with the file; true when left out.", False),
        Param("sync", "boolean", "Keep FormShot in sync: send again after every change (true), stop (false), or leave as it is.", False),
    ),
    kind="file",
)
def formshot_send(doc, open=None, sync=None) -> dict:
    from app.services import formshot_link

    if sync is False and open is False:
        return {"sync": formshot_link.set_sync(False, None)}
    sent = _send(doc, open is not False)
    if sync is not None:

        def again() -> dict:
            from app.doc.document import document

            held = document()
            with held.lock:
                return _send(held, False)

        sent["sync"] = formshot_link.set_sync(bool(sync), again)
    else:
        sent["sync"] = formshot_link.sync_state()
    return sent


@command("formshot.status", "FormShot Link", "Read where the GoF hand-off folder is, whether FormShot was found to start, and whether Keep in Sync is on.", kind="read")
def formshot_status(doc) -> dict:
    from app.services import formshot_link

    app = formshot_link.find_app()
    return {"folder": str(formshot_link.gof_folder()), "app": " ".join(app) if app else None, "sync": formshot_link.sync_state()}
