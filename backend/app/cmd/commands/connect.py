import time

import numpy as np

from app.cmd import args, fitting
from app.cmd.registry import CommandError, Param, command
from app.mesh import from_scene
from app.connect import OverlapSettings, check_model, table
from app.core import settings
from app.library import NoLibrary
from app.services import connect_host


@command(
    "part.connectors",
    "Part Connectors",
    "List a library part's connectors as the connection model derives them: kind, position, axis, ref, length, index and where each came from, with the counts, the body box and the footprint; kind keeps only connectors of one kind.",
    params=(
        Param("part", "string", "The part's file name, such as 3001.dat (3001 is read as 3001.dat).", True, args.NAME_MAX),
        Param("kind", "string", "Only connectors of this kind, such as stud, anti_stud, clip, bar, hinge_click_1, pin, pin_friction, pin_hole, axle or axle_hole; every kind when left out. Counts always cover every kind.", False, args.NAME_MAX),
    ),
    kind="read",
)
def connectors(doc, part: str, kind: str | None = None) -> dict:
    name = part.strip()
    if "." not in name.replace("\\", "/").rsplit("/", 1)[-1]:
        name += ".dat"
    try:
        info = connect_host.service().info(name)
    except NoLibrary:
        raise CommandError(fitting.NO_LIBRARY) from None
    counts: dict[str, int] = {}
    for c in info.connectors:
        counts[c.kind] = counts.get(c.kind, 0) + 1
    wanted = None if kind is None or not kind.strip() else kind.strip()
    if wanted is not None and wanted not in connect_host.service().registry.names():
        raise CommandError("kind: %s is not a connector kind; the kinds are %s." % (wanted, ", ".join(connect_host.service().registry.names())))
    return {
        "part": info.name,
        "found": info.found,
        "description": info.description,
        "connectors": [c.as_dict() | {"index": i} for i, c in enumerate(info.connectors) if wanted is None or c.kind == wanted],
        "counts": counts,
        "shape": info.shape.as_dict(),
        "missing": list(info.missing),
        "table": table(info),
    }


@command(
    "part.fit",
    "Fit Part",
    "Answer where a part would go and which connectors it would join, from a position, a placement to seat on, or a pointer ray, with snapping, the grid step and the overlap check as set; changes nothing."
    " Position and rotation are in LDraw axes (-Y up); a pointer ray is in the window's scene axes (+Y up), as for every command that takes one.",
    params=(
        Param("part", "string", "The part's file name, such as 3001.dat (3001 is read as 3001.dat).", True, args.NAME_MAX),
        args.rotation_param(),
        args.vector_param("position", "The raw position in LDU to seat or move to the grid from.", False),
        fitting.on_param(),
        args.vector_param("origin", "The pointer ray's start in LDU in the window's scene axes (+Y up), with direction.", False),
        args.vector_param("direction", "The pointer ray's direction in the window's scene axes (+Y up), with origin.", False),
        args.ids_param("Placements being moved, which the part neither seats on nor is blocked by.", False),
        args.submodel_param(),
        fitting.snap_param(),
    ),
    kind="read",
)
def fit(doc, part: str, rotation=None, position=None, on=None, origin=None, direction=None, ids=None, submodel=None, snap=None) -> dict:
    key = args.submodel(doc, submodel)
    name = args.part_name(doc, part)
    if doc.model.find(name) is not None:
        raise CommandError("part: %s is a submodel; part.fit seats library parts." % name)
    info = fitting.library_info(name)
    if (origin is None) != (direction is None):
        raise CommandError("origin and direction: give both for a pointer ray, or neither.")
    if origin is not None:
        origin, direction = (from_scene(np.array([v], dtype=np.float64))[0].tolist() for v in (origin, direction))
    found = fitting.where(doc, key, info, args.rotation(rotation), position=position, on=on, origin=origin, direction=direction, snap=snap, exclude=ids or ())
    return {"part": name} | found.as_dict()


@command(
    "overlap.check",
    "Check Overlaps",
    "List each pair of overlapping placements, for the given placements or the whole model: two parts whose real shapes cut more than 1 LDU into each other, with the depth in LDU and the shared volume in cubic LDU."
    " Parts joined through seated connectors never count. Nested pairs, one part sitting in another's hollow by design, are counted apart in nested_count and listed under nested when asked.",
    params=(
        args.ids_param("Placement ids to check against their neighbours; every placement of every submodel when left out."),
        Param("nested", "boolean", "true to list nested pairs too, false to list only real overlaps; the overlap_nested setting when left out.", False),
    ),
    kind="read",
)
def overlap_check(doc, ids=None, nested=None) -> dict:
    m = doc.model
    chosen = args.ids(doc, ids) if ids else None
    keys = m.keys() if chosen is None else sorted({m.where(pid)[0] for pid in chosen}, key=m.keys().index)
    listed = settings.store().get()["overlap_nested"] if nested is None else bool(nested)
    started = time.perf_counter()
    pairs: list[dict] = []
    apart: list[dict] = []
    try:
        for key in keys:
            found = check_model(connect_host.hash_of(m, key), OverlapSettings(enabled=True), only=chosen, nested=True)
            for o in found:
                row = {"submodel": m.name_of(key)} | o.as_dict() | {"parts": [m.placement(o.a)["part"], m.placement(o.b)["part"]]}
                (pairs if o.kind == "overlap" else apart).append(row)
    except NoLibrary:
        raise CommandError(fitting.NO_LIBRARY) from None
    out = {"checked": len(chosen) if chosen is not None else len(m.all_ids()), "overlaps": pairs, "count": len(pairs), "nested_count": len(apart), "nested_listed": listed}
    if listed:
        out["nested"] = apart
    return out | {"ms": round((time.perf_counter() - started) * 1000, 1)}
