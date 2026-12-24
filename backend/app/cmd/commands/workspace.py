from app.cmd.registry import CommandError, Param, command, precheck
from app.doc import events
from app.services.picture import NO_WINDOW, broker

NAMES = ("build", "scene", "animate", "manual")


def _name(value) -> str:
    chosen = (value or "").strip().lower()
    if chosen not in NAMES:
        raise CommandError("name is one of %s." % ", ".join(NAMES))
    return chosen


@command(
    "workspace.show",
    "Show Workspace",
    "Show one of the window's workspaces to the person: build to place parts, scene for lights, cameras and display, animate for animations, camera moves and videos, manual for the building manual. The model, the selection and the camera stay as they are. Needs the window open.",
    params=(Param("name", "string", "build, scene, animate or manual.", True, 12),),
    kind="read",
)
def show(doc, name: str) -> dict:
    chosen = _name(name)
    if not broker.window_open():
        raise CommandError(NO_WINDOW)
    events.to_windows({"type": "workspace", "action": "show", "name": chosen})
    return {"name": chosen}


@precheck("workspace.show")
def show_first(doc, name: str) -> None:
    _name(name)
    if not broker.window_open():
        raise CommandError(NO_WINDOW)
