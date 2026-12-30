from __future__ import annotations

from collections import Counter

from app.flex.store import is_name
from app.mesh.scene import scene_matrix

from .model import META, PLACE, SUB, Model


def title_of(sub: dict) -> str:
    for line in sub["header"]:
        if isinstance(line, dict):
            return line["title"]
    return sub["name"].rsplit(".", 1)[0]


def use_counts(model: Model) -> Counter:
    counts: Counter = Counter()
    for pid in model.all_ids():
        key = model.find(model.placement(pid)["part"])
        if key is not None:
            counts[key] += 1
    return counts


def placement_json(model: Model, pid: str) -> dict:
    p = model.placement(pid)
    found = model.where(pid)
    key, step = (found[0], found[1] + 1) if found else (None, None)
    inner = model.find(p["part"])
    return {
        "id": pid,
        "part": p["part"],
        "colour": p["colour"],
        "position": p["position"],
        "rotation": p["rotation"],
        "matrix": scene_matrix(p["position"], p["rotation"]),
        "hidden": p["hidden"],
        "frozen": bool(p.get("frozen")),
        "glow": p.get("glow", 0),
        "glow_colour": p.get("glow_colour", ""),
        "material": p.get("material"),
        "open": p["open"],
        "use": inner is not None,
        "flex": is_name(p["part"]) if inner is None else bool(model.submodel(inner).get("flex")),
        "submodel": model.name_of(key) if key else None,
        "step": step,
    }


def submodel_json(model: Model, key: str, counts: Counter | None = None, placements: bool = True) -> dict:
    sub = model.submodel(key)
    counts = counts if counts is not None else use_counts(model)
    steps = []
    for number, step in enumerate(sub["steps"], 1):
        ids = [i for i in step["items"] if isinstance(i, str)]
        cam = step.get("camera")
        view = {k: cam[k] for k in ("projection", "fov", "position", "focus", "up")} if isinstance(cam, dict) else None
        steps.append({"number": number, "name": step["name"], "placements": ids, "lines": len(step["items"]) - len(ids), "camera": view})
    out = {"key": key, "name": sub["name"], "title": title_of(sub), "main": key == model.main, "uses": counts.get(key, 0), "steps": steps}
    if placements:
        out["placements"] = [placement_json(model, pid) for pid in model.ids(key)]
    return out


def model_json(model: Model) -> dict:
    counts = use_counts(model)
    return {
        "main": submodel_json(model, model.main, counts),
        "submodels": [submodel_json(model, key, counts) for key in model.keys() if key != model.main],
        "data": [b["data"] for b in model.meta["blocks"] if "data" in b],
    }


def changes_json(model: Model, first: dict[str, bool]) -> dict:
    added, changed, removed = [], [], []
    submodels, gone = [], []
    counts = use_counts(model)
    for key, existed in sorted(first.items()):
        if key.startswith(PLACE):
            pid = key[len(PLACE) :]
            if model.placement(pid) is None:
                if existed:
                    removed.append(pid)
            else:
                (changed if existed else added).append(placement_json(model, pid))
        elif key.startswith(SUB):
            name = key[len(SUB) :]
            if model.submodel(name) is None:
                if existed:
                    gone.append(name)
            else:
                submodels.append(submodel_json(model, name, counts, placements=False))
    out = {"added": added, "changed": changed, "removed": removed, "submodels": submodels, "removedSubmodels": gone}
    if META in first:
        out["order"] = model.keys()
        out["mainKey"] = model.main
    return out
