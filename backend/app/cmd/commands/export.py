from app import __version__
from app.cmd.registry import CommandError, Param, command, precheck
from app.doc import export, files, lights, views
from app.doc.export import Builder, Look
from app.library import NoLibrary

ENDINGS = {".glb": "glb", ".obj": "obj", ".stl": "stl"}
QUALITIES = ("low", "standard", "high")
LIGHT_FIELDS = (
    Param("kind", "string", "point, spot or sun.", False, 10),
    Param("position", "array", "Where the light is, in LDraw units (-Y is up).", False, 3, items="number", min_items=3),
    Param("target", "array", "Where a spot or the sun points, in LDraw units.", False, 3, items="number", min_items=3),
    Param("intensity", "number", "How strong: candela for point and spot, lux for the sun, as glTF reads them.", False),
    Param("colour", "string", "The light's colour as #RRGGBB.", False, 7),
    Param("angle", "number", "A spot's cone in degrees, 1 to 179.", False),
)


def _builder(quality: str | None):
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
        return Look(code, c.label, export.hex_rgb(c.value), max(0.0, min(1.0, c.alpha / 255)), c.material or c.finish or "")

    return Builder(lambda name: part_mesh(held, name, chosen), look_of)


def _title(doc) -> str:
    return views.title_of(doc.model.submodel(doc.model.main)) or doc.model.name_of(doc.model.main)


def build(doc, kind: str, quality=None, mtl_name: str = "model.mtl"):
    builder = _builder(quality)
    title = _title(doc)
    if kind == "glb":
        data, counts = export.write_glb(doc.model, builder, title, __version__)
        extra = None
    elif kind == "obj":
        data, extra, counts = export.write_obj(doc.model, builder, title, __version__, mtl_name)
    else:
        data, counts = export.write_stl(doc.model, builder, title)
        extra = None
    counts["missing"] = builder.missing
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
    "Write the whole model as a 3D file for other programs: .glb (glTF binary: submodels as nested nodes, one material per LDraw colour with transparency and finish, saved views and step cameras as cameras, the model's lights, metres, +Y up), .obj with a .mtl beside it (metres, +Y up), or .stl (binary, millimetres, +Z up, for printing). Hidden parts are left out.",
    params=(
        Param("path", "string", "The full path to write, ending in .glb, .obj or .stl.", True, 4096),
        Param("quality", "string", "low, standard or high curve detail; the library setting when left out.", False, 10),
    ),
    kind="file",
)
def model_export(doc, path: str, quality=None) -> dict:
    target, kind = _kind(path)
    mtl = target.with_suffix(".mtl")
    data, extra, counts = build(doc, kind, quality, mtl.name)
    files.write(target, data)
    out = {"written": str(target), "format": kind, "bytes": len(data)} | counts
    if extra is not None:
        files.write(mtl, extra)
        out["materials"] = str(mtl)
    return out


@precheck("model.export")
def model_export_first(doc, path: str, quality=None) -> None:
    _kind(path)
    if quality is not None and quality not in QUALITIES:
        raise CommandError("quality is low, standard or high, not %s." % quality)


def _send(doc, open_app: bool) -> dict:
    from app.core import config
    from app.services import formshot_link

    if config.is_android():
        raise CommandError(config.not_on_android("Sending to FormShot"))
    data, _extra, counts = build(doc, "glb")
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


@command("lights.list", "Lights", "List the model's lights: name, kind, position, target, intensity, colour and angle. Lights are kept in the model file and exported to glTF and FormShot.", kind="read")
def lights_list(doc) -> dict:
    return {"lights": lights.lights_of(doc.model)}


@command(
    "lights.add",
    "Add Light",
    "Add a light to the model, by name. One undo step.",
    params=(Param("name", "string", "The light's name.", True, lights.NAME_MAX), *LIGHT_FIELDS),
)
def lights_add(doc, name: str, **given) -> dict:
    found = lights.lights_of(doc.model)
    if lights.find(found, name) >= 0:
        raise CommandError("name: there is already a light called %s." % name)
    if len(found) >= lights.LIGHTS_MAX:
        raise CommandError("A model holds at most %d lights." % lights.LIGHTS_MAX)
    try:
        made = lights.clean({"name": name} | {k: v for k, v in given.items() if v is not None})
    except (lights.LightProblem, TypeError, ValueError) as err:
        raise CommandError(str(err)) from None
    lights.set_lights(doc.model, found + [made])
    doc.label = "Add light %s" % made["name"]
    return {"light": made, "lights": len(found) + 1}


@command(
    "lights.set",
    "Change Light",
    "Change a light's fields; only the fields given change. One undo step.",
    params=(Param("name", "string", "The light to change.", True, lights.NAME_MAX), Param("rename", "string", "A new name.", False, lights.NAME_MAX), *LIGHT_FIELDS),
)
def lights_set(doc, name: str, rename=None, **given) -> dict:
    found = lights.lights_of(doc.model)
    at = lights.find(found, name)
    if at < 0:
        raise CommandError("name: there is no light called %s." % name)
    try:
        made = lights.clean(found[at] | {k: v for k, v in given.items() if v is not None} | ({"name": rename} if rename else {}))
    except (lights.LightProblem, TypeError, ValueError) as err:
        raise CommandError(str(err)) from None
    if rename and lights.find(found, rename) not in (-1, at):
        raise CommandError("rename: there is already a light called %s." % rename)
    found[at] = made
    lights.set_lights(doc.model, found)
    doc.label = "Change light %s" % made["name"]
    return {"light": made}


@command("lights.remove", "Remove Light", "Remove a light from the model. One undo step.", params=(Param("name", "string", "The light to remove.", True, lights.NAME_MAX),))
def lights_remove(doc, name: str) -> dict:
    found = lights.lights_of(doc.model)
    at = lights.find(found, name)
    if at < 0:
        raise CommandError("name: there is no light called %s." % name)
    gone = found.pop(at)
    lights.set_lights(doc.model, found)
    doc.label = "Remove light %s" % gone["name"]
    return {"removed": gone["name"], "lights": len(found)}
