from app.cmd.registry import CommandError, Param, command
from app.core import settings

CHOICES = settings.DISPLAY_CHOICES


def _words(key: str) -> str:
    return ", ".join(CHOICES[key])


@command(
    "view.display",
    "Display",
    "Change how the viewport draws the model: the background, the render style, the selection highlight, the lighting, whether the ground grid and the axes are drawn, and smooth shading. Only what is given changes; kept as the person's setting, never in the model, and pictures follow it.",
    params=(
        Param("background", "string", f"One of {_words('background')}; solid and gradient use colour.", False, 20),
        Param("colour", "string", "The background colour for solid, or the top of gradient, written #rrggbb.", False, 7),
        Param("style", "string", f"One of {_words('style')}: edges is shaded with edge lines, flat is the even light of printed instructions, wireframe draws only the edges, xray draws every part see-through.", False, 20),
        Param("highlight", "string", f"How the selection is shown: {_words('highlight')}.", False, 20),
        Param("lighting", "string", f"One of {_words('lighting')}.", False, 20),
        Param("grid", "boolean", "Draw the ground grid.", False),
        Param("axes", "boolean", "Draw the X and Z axis lines on the ground.", False),
        Param("smooth", "boolean", "Smooth shading: curved surfaces (studs, round bricks, arches, slopes' curves) are shaded smoothly across their facets, while corners the library marks with edge lines, and any bend sharper than 60 degrees, stay sharp. false shades every facet flat.", False),
        Param("colour2", "string", "The bottom of gradient, written #rrggbb, or auto for a darker shade of colour.", False, 7),
        Param("brightness", "integer", "How strong the lighting is, in percent from 50 to 200; 100 is the preset as it comes.", False),
        Param("edges", "string", f"The colour of edge lines: {_words('edges')}; part uses each part's own LDraw edge colour.", False, 8),
        Param("grid_colour", "string", "The grid's colour written #rrggbb, or theme for the theme's.", False, 7),
        Param("grid_strength", "integer", "How strongly the grid is drawn, in percent from 10 to 100.", False),
        Param("grid_major", "integer", "Studs between the grid's stronger lines: 4, 8, 10, 16, 32 or 48 (16, 32 and 48 match baseplates).", False),
        Param("ground", "boolean", "Fill the ground under the grid with ground_colour, fading out with distance.", False),
        Param("ground_colour", "string", "The ground's colour, written #rrggbb.", False, 7),
        Param("cube", "boolean", "Show the view cube at the viewport's top right.", False),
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


@command("view.display_get", "Display Settings", "Read how the viewport draws the model: background, colour, style, highlight, lighting, grid, axes and smooth shading.", read_only=True)
def display_get(doc) -> dict:
    return settings.store().get()["display"]


@command("view.display_reset", "Reset Display", "Put every display setting back to its first value: the theme's background, shaded with edges, a tinted selection, studio lighting, grid, axes and smooth shading on.", kind="view")
def display_reset(doc) -> dict:
    return settings.store().update({"display": dict(settings.DISPLAY_DEFAULT)})["display"]
