from app.cmd.registry import CommandError, command
from app.core import settings


def _answer(now: dict) -> dict:
    return {name: now[name] for name in ("snap", "grid_step", "angle_step", "overlap", "overlap_nested", "overlap_marks", "show_connectors", "floor", "transform_space")}


def _flip(name: str) -> dict:
    held = settings.store()
    try:
        return _answer(held.update({name: not held.get()[name]}))
    except settings.SettingsError as exc:
        raise CommandError(str(exc)) from None


def _next(name: str, order: tuple, step: int = 1) -> dict:
    held = settings.store()
    now = held.get()[name]
    at = order.index(now) if now in order else (-1 if step > 0 else 0)
    try:
        return _answer(held.update({name: order[(at + step) % len(order)]}))
    except settings.SettingsError as exc:
        raise CommandError(str(exc)) from None


@command("snap.toggle", "Snapping On or Off", "Turn snapping off when it is on and on when it is off, deciding from the engine's own setting, so two quick presses always end where they began. Kept as the person's setting.", kind="view")
def snap_toggle(doc) -> dict:
    return _flip("snap")


@command("overlap.toggle", "Overlap Check On or Off", "Turn the overlap check off when it is on and on when it is off, deciding from the engine's own setting, so two quick presses always end where they began. Kept as the person's setting.", kind="view")
def overlap_toggle(doc) -> dict:
    return _flip("overlap")


@command("floor.toggle", "Floor On or Off", "Turn the floor off when it is on and on when it is off. On, nothing moved or turned ends below the ground, a turn is lifted to rest on it and a turn about a hinge or ball stops at it; off, the ground only holds parts set on it, a turn is never lifted or stopped by it and dragged parts may go below it. Kept as the person's setting.", kind="view")
def floor_toggle(doc) -> dict:
    return _flip("floor")


@command("transform.toggle", "Absolute or Relative Transforms", "Switch the axes the pivot dial's rings and the move handles follow between absolute (the model's X, up and Z) and relative (the last selected part's own axes as it is turned). Kept as the person's setting.", kind="view")
def transform_toggle(doc) -> dict:
    return _next("transform_space", settings.TRANSFORM_SPACES)


@command("grid.prev", "Previous Grid Step", "Go back to the grid step before the engine's own: free, fine, plate, stud, then free again. Kept as the person's setting.", kind="view")
def grid_prev(doc) -> dict:
    return _next("grid_step", settings.GRID_STEPS, -1)


@command("angle.prev", "Previous Angle Step", "Go back to the angle step before the engine's own: 1, 5, 15, 22.5, 45, 90 degrees, then 1 again. Kept as the person's setting.", kind="view")
def angle_prev(doc) -> dict:
    return _next("angle_step", settings.ANGLE_STEPS, -1)


@command("view.connectors_toggle", "Connection Points On or Off", "Turn Show Connection Points off when it is on and on when it is off: whether the window rings the connectors of the part under the pointer with the select tool. Kept as the person's setting.", kind="view")
def connectors_toggle(doc) -> dict:
    return _flip("show_connectors")


@command("overlap.nested_toggle", "Nested Pairs On or Off", "Turn the reporting of nested pairs off when it is on and on when it is off, deciding from the engine's own setting. Kept as the person's setting.", kind="view")
def nested_toggle(doc) -> dict:
    return _flip("overlap_nested")


@command("overlap.marks_toggle", "Overlap Marks On or Off", "Turn the overlap marks off when they are on and on when they are off: whether the window outlines parts that overlap another while the overlap check is on. The check itself, which refuses a move into another part, is not changed. Kept as the person's setting.", kind="view")
def marks_toggle(doc) -> dict:
    return _flip("overlap_marks")


@command("grid.next", "Next Grid Step", "Go to the next grid step after the engine's own: stud, plate, quarter, fine, free, then stud again. Kept as the person's setting.", kind="view")
def grid_next(doc) -> dict:
    return _next("grid_step", settings.GRID_STEPS)


@command("angle.next", "Next Angle Step", "Go to the next angle step after the engine's own: 90, 45, 22.5, 15, 5, 1 degrees, then 90 again. Kept as the person's setting.", kind="view")
def angle_next(doc) -> dict:
    return _next("angle_step", settings.ANGLE_STEPS)
