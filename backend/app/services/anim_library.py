from __future__ import annotations

import copy
import json
import math
import re
import secrets
import threading
import unicodedata
from pathlib import Path

from app.core import config
from app.doc import animations as anims
from app.doc import camera, events, files
from app.doc.animations import CUSTOM, STILL, AnimationProblem
from app.ldraw.formblocks import strict_json
from app.services.anim_presets import NEAREST, PRESETS, REVERSED, TYPES
from app.services.play import KINDS

TYPES_FOLDER = "animation_types"
PRESETS_FOLDER = "animation_presets"
PRESET_FORMAT = "formblocks.animation-preset"
TYPE_FORMAT = "formblocks.animation-type"
VERSION = 1
MOST = 200
LARGEST = 1024 * 1024
BUILT_TYPES = {t["id"]: t for t in TYPES}
BUILT_PRESETS = {p["id"]: p for p in PRESETS}
_RESERVED = re.compile(r"(con|prn|aux|nul|com\d|lpt\d)", re.I)
_lock = threading.RLock()


def _folder(name: str) -> Path:
    return config.data_dir() / name


def new_id(name: str, taken) -> str:
    plain = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode("ascii").lower()
    stem = re.sub(r"[^a-z0-9]+", "-", plain).strip("-")[:32].strip("-") or "own"
    while True:
        made = "%s-%s" % (stem, secrets.token_hex(3))
        if made not in taken:
            return made


def _read_json(path: Path, field: str) -> dict:
    try:
        if path.stat().st_size > LARGEST:
            raise AnimationProblem("%s is larger than 1 MB, more than an animation file holds, so it was not read." % path.name)
        return strict_json(path.read_text(encoding="utf-8-sig"))
    except AnimationProblem:
        raise
    except FileNotFoundError:
        raise AnimationProblem("%s names no file: %s." % (field, path)) from None
    except IsADirectoryError:
        raise AnimationProblem("%s names a folder, not a file: %s." % (field, path)) from None
    except PermissionError:
        raise AnimationProblem("%s cannot be read: permission was refused for %s." % (field, path)) from None
    except (OSError, ValueError) as err:
        raise AnimationProblem("%s is not a JSON file FormBlocks can read: %s." % (path.name, anims.shown(str(err)))) from None


def _marked(raw: dict, wanted: str, title: str) -> dict:
    if raw.get("format") != wanted:
        raise AnimationProblem("The file is not %s FormBlocks wrote." % title)
    version = raw.get("version")
    if isinstance(version, bool) or not isinstance(version, int) or version < 1:
        raise AnimationProblem("The file does not say which version of the layout it uses.")
    if version > VERSION:
        raise AnimationProblem("The file was made by a newer FormBlocks; update FormBlocks to use it.")
    return raw


def _write(folder: str, item: dict, body: dict) -> None:
    where = _folder(folder)
    try:
        where.mkdir(parents=True, exist_ok=True)
    except OSError as err:
        raise AnimationProblem("The folder %s could not be made: %s." % (where, err.strerror or err)) from None
    files.write(where / (item["id"] + ".json"), (json.dumps(body, ensure_ascii=False, allow_nan=False, indent=2) + "\n").encode("utf-8"), "folder")


def _load(folder: str, wanted: str, title: str, field: str, clean) -> tuple[list[dict], list[str]]:
    out: list[dict] = []
    notices: list[str] = []
    where = _folder(folder)
    try:
        found = sorted(p for p in where.iterdir() if p.suffix.lower() == ".json" and not p.name.startswith("."))
    except OSError:
        return [], []
    if len(found) > MOST:
        notices.append("Only the first %d files in %s are used." % (MOST, folder))
    for path in found[:MOST]:
        try:
            if not anims.ID.fullmatch(path.stem):
                raise AnimationProblem("its name is not letters, digits and hyphens.")
            made = clean(_marked(_read_json(path, "file"), wanted, title).get(field)) | {"id": path.stem}
        except (AnimationProblem, RecursionError) as err:
            notices.append("%s was left out: %s" % (path.name, err))
            continue
        out.append(made)
    return sorted(out, key=lambda t: t["name"].casefold()), notices


def _clean_type(raw) -> dict:
    return anims.clean_type(raw)


def own_types() -> tuple[list[dict], list[str]]:
    with _lock:
        return _load(TYPES_FOLDER, TYPE_FORMAT, "an animation type", "type", _clean_type)


def types_by_id() -> dict[str, dict]:
    return {t["id"]: t for t in own_types()[0]} | BUILT_TYPES


def kinds_json() -> list[dict]:
    return [{"id": k, "name": n, "description": d, "reverse": k in REVERSED, "recipe": copy.deepcopy(NEAREST[k])} for k, n, d in KINDS]


def type_ref(text: str, field: str = "type", also: dict | None = None) -> str:
    """A clip type from an id or a name a person sees: rain, Rain Down, still, custom:snowfall or Snowfall."""
    said = " ".join(str(text).split())
    folded = said.casefold()
    if folded == STILL:
        return STILL
    for k, name, _ in KINDS:
        if folded in (k, name.casefold()):
            return k
    known = types_by_id() | (also or {})
    bare = said[len(CUSTOM):] if said.startswith(CUSTOM) else said
    if bare in known:
        return CUSTOM + bare
    for t in known.values():
        if t["name"].casefold() == folded:
            return CUSTOM + t["id"]
    raise AnimationProblem("%s: there is no animation type %s; anim.types lists them." % (field, anims.shown(said)))


def recipe_of(ref: str) -> tuple[str, str, dict]:
    chosen = type_ref(ref, "copy_of")
    if chosen == STILL:
        return "Still", "", copy.deepcopy(anims.clean_recipe({}))
    if chosen.startswith(CUSTOM):
        found = types_by_id()[chosen[len(CUSTOM):]]
        return found["name"], found["description"], copy.deepcopy(found["recipe"])
    name, text = next((n, d) for k, n, d in KINDS if k == chosen)
    return name, text, copy.deepcopy(NEAREST[chosen])


def _told(what: str) -> None:
    events.publish({"type": "animation-library", "what": what})


def save_type(raw: dict) -> tuple[dict, bool]:
    with _lock:
        own = own_types()[0]
        tid = raw.get("id") or ""
        if isinstance(tid, str) and tid in BUILT_TYPES:
            raise AnimationProblem("%s is built in and stays as it is; save it under a new name to change it." % BUILT_TYPES[tid]["name"])
        made = anims.clean_type(raw | {"id": tid or new_id(anims.clean_name(raw.get("name")), {t["id"] for t in own})})
        if _RESERVED.fullmatch(made["id"]):
            made["id"] = new_id(made["name"], {t["id"] for t in own})
        old = next((t for t in own if t["id"].lower() == made["id"].lower()), None)
        if old is not None:
            made["id"] = old["id"]
        elif len(own) >= MOST:
            raise AnimationProblem("At most %d animation types of your own are kept; delete one first." % MOST)
        folded = made["name"].casefold()
        names = [t["name"] for t in (*TYPES, *own) if t["id"] != made["id"]] + [n for _, n, _ in KINDS]
        if any(n.casefold() == folded for n in names):
            raise AnimationProblem("name: an animation type is already called %s; give another name, or its id to change it." % made["name"])
        _write(TYPES_FOLDER, made, {"format": TYPE_FORMAT, "version": VERSION, "type": {k: v for k, v in made.items() if k != "builtIn"}})
    _told("types")
    return made, old is None


def copy_name(name: str) -> str:
    taken = [t | {"id": ""} for t in (*TYPES, *own_types()[0])] + [{"id": "", "name": n} for _, n, _ in KINDS]
    return anims.free_name(taken, name)


def _remove(folder: str, tid: str) -> None:
    try:
        (_folder(folder) / (tid + ".json")).unlink()
    except FileNotFoundError:
        pass
    except OSError as err:
        raise AnimationProblem("The file could not be deleted: %s." % (err.strerror or err)) from None


def delete_type(ref: str) -> dict:
    with _lock:
        chosen = type_ref(ref)
        tid = chosen[len(CUSTOM):] if chosen.startswith(CUSTOM) else ""
        if not tid or tid in BUILT_TYPES:
            raise AnimationProblem("type: %s is built in and cannot be deleted." % anims.shown(ref))
        gone = types_by_id()[tid]
        _remove(TYPES_FOLDER, tid)
    _told("types")
    return gone


def _clean_view(raw) -> dict:
    raw = anims.obj(raw, "view")
    key = {"position": raw.get("position"), "target": raw.get("focus")}
    place = anims.clean_keys([key | {"fov": raw.get("fov", camera.FOV)}, key], None, True)[0]
    up = [anims.number(v, -1.0, 1.0, "up of the view") for v in anims.listed(raw.get("up", [0.0, -1.0, 0.0]), 3, "up of the view")]
    if len(up) != 3:
        raise AnimationProblem("up of the view is three numbers.")
    return {"name": anims.clean_name(raw.get("name"), "name of the view"), "projection": anims.word(raw.get("projection", "perspective"), camera.PROJECTIONS, "projection of the view"),
            "fov": place["fov"], "position": place["position"], "focus": place["target"], "up": up}


def _only(raw, known) -> dict:
    return {k: v for k, v in raw.items() if k in known} if isinstance(raw, dict) else raw


def _known_only(raw: dict) -> dict:
    """A preset comes from anyone, so fields FormBlocks does not know are left behind."""
    out = _only(raw, anims.ANIMATION_FIELDS)
    if isinstance(out.get("clips"), list):
        out["clips"] = [_only(c, anims.CLIP_FIELDS) for c in out["clips"]]
        for clip in out["clips"]:
            if isinstance(clip, dict) and "scope" in clip:
                clip["scope"] = _only(clip["scope"], ("what", "steps", "colours", "parts"))
    if isinstance(out.get("camera"), list):
        out["camera"] = [_only(c, anims.ITEM_FIELDS) for c in out["camera"]]
        for item in out["camera"]:
            source = item.get("source") if isinstance(item, dict) else None
            if isinstance(source, dict):
                kind = source.get("kind")
                item["source"] = _only(source, ("kind", *anims.SOURCE_FIELDS.get(kind if isinstance(kind, str) else "", ())))
    return out


def clean_preset(raw) -> dict:
    raw = anims.obj(raw, "preset")
    name = anims.clean_name(raw.get("name"))
    anim = anims.clean(_known_only(anims.obj(raw.get("animation"), "animation")) | {"name": name}, fraction=True)
    if any(c["scope"]["what"] == "parts" and c["scope"]["parts"] for c in anim["clips"]):
        raise AnimationProblem("A preset cannot name parts of a model; use steps or colours.")
    types = [anims.clean_type(t, "type %d" % (n + 1)) for n, t in enumerate(anims.listed(raw.get("types", []), anims.CLIPS_MAX, "types"))]
    paths = [anims.clean_path(_only(p, anims.PATH_FIELDS) if isinstance(p, dict) else p, True) for p in anims.listed(raw.get("paths", []), anims.CAMERA_MAX, "paths")]
    for path in paths:
        path["keys"] = [_only(k, anims.KEY_FIELDS) for k in path["keys"]]
    views = [_clean_view(v) for v in anims.listed(raw.get("views", []), anims.CAMERA_MAX, "views")]
    held = {t["id"] for t in types} | set(BUILT_TYPES)
    lost = next((t for t in anims.used_types(anim) if t not in held), None)
    if lost is not None:
        raise AnimationProblem("The preset uses an animation type it does not hold: %s." % anims.shown(lost))
    out = {"id": "", "name": name, "description": anims.clean_text(raw.get("description")), "builtIn": False, "animation": anim, "types": types}
    return out | ({"paths": paths} if paths else {}) | ({"views": views} if views else {})


def own_presets() -> tuple[list[dict], list[str]]:
    with _lock:
        out, notices = _load(PRESETS_FOLDER, PRESET_FORMAT, "an animation preset", "preset", clean_preset)
    for p in out:
        p["animation"]["id"] = p["id"]
    return out, notices


def presets() -> tuple[list[dict], list[str]]:
    own, notices = own_presets()
    return copy.deepcopy(PRESETS) + own, notices


def find_preset(ref: str) -> dict:
    found = presets()[0]
    at = anims.find(found, ref)
    if at < 0:
        raise AnimationProblem("preset: there is no animation preset %s; anim.presets lists them." % anims.shown(ref))
    return found[at]


def _body(preset: dict) -> dict:
    return {"format": PRESET_FORMAT, "version": VERSION, "preset": {k: v for k, v in preset.items() if k not in ("id", "builtIn")}}


def _keep(preset: dict, pid: str, own: list[dict]) -> dict:
    preset = preset | {"id": pid or new_id(preset["name"], {p["id"] for p in own}), "builtIn": False}
    if not pid and len(own) >= MOST:
        raise AnimationProblem("At most %d animation presets of your own are kept; delete one first." % MOST)
    body = _body(preset)
    if len(json.dumps(body, ensure_ascii=False, indent=2).encode("utf-8")) >= LARGEST:
        raise AnimationProblem("The preset is larger than 1 MB; use fewer camera points or types.")
    _write(PRESETS_FOLDER, preset, body)
    preset["animation"]["id"] = preset["id"]
    return preset


def save_preset(preset: dict, replace: bool) -> tuple[dict, bool]:
    with _lock:
        own = own_presets()[0]
        name = preset["name"].casefold()
        if any(p["name"].casefold() == name for p in PRESETS):
            raise AnimationProblem("name: %s is a built-in preset; give another name." % preset["name"])
        old = next((p for p in own if p["name"].casefold() == name), None)
        if old is not None and not replace:
            raise AnimationProblem("name: a preset is already called %s; give another name, or replace true to overwrite it." % old["name"])
        made = _keep(clean_preset(preset), old["id"] if old else "", own)
    _told("presets")
    return made, old is None


def delete_preset(ref: str) -> dict:
    with _lock:
        found = find_preset(ref)
        if found["builtIn"]:
            raise AnimationProblem("preset: %s is built in and cannot be deleted." % found["name"])
        _remove(PRESETS_FOLDER, found["id"])
    _told("presets")
    return found


def import_preset(raw: dict) -> dict:
    preset = clean_preset(_marked(raw, PRESET_FORMAT, "an animation preset").get("preset"))
    with _lock:
        own = own_presets()[0]
        preset["name"] = anims.free_name([p | {"id": ""} for p in (*PRESETS, *own)], preset["name"])
        preset["animation"]["name"] = preset["name"]
        made = _keep(preset, "", own)
    _told("presets")
    return made


def read_file(given: str) -> dict:
    target = files.resolve(given)
    if target.suffix.lower() != ".json":
        raise AnimationProblem("path must end in .json, not %s." % (target.suffix or "no extension"))
    return _read_json(target, "path")


def file_text(preset: dict) -> str:
    return json.dumps(_body(preset), ensure_ascii=False, allow_nan=False, indent=2) + "\n"


Box = tuple[list[float], float]


def _shrink(place: list[float], box: Box) -> list[float]:
    return [round((place[i] - box[0][i]) / box[1], 5) + 0.0 for i in range(3)]


def _stretch(place: list[float], box: Box) -> list[float]:
    return [round(place[i] * box[1] + box[0][i], 3) + 0.0 for i in range(3)]


def capture(model, anim: dict, box: Box, name: str, description: str) -> tuple[dict, list[str]]:
    """An animation of a model as a preset for any model: steps as shares, camera places as shares of the model's size."""
    notes: list[str] = []
    home = anims.home(model, anim)
    count = model.step_count(home)
    made = anims.answer(model, anim)
    made.pop("submodel", None)
    for n, clip in enumerate(made["clips"], 1):
        scope = clip["scope"]
        if scope["what"] == "parts" and scope["parts"]:
            steps = [found[1] + 1 for p in scope["parts"] if (found := model.where(p)) is not None and found[0] == home]
            scope = {"what": "steps", "steps": [min(steps), max(steps)]} if steps else {"what": "all"}
            notes.append("Clip %d was for chosen parts; a preset has no parts, so it is for %s." % (n, "the steps they are in" if steps else "all parts"))
        if scope["what"] == "steps":
            first, last = scope["steps"]
            scope = {"what": "steps", "steps": [round((min(first, count) - 1) / count, 4), round(min(last, count) / count, 4)]}
        clip["scope"] = scope
    paths, views = [], []
    all_paths, all_views = anims.paths_of(model), camera.views_of(model)
    for n, item in enumerate(made["camera"], 1):
        source = item["source"]
        if source["kind"] == "path":
            at = anims.find(all_paths, source["path"])
            if at < 0:
                item["source"] = {"kind": "free"}
                notes.append("Camera move %d uses a camera path that is not in the model, so it is left free." % n)
                continue
            path = copy.deepcopy(all_paths[at])
            source["path"] = path["id"]
            if all(p["id"] != path["id"] for p in paths):
                for key in path["keys"]:
                    key["position"], key["target"] = _shrink(key["position"], box), _shrink(key["target"], box)
                paths.append(path)
        elif source["kind"] == "view":
            at = camera.find(all_views, source["view"])
            if at < 0:
                item["source"] = {"kind": "free"}
                notes.append("Camera move %d uses a saved view that is not in the model, so it is left free." % n)
                continue
            view = {k: copy.deepcopy(all_views[at][k]) for k in ("name", "projection", "fov", "position", "focus", "up")}
            source["view"] = view["name"]
            if all(v["name"] != view["name"] for v in views):
                views.append(view | {"position": _shrink(view["position"], box), "focus": _shrink(view["focus"], box)})
    types = anims.snapshot(anim, types_by_id(), anim.get("types") or [])
    preset = {"name": name, "description": description, "animation": made | {"name": name}, "types": types}
    return preset | ({"paths": paths} if paths else {}) | ({"views": views} if views else {}), notes


def _steps_at(share: list[float], count: int) -> list[int] | None:
    first, last = (math.floor(s * count + 0.5 + 1e-6) for s in share)
    return [first + 1, last] if last > first else None


def build(model, key: str, preset: dict, box: Box, name: str | None) -> tuple[dict, dict]:
    """A preset laid on the open model: a new animation, with the types, paths and views it needs added when missing."""
    count = model.step_count(key)
    held, paths, views = anims.animations_of(model), anims.paths_of(model), camera.views_of(model)
    if len(held) >= anims.ANIMATIONS_MAX:
        raise AnimationProblem("A model holds at most %d animations; delete one first." % anims.ANIMATIONS_MAX)
    anim = copy.deepcopy(preset["animation"])
    notes: list[str] = []
    shares = [c["scope"]["steps"] for c in anim["clips"] if c["scope"]["what"] == "steps"]
    widest = max(shares, key=lambda s: s[1] - s[0]) if shares and all(_steps_at(s, count) is None for s in shares) else None
    for n, clip in enumerate(anim["clips"], 1):
        if clip["scope"]["what"] != "steps":
            continue
        steps = [1, count] if clip["scope"]["steps"] is widest else _steps_at(clip["scope"]["steps"], count)
        if steps is None:
            clip["type"], clip["scope"] = STILL, {"what": "parts", "parts": []}
            notes.append("Clip %d has no steps of its own in a model of %s, so it only keeps the time." % (n, "1 step" if count == 1 else "%d steps" % count))
        else:
            clip["scope"] = {"what": "all"} if steps == [1, count] else {"what": "steps", "steps": steps}
    known = types_by_id()
    used = set(anims.used_types(anim))
    added = [t for t in preset["types"] if t["id"] in used and t["id"] not in known]
    with _lock:
        for t in added:
            t["name"] = copy_name(t["name"])
            made, _ = save_type(t)
            known[t["id"]] = made
            anim["clips"] = [c | {"type": CUSTOM + made["id"]} if c["type"] == CUSTOM + t["id"] else c for c in anim["clips"]]
            known[made["id"]] = made
    path_ids: dict[str, str] = {}
    view_names: dict[str, str] = {}
    for path in copy.deepcopy(preset.get("paths") or []):
        if len(paths) >= anims.PATHS_MAX:
            raise AnimationProblem("A model holds at most %d camera paths; delete one first." % anims.PATHS_MAX)
        old = path["id"]
        path["id"], path["name"] = anims.fresh({p["id"] for p in paths}, "r"), anims.free_name(paths, path["name"])
        for k in path["keys"]:
            k["position"], k["target"] = _stretch(k["position"], box), _stretch(k["target"], box)
        paths.append(anims.clean_path(path))
        path_ids[old] = path["id"]
    for view in preset.get("views") or []:
        if len(views) >= camera.VIEWS_MAX:
            raise AnimationProblem("A model holds at most %d saved views; delete one first." % camera.VIEWS_MAX)
        try:
            cam = camera.make(_stretch(view["position"], box), _stretch(view["focus"], box), view["up"], view["fov"], view["projection"])
        except camera.CameraProblem as err:
            raise AnimationProblem("The view %s does not fit this model: %s" % (view["name"], err)) from None
        cam.pop("aspect", None)
        fresh = anims.free_name([v | {"id": ""} for v in views], view["name"])
        views.append({"name": fresh} | cam)
        view_names[view["name"]] = fresh
    for item in anim["camera"]:
        source = item["source"]
        if source["kind"] == "path":
            source["path"] = path_ids.get(source["path"], source["path"])
        elif source["kind"] == "view":
            source["view"] = view_names.get(source["view"], source["view"])
    anim["id"] = anims.fresh({a["id"] for a in held}, "a")
    anim["name"] = anims.free_name(held, anims.clean_name(name) if name else preset["name"])
    anim["submodel"] = key
    anim["types"] = anims.snapshot(anim, known, [])
    if path_ids:
        anims.set_paths(model, paths)
    if view_names:
        camera.set_views(model, views)
    anims.set_animations(model, held + [anim])
    return anim, {"types": [t["name"] for t in added], "paths": [p["name"] for p in paths if p["id"] in path_ids.values()], "views": list(view_names.values()), "notes": notes}


def find_animation(model, ref: str) -> dict:
    held = anims.animations_of(model)
    at = anims.find(held, ref)
    if at < 0:
        known = ", ".join(a["name"] for a in held[:12]) or "none yet"
        raise AnimationProblem("animation: the model has no animation called %s; it has %s." % (anims.shown(ref), known))
    return held[at]


def sequence(model, key: str, ref: str) -> dict:
    return anims.sequence(model, key, find_animation(model, ref), types_by_id())
