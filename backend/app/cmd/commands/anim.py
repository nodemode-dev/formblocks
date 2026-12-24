from app.cmd import anim_tools as tools
from app.cmd.registry import CommandError, Param, command
from app.doc import animations as anims
from app.doc import files
from app.doc.animations import CUSTOM, AnimationProblem
from app.services import anim_library as library

PATH_MAX = 4096
ANIMATION = Param("animation", "string", "The animation's name or id; names are compared without regard to capitals.", True, tools.REF)
PRESET = Param("preset", "string", "The preset's name or id, as anim.presets lists them.", True, tools.REF)


def _notes(doc, anim: dict) -> list[str]:
    return anims.sequence(doc.model, anims.home(doc.model, anim), anim, library.types_by_id())["notes"]


@command(
    "anim.list",
    "Animations",
    "List the animations saved in the model, whole: each one's id, name, clips in order (type, scope, length, speed, direction, delay, hold and join), camera moves, loop and end hold.",
    kind="read",
)
def list_animations(doc) -> dict:
    held = anims.animations_of(doc.model)
    return {"animations": [anims.answer(doc.model, a) for a in held], "count": len(held), "most": anims.ANIMATIONS_MAX,
            "submodel": doc.model.name_of(doc.editing), "steps": doc.model.step_count(doc.editing)}


@command(
    "anim.get",
    "Animation",
    "One saved animation with everything needed to draw it: its custom types, camera paths and saved views (in LDraw axes and in the window's scene axes), and plain notes about anything it names that is missing.",
    params=(ANIMATION,),
    kind="read",
)
def get(doc, animation: str) -> dict:
    return tools.said(library.sequence, doc.model, doc.editing, animation)


def _resolve(doc, raw: dict, base: dict | None) -> dict:
    also = {t["id"]: t for t in (base or {}).get("types") or []}
    clips = raw.get("clips")
    if isinstance(clips, list):
        out = []
        for n, clip in enumerate(clips, 1):
            clip = {"type": clip} if isinstance(clip, str) else clip
            if isinstance(clip, dict) and isinstance(clip.get("type"), str):
                clip = clip | {"type": library.type_ref(clip["type"], "clip %d" % n, also)}
            out.append(clip)
        raw["clips"] = out
    moves = raw.get("camera")
    if isinstance(moves, list):
        paths = anims.paths_of(doc.model)
        out = []
        for item in moves:
            source = item.get("source") if isinstance(item, dict) else None
            if isinstance(source, dict) and isinstance(source.get("path"), str):
                at = anims.find(paths, source["path"])
                item = item | {"source": source | {"path": paths[at]["id"]}} if at >= 0 else item
            out.append(item)
        raw["camera"] = out
    return raw


def _save(doc, name, clips, animation, loop, replace) -> dict:
    model = doc.model
    held = anims.animations_of(model)
    given = dict(animation or {})
    aid = given.get("id")
    at = anims.find([{"id": a["id"], "name": ""} for a in held], aid) if isinstance(aid, str) and aid else -1
    if name is not None:
        given["name"] = name
    if clips is not None:
        given["clips"] = list(clips)
    if loop is not None:
        given["loop"] = loop
    if at < 0 and "name" in given:
        same = next((i for i, a in enumerate(held) if a["name"].casefold() == anims.clean_name(given["name"]).casefold()), -1)
        if same >= 0 and not replace:
            raise AnimationProblem("name: an animation is already called %s; give another name, its id to change it, or replace true to overwrite it." % held[same]["name"])
        if same >= 0:
            at, given = same, given | {"id": held[same]["id"]}
    base = held[at] if at >= 0 else None
    if base is None and len(held) >= anims.ANIMATIONS_MAX:
        raise AnimationProblem("A model holds at most %d animations; delete one first." % anims.ANIMATIONS_MAX)
    home = anims.home(model, base) if base else doc.editing
    if isinstance(given.get("submodel"), str):
        found = model.find(given["submodel"])
        if found is None:
            raise AnimationProblem("submodel: there is no submodel %s in the open model." % anims.shown(given["submodel"]))
        home = found
    raw = {k: v for k, v in (base or {}).items() if k not in ("types", "submodel")} | given
    raw.setdefault("name", anims.free_name(held, "Animation %d" % (len(held) + 1)))
    made = anims.clean(_resolve(doc, raw, base), anims.parts_in(model), model.step_count(home))
    made["id"] = base["id"] if base else made["id"] or anims.fresh({a["id"] for a in held}, "a")
    other = next((a for a in held if a["name"].casefold() == made["name"].casefold() and a["id"] != made["id"]), None)
    if other is not None:
        raise AnimationProblem("name: an animation is already called %s; give another name." % other["name"])
    made["submodel"] = home
    made["types"] = anims.snapshot(made, library.types_by_id(), (base or {}).get("types") or [])
    if base:
        held[at] = made
    else:
        held.append(made)
    anims.set_animations(model, held)
    doc.label = "Save animation %s" % made["name"]
    return {"saved": made["name"], "id": made["id"], "created": base is None, "animation": anims.answer(model, made), "notes": _notes(doc, made), "count": len(held)}


@command(
    "anim.save",
    "Save Animation",
    "Save an animation in the model: clips that play one after another, and camera moves. Give clips as plain type names for a quick start (such as rain, steps, orbit, still or Snowfall), or a whole animation object; what is left out takes its normal value."
    " With the id of a saved animation, only the fields given change. One undo step.",
    params=(
        Param("name", "string", "The animation's name; the next free Animation n when left out.", False, anims.NAME_MAX),
        Param("clips", "array", "The clips as type names in order, each a kind of play.kinds, still, or a type of anim.types by name or as custom:[id].", False, anims.CLIPS_MAX, items="string", min_items=1),
        Param("animation", "object", "A whole animation: id (to change a saved one), name, clips (type, scope {what: all, steps, colours or parts, with steps [first, last], colours [codes] or parts [placement ids]}, length in seconds or null for the type's own, speed 0.25 to 4, reverse, delay, hold, join {how: cut, fade or overlap, seconds}), camera (start, length, ease, blend, source {kind: path with path, view with view, orbit with turns, height and distance, follow with distance, or free}), loop, endHold in seconds. clips and camera are replaced whole.", False),
        Param("loop", "boolean", "Start again at the end; false when left out.", False),
        Param("replace", "boolean", "Overwrite a saved animation of the same name; without it that name is refused.", False),
    ),
)
def save(doc, name=None, clips=None, animation=None, loop=None, replace=None) -> dict:
    if clips is None and animation is None:
        raise CommandError("Give clips, such as [\"rain\", \"orbit\"], or a whole animation.")
    return tools.said(_save, doc, name, clips, animation, loop, bool(replace))


@command(
    "anim.rename",
    "Rename Animation",
    "Give a saved animation a new name. One undo step.",
    params=(ANIMATION, Param("to", "string", "The new name, 1 to %d characters." % anims.NAME_MAX, True, anims.NAME_MAX)),
)
def rename(doc, animation: str, to: str) -> dict:
    held = anims.animations_of(doc.model)
    old = tools.said(library.find_animation, doc.model, animation)
    new = tools.said(anims.clean_name, to, "to")
    if any(a["name"].casefold() == new.casefold() and a["id"] != old["id"] for a in held):
        raise CommandError("to: an animation is already called %s." % new)
    if old["name"] != new:
        anims.set_animations(doc.model, [a | {"name": new} if a["id"] == old["id"] else a for a in held])
        doc.label = "Rename animation %s to %s" % (old["name"], new)
    return {"renamed": old["name"], "to": new, "id": old["id"]}


@command("anim.remove", "Delete Animation", "Remove a saved animation from the model; its types, presets and camera paths stay. One undo step.", params=(ANIMATION,))
def remove(doc, animation: str) -> dict:
    gone = tools.said(library.find_animation, doc.model, animation)
    left = [a for a in anims.animations_of(doc.model) if a["id"] != gone["id"]]
    anims.set_animations(doc.model, left)
    doc.label = "Delete animation %s" % gone["name"]
    return {"removed": gone["name"], "id": gone["id"], "count": len(left)}


@command(
    "anim.types",
    "Animation Types",
    "List the animation types: kinds are the Play Build kinds, each with the recipe nearest to it to copy and change; types are the built-in extra types and the person's own, used in a clip by name or as custom:[id]; normal is the plain recipe with every field; model_types are types that came with the open model and are not kept on this computer.",
    kind="read",
)
def types(doc) -> dict:
    own, notices = library.own_types()
    known = {t["id"] for t in own} | set(library.BUILT_TYPES)
    here: dict[str, dict] = {}
    for anim in anims.animations_of(doc.model):
        for t in anim.get("types") or []:
            if t["id"] not in known:
                here.setdefault(t["id"], t)
    return {"kinds": library.kinds_json(), "types": library.TYPES + own, "model_types": list(here.values()), "normal": anims.clean_recipe({}), "notices": notices, "most": library.MOST}


def _merge(under: dict, over) -> dict:
    over = anims.obj(over, "recipe")
    out = under | over
    if isinstance(over.get("from"), dict):
        out["from"] = under["from"] | over["from"]
    return out


def _type_save(name, recipe, description, copy_of, given) -> dict:
    raw = dict(given or {})
    under, text, source = anims.clean_recipe({}), "", ""
    old = next((t for t in library.own_types()[0] if t["id"] == raw.get("id")), None)
    if old is not None:
        under, text, raw = old["recipe"], old["description"], {"name": old["name"]} | raw
    if copy_of is not None:
        source, text, under = library.recipe_of(copy_of)
    raw["recipe"] = _merge(under, raw.get("recipe") or {})
    if recipe is not None:
        raw["recipe"] = _merge(raw["recipe"], recipe)
    if name is not None:
        raw["name"] = name
    if description is not None:
        raw["description"] = description
    raw.setdefault("description", text)
    if not raw.get("name"):
        raw["name"] = library.copy_name("%s copy" % source if source else "My type")
    made, created = library.save_type(raw)
    return {"saved": made["name"], "id": made["id"], "clip_type": CUSTOM + made["id"], "created": created, "type": made}


@command(
    "anim.type_save",
    "Save Animation Type",
    "Keep an animation type of the person's own, for every model: a recipe of how parts arrive (order, grouping, pace, where they come from, spin, size, see-through, easing, edges). Start from another type with copy_of and give only what differs. With the id of one's own type, that type changes.",
    params=(
        Param("name", "string", "The type's name, 1 to %d characters." % anims.NAME_MAX, False, anims.NAME_MAX),
        Param("recipe", "object", "The recipe's fields that differ from copy_of, or from a plain type: order (%s), group (%s), each (seconds one part or group takes), overlap (0 to 0.95 of it), pause (seconds between groups), from {across, up, toward in LDU, space view or model}, outward and scatter (LDU), spiral (turns round the model), spin and tip (degrees), size and opacity it starts with (1 is its own), ease (%s), edges (%s), dim (0 to 1, how far earlier groups fade), ghost (outlines of parts still to come)." % tuple(", ".join(w) for w in (anims.ORDERS, anims.GROUPS, anims.EASES, anims.EDGES)), False),
        Param("description", "string", "One sentence about it.", False, anims.TEXT_MAX),
        Param("copy_of", "string", "A kind or type to start from, such as rain or Snowfall.", False, tools.REF),
        Param("type", "object", "A whole type instead: id (to change one of your own), name, description and recipe.", False),
    ),
    kind="setting",
)
def type_save(doc, name=None, recipe=None, description=None, copy_of=None, type=None) -> dict:
    return tools.said(_type_save, name, recipe, description, copy_of, type)


@command(
    "anim.type_delete",
    "Delete Animation Type",
    "Delete one of the person's own animation types from this computer. Animations already saved with it keep their own copy and still play.",
    params=(Param("type", "string", "The type's name, its id or custom:[id].", True, tools.REF),),
    kind="setting",
)
def type_delete(doc, type: str) -> dict:
    gone = tools.said(library.delete_type, type)
    used = [a["name"] for a in anims.animations_of(doc.model) if gone["id"] in anims.used_types(a)]
    return {"deleted": gone["name"], "id": gone["id"], "used_by": used}


@command(
    "anim.presets",
    "Animation Presets",
    "List the animation presets, built in and the person's own: whole animations that fit any model, with step ranges as shares from 0 to 1.",
    kind="read",
)
def presets(doc) -> dict:
    found, notices = library.presets()
    return {"presets": found, "notices": notices, "most": library.MOST}


def _preset_save(doc, animation, name, description, replace) -> dict:
    anim = library.find_animation(doc.model, animation)
    title = anims.clean_name(name) if name is not None else anim["name"]
    preset, notes = library.capture(doc.model, anim, tools.box(doc), title, anims.clean_text(description))
    made, created = library.save_preset(preset, replace)
    return {"saved": made["name"], "id": made["id"], "created": created, "preset": made, "notes": notes}


@command(
    "anim.preset_save",
    "Save Animation Preset",
    "Keep a saved animation as a preset for any model: step ranges become shares of the steps, clips for chosen parts become the steps those parts are in, and its own types, camera paths and saved views go with it, sized to the model it is used on.",
    params=(
        ANIMATION,
        Param("name", "string", "The preset's name; the animation's name when left out.", False, anims.NAME_MAX),
        Param("description", "string", "One sentence about it.", False, anims.TEXT_MAX),
        Param("replace", "boolean", "Overwrite the person's own preset of the same name.", False),
    ),
    kind="setting",
)
def preset_save(doc, animation: str, name=None, description=None, replace=None) -> dict:
    return tools.said(_preset_save, doc, animation, name, description, bool(replace))


def _preset_apply(doc, preset, name) -> dict:
    found = library.find_preset(preset)
    made, added = library.build(doc.model, doc.editing, found, tools.box(doc), name)
    doc.label = "Add animation %s" % made["name"]
    return {"applied": found["name"], "id": made["id"], "animation": anims.answer(doc.model, made), "added": {k: added[k] for k in ("types", "paths", "views")}, "notes": added["notes"] + _notes(doc, made)}


@command(
    "anim.preset_apply",
    "Add Animation From Preset",
    "Make a new animation in the model from a preset, fitted to the submodel being edited: shares become its steps, and types, camera paths and views the preset brings are added when missing. One undo step.",
    params=(PRESET, Param("name", "string", "The new animation's name; the preset's name when left out, with a number when taken.", False, anims.NAME_MAX)),
)
def preset_apply(doc, preset: str, name=None) -> dict:
    return tools.said(_preset_apply, doc, preset, name)


@command("anim.preset_delete", "Delete Animation Preset", "Delete one of the person's own animation presets from this computer. Animations made from it stay.", params=(PRESET,), kind="setting")
def preset_delete(doc, preset: str) -> dict:
    gone = tools.said(library.delete_preset, preset)
    return {"deleted": gone["name"], "id": gone["id"]}


@command(
    "anim.preset_export",
    "Export Animation Preset",
    "Write a preset, with the types, camera paths and views it uses, to one .json file to share; answers the file's text when no path is given.",
    params=(PRESET, Param("path", "string", "The full path to write, ending in .json; left out to get the text back.", False, PATH_MAX)),
    kind="file",
)
def preset_export(doc, preset: str, path=None) -> dict:
    found = tools.said(library.find_preset, preset)
    text = library.file_text(found)
    if path is None:
        return {"preset": found["name"], "file_name": library.new_id(found["name"], ()).rsplit("-", 1)[0] + ".json", "text": text}
    target = files.resolve(path)
    if target.suffix.lower() != ".json":
        raise CommandError("path must end in .json, not %s." % (target.suffix or "no extension"))
    data = text.encode("utf-8")
    files.write(target, data)
    return {"preset": found["name"], "written": str(target), "bytes": len(data)}


def _preset_import(path, text) -> dict:
    if (path is None) == (text is None):
        raise AnimationProblem("Give path, the .json file to read, or text, the file's text.")
    if path is not None:
        raw = library.read_file(path)
    else:
        try:
            raw = library.strict_json(text)
        except ValueError as err:
            raise AnimationProblem("The text is not a preset FormBlocks can read: %s." % anims.shown(str(err))) from None
    made = library.import_preset(raw)
    return {"imported": made["name"], "id": made["id"], "preset": made}


@command(
    "anim.preset_import",
    "Import Animation Preset",
    "Read a preset file that anim.preset_export wrote and add it to the person's presets, under a free name. The file is checked field by field; nothing in it is run and no path in it is followed.",
    params=(
        Param("path", "string", "The full path of the .json file to read.", False, PATH_MAX),
        Param("text", "string", "The file's text instead of a path.", False, library.LARGEST),
    ),
    kind="setting",
)
def preset_import(doc, path=None, text=None) -> dict:
    return tools.said(_preset_import, path, text)

