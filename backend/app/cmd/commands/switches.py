from app.cmd.registry import CommandError, Param, command
from app.core import settings


def _set(name: str, value, field: str) -> dict:
    try:
        now = settings.store().update({name: value})
    except settings.SettingsError as exc:
        raise CommandError(str(exc).replace(name, field, 1)) from None
    return {"snap": now["snap"], "grid_step": now["grid_step"], "overlap": now["overlap"], "overlap_nested": now["overlap_nested"], "show_connectors": now["show_connectors"]}


@command(
    "snap.set",
    "Snapping",
    "Turn snapping on or off: with it on, a part being placed or moved seats on free compatible connectors within reach; with it off, it moves in grid steps only. Kept as the person's setting.",
    params=(Param("on", "boolean", "true to snap, false to move in grid steps only."),),
    kind="view",
)
def snap_set(doc, on: bool) -> dict:
    return _set("snap", on, "on")


@command(
    "grid.step",
    "Grid Step",
    "Choose the grid step: stud (20 LDU across, 8 up), plate (10 across, 8 up) or fine (1 and 1). Kept as the person's setting.",
    params=(Param("step", "string", "stud, plate or fine.", True, 10),),
    kind="view",
)
def grid_step(doc, step: str) -> dict:
    return _set("grid_step", step, "step")


@command(
    "overlap.set",
    "Overlap Check",
    "Turn the overlap check on or off: with it on, placing and moving never put a part where its real shape would cut more than 1 LDU into another's. Kept as the person's setting.",
    params=(Param("on", "boolean", "true to check, false to let parts share space."),),
    kind="view",
)
def overlap_set(doc, on: bool) -> dict:
    return _set("overlap", on, "on")


@command(
    "view.connectors",
    "Show Connection Points",
    "Choose whether the window rings the connectors of the part under the pointer whenever the select tool points at one (the join tool always does). Kept as the person's setting; ask before changing it.",
    params=(Param("on", "boolean", "true to ring connectors on hover, false to ring them in the join tool only."),),
    kind="view",
)
def connectors_set(doc, on: bool) -> dict:
    return _set("show_connectors", on, "on")


@command(
    "overlap.nested",
    "Nested Pairs",
    "Choose what the overlap check reports: false reports only real overlaps (the proposed default), true reports nested pairs too, parts that sit in another's hollow by design, such as a rim in its tyre or a pin in its hole."
    " Nested pairs never block placing or moving either way. Kept as the person's setting.",
    params=(Param("on", "boolean", "true to report nested pairs too, false to report only real overlaps."),),
    kind="view",
)
def overlap_nested(doc, on: bool) -> dict:
    return _set("overlap_nested", on, "on")
