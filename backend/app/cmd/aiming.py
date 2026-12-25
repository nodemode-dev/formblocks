from __future__ import annotations

import numpy as np

from app.cmd import args, fitting
from app.cmd.registry import CommandError, Param
from app.doc import camera
from app.library import NoLibrary
from app.mesh.scene import placement_to_scene
from app.services import picking

STUD = 20.0
SPACES = ("ldraw", "scene")


def axes_param() -> Param:
    return Param("axes", "string", "ldraw for LDraw's axes, -Y up (the default), or scene for the window's axes, +Y up; it says how the places given are read.", False, 8)


def aim_params(things: str) -> tuple[Param, ...]:
    return (
        Param("part", "string", "A placement id such as p12, to aim at that part's middle.", False, 40),
        args.vector_param("point", "A place to aim at, in LDU.", False),
        Param("selection", "boolean", "Aim at the middle of what is selected; this is what happens when nothing else is given and something is selected. With nothing selected, %s at the middle of the model." % things, False),
        axes_param(),
    )


def placed(value, field: str, axes) -> list[float] | None:
    space = (axes or "ldraw").strip().lower()
    if space not in SPACES:
        raise CommandError("axes is ldraw or scene, not %s." % axes)
    if value is None:
        return None
    return args.position(camera.ldraw(value).tolist() if space == "scene" else value, field)


def _held(doc, key: str):
    try:
        return picking.boxes(doc.model, key, fitting.stamp_of(doc))
    except (NoLibrary, OSError, ValueError):
        return None


def _way_to(model, key: str) -> np.ndarray:
    seen = {model.main}
    ahead = [(model.main, np.eye(4))]
    while ahead:
        here, matrix = ahead.pop(0)
        if here == key:
            return matrix
        for pid in model.ids(here):
            record = model.placement(pid)
            inner = model.find(record["part"])
            if inner is not None and inner not in seen:
                seen.add(inner)
                ahead.append((inner, matrix @ placement_to_scene(tuple(record["position"]), tuple(record["rotation"]))))
    return np.eye(4)


def _spots(model, pids) -> np.ndarray:
    return np.asarray([camera.scene(model.placement(pid)["position"]) for pid in pids], dtype=np.float64).reshape(-1, 3)


def model_box(doc) -> tuple[np.ndarray, np.ndarray]:
    model = doc.model
    held = _held(doc, model.main)
    if held is not None and held.placed:
        seen = [i for i, item in enumerate(held.placed) if not (model.placement(item.key) or {}).get("hidden")]
        rows = seen or list(range(len(held.placed)))
        return held.lows[rows].min(axis=0), held.highs[rows].max(axis=0)
    spots = _spots(model, model.ids(model.main))
    if len(spots):
        return spots.min(axis=0) - STUD, spots.max(axis=0) + STUD
    return camera.PLATE


def ball(doc) -> tuple[np.ndarray, float]:
    low, high = model_box(doc)
    return (low + high) / 2, max(float(np.linalg.norm(high - low)) / 2, STUD)


def middle_of(doc, ids: list[str]) -> list[float]:
    key = args.one_submodel(doc, ids, "part")
    held = _held(doc, key)
    rows = [i for i, item in enumerate(held.placed) if item.key in set(ids)] if held is not None else []
    if rows:
        middle = (held.lows[rows].min(axis=0) + held.highs[rows].max(axis=0)) / 2
    else:
        spots = _spots(doc.model, ids)
        middle = (spots.min(axis=0) + spots.max(axis=0)) / 2
    world = _way_to(doc.model, key) @ np.append(middle, 1.0)
    return [round(float(v), 3) + 0.0 for v in camera.ldraw(world[:3])]


def aimed_at(doc, part=None, point=None, selection=None, axes=None) -> tuple[list[float], str]:
    if sum((part is not None, point is not None, bool(selection))) > 1:
        raise CommandError("part, point and selection: give one of them.")
    if point is not None:
        return placed(point, "point", axes), "point"
    placed(None, "point", axes)
    if part is not None:
        args.placement(doc, part, "part")
        return middle_of(doc, [part]), "part"
    chosen = doc.selection() if selection is not False else []
    if chosen:
        return middle_of(doc, chosen), "selection"
    if selection:
        raise CommandError("selection: nothing is selected, so there is nothing to aim at.")
    return camera.ldraw(ball(doc)[0]).round(3).tolist(), "model"
