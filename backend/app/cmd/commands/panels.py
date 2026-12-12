from app.cmd.registry import CommandError, Param, command
from app.core import settings


def _width(value):
    return None if value == 0 else value


@command(
    "view.panel_widths",
    "Panel Widths",
    "Set how wide the window's side panels are, in pixels: parts is the parts palette on the left, right the column with colours, the model tree and details. A wider parts panel shows more part pictures in a row. 0 puts a panel back to the window's own width; one left out keeps its width. Kept as the person's setting; ask before changing it.",
    params=(
        Param("parts", "integer", f"Width of the parts panel, {settings.SIDE_MIN} to {settings.SIDE_MAX}, or 0 for the window's own.", False),
        Param("right", "integer", f"Width of the right column, {settings.SIDE_MIN} to {settings.SIDE_MAX}, or 0 for the window's own.", False),
    ),
    kind="view",
)
def panel_widths(doc, parts: int | None = None, right: int | None = None) -> dict:
    held = settings.store()
    now = dict(held.get()["side_widths"])
    if parts is not None:
        now["parts"] = _width(parts)
    if right is not None:
        now["right"] = _width(right)
    try:
        return held.update({"side_widths": now})["side_widths"]
    except settings.SettingsError as exc:
        raise CommandError(str(exc).removeprefix("side_widths.")) from None


@command("view.panel_widths_get", "Panel Widths", "Read the widths of the window's side panels in pixels; null is the window's own width.", read_only=True)
def panel_widths_get(doc) -> dict:
    return settings.store().get()["side_widths"]
