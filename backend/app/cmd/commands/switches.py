from app.cmd import args
from app.cmd.registry import CommandError, Param, command
from app.core import settings


def _set(name: str, value, field: str) -> dict:
    try:
        now = settings.store().update({name: value})
    except settings.SettingsError as exc:
        raise CommandError(str(exc).replace(name, field, 1)) from None
    return {"snap": now["snap"], "grid_step": now["grid_step"], "overlap": now["overlap"], "overlap_nested": now["overlap_nested"], "overlap_marks": now["overlap_marks"], "show_connectors": now["show_connectors"], "ball_limits": now["ball_limits"], "floor": now["floor"], "transform_space": now["transform_space"]}


@command(
    "floor.set",
    "Floor",
    "Choose whether the ground stops parts. On, nothing moved or turned ends below the ground, a turn is lifted to rest on it and a turn about a hinge or ball stops at it; off, the ground only holds parts set on it, a turn is never lifted or stopped by it (so the pivot no longer rises while a part turns) and dragged parts may go below it. Kept as the person's setting.",
    params=(Param("on", "boolean", "true for the ground to stop parts, false to let them pass it."),),
    kind="view",
)
def floor_set(doc, on: bool) -> dict:
    return _set("floor", on, "on")


@command(
    "transform.space",
    "Transform Space",
    "Choose the axes the pivot dial's rings and the move handles follow: absolute, the model's X, up and Z, or relative, the last selected part's own axes as it is turned. part.pivot answers the axes in use. Kept as the person's setting.",
    params=(Param("space", "string", "absolute or relative.", True, 10),),
    kind="view",
)
def transform_space(doc, space: str) -> dict:
    return _set("transform_space", space, "space")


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
    "Choose the grid step: stud (20 LDU across, 8 up), plate (10 across, 8 up), fine (1 and 1) or free (no rounding: a dragged part goes exactly where the pointer puts it, and an arrow nudge moves 1 LDU). Kept as the person's setting.",
    params=(Param("step", "string", "stud, plate, quarter, fine or free.", True, 10),),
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
    "joint.ball_limits",
    "Ball Socket Limits",
    "Choose whether a ball turns only as far as its socket allows. On (the first value), a ball in a joint-8 friction socket (joint8socket1 or joint8socket3, as the library draws them) swings 35 degrees either way while level, turns through the socket's slot to upright, and upright leans at most 5 degrees to the side; a turn or join past that is refused with a sentence and the join tool tries allowed ways first. Free sockets and tow ball sockets have no limit. Off, every turn about the ball is allowed and only the overlap check stops one. Kept as the person's setting; ask before changing it.",
    params=(Param("on", "boolean", "true to hold balls to their sockets' limits, false to let them turn freely."),),
    kind="view",
)
def ball_limits_set(doc, on: bool) -> dict:
    return _set("ball_limits", on, "on")


@command(
    "part.ball_leans",
    "Ball Joint Angles",
    "For each ball joint the placements sit in whose socket has a limit, answer the holder, the ball's rise from level and sideways lean in degrees, the lean the socket allows at that rise, and whether it is within the limit; an empty list when none has a limited socket.",
    params=(args.ids_param(),),
    kind="read",
)
def ball_leans(doc, ids: list | None = None) -> dict:
    from app.cmd import fitting, placing

    chosen = args.ids(doc, ids)
    moves = {pid: (doc.model.placement(pid)["rotation"], doc.model.placement(pid)["position"]) for pid in chosen}
    found = placing.leans_of(doc, moves, fitting.stamp_of(doc))
    return {"joints": [{"part": pid, "with": other, "socket_of": holder, "rise": seen.rise, "side": seen.side, "allowed": seen.allowed, "within": seen.within} for pid, other, holder, seen in found], "limits_on": settings.store().get()["ball_limits"]}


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


@command(
    "overlap.marks",
    "Overlap Marks",
    "Choose whether the window outlines parts that overlap another while the overlap check is on: true outlines them (the default), false leaves them unmarked."
    " Moves into another part are still refused while the check is on; overlap.check still lists the pairs. Kept as the person's setting.",
    params=(Param("on", "boolean", "true to outline overlapping parts, false to leave them unmarked."),),
    kind="view",
)
def overlap_marks(doc, on: bool) -> dict:
    return _set("overlap_marks", on, "on")
