from app.cmd.registry import CommandError, Param, command
from app.core import settings

CHOICES = settings.DISPLAY_CHOICES


def _words(key: str) -> str:
    return ", ".join(CHOICES[key])


@command(
    "view.display",
    "Display",
    "Change how the viewport draws the model: the background, the render style, the selection highlight, the lighting and whether the ground grid and the axes are drawn. Only what is given changes; kept as the person's setting, never in the model, and pictures follow it.",
    params=(
        Param("background", "string", f"One of {_words('background')}; solid and gradient use colour.", False, 20),
        Param("colour", "string", "The background colour for solid, or the top of gradient, written #rrggbb.", False, 7),
        Param("style", "string", f"One of {_words('style')}: edges is shaded with edge lines, flat is the even light of printed instructions, wireframe draws only the edges, xray draws every part see-through.", False, 20),
        Param("highlight", "string", f"How the selection is shown: {_words('highlight')}.", False, 20),
        Param("lighting", "string", f"One of {_words('lighting')}.", False, 20),
        Param("grid", "boolean", "Draw the ground grid.", False),
        Param("axes", "boolean", "Draw the X and Z axis lines on the ground.", False),
    ),
    kind="view",
)
def display(doc, **given) -> dict:
    held = settings.store()
    now = dict(held.get()["display"])
    now.update({k: v for k, v in given.items() if v is not None})
    try:
        return held.update({"display": now})["display"]
    except settings.SettingsError as exc:
        raise CommandError(str(exc).removeprefix("display.")) from None


@command("view.display_get", "Display Settings", "Read how the viewport draws the model: background, colour, style, highlight, lighting, grid and axes.", read_only=True)
def display_get(doc) -> dict:
    return settings.store().get()["display"]


@command("view.display_reset", "Reset Display", "Put every display setting back to its first value: the theme's background, shaded with edges, a tinted selection, studio lighting, grid and axes on.", kind="view")
def display_reset(doc) -> dict:
    return settings.store().update({"display": dict(settings.DISPLAY_DEFAULT)})["display"]
