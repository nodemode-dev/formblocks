from app.cmd.commands import picture as pictures
from app.cmd.registry import CommandError, Param, command, precheck
from app.core import settings
from app.services.picture import PictureProblem, broker

SAMPLES_MAX = 4096
WAIT_SECONDS = 1800.0


@command(
    "view.realistic_toggle",
    "Realistic Viewport On or Off",
    "Turn the realistic viewport off when it is on and on when it is off: ambient occlusion, light from a built-in studio environment, a soft shadow on the ground and plastic, transparent, chrome, metallic, pearl and rubber surfaces. Kept as the person's setting; pictures do not change.",
    kind="view",
)
def realistic_toggle(doc) -> dict:
    held = settings.store()
    now = dict(held.get()["display"])
    now["realistic"] = not now.get("realistic", False)
    return held.update({"display": now})["display"]


def _render_spec(doc, width, height, samples, background, ground, view, saved) -> dict:
    shown = settings.store().get()["display"]
    w = shown["render_width"] if width is None else width
    h = shown["render_height"] if height is None else height
    n = shown["render_samples"] if samples is None else samples
    if not 1 <= n <= SAMPLES_MAX:
        raise CommandError("samples is 1 to %d, not %d." % (SAMPLES_MAX, n))
    spec = pictures._spec(doc, w, h, None, background, ground, view, None, saved)
    return spec | {"render": {"samples": n}}


@command(
    "picture.render",
    "Render Image",
    "Render the view as a realistic PNG with path tracing in the open window: light bouncing between parts, soft shadows, and plastic, transparent, chrome, metallic, pearl and rubber surfaces, taking the asked number of samples per pixel, then write it. The window stays usable while it renders. Size and samples are the person's Render Image settings when left out. Needs the FormBlocks window open.",
    params=(
        Param("path", "string", "The full path of the PNG file to write, ending in .png.", True, 4096),
        Param("width", "integer", "The image's width in pixels, 16 to 8192; the Render Image setting when left out.", False),
        Param("height", "integer", "The image's height in pixels, 16 to 8192; the Render Image setting when left out.", False),
        Param("samples", "integer", "Samples per pixel, 1 to %d; the Render Image setting when left out." % SAMPLES_MAX, False),
        Param("background", "string", "scene for the view's own background, white, or transparent; scene when left out.", False, 12),
        Param("ground", "boolean", "Draw the ground's shadow under the model; true when left out.", False),
        Param("view", "string", "current for the camera as the person left it, or front, back, left, right, top, bottom, corner or back-corner fitted to the model; current when left out.", False, 12),
        Param("saved", "string", "A saved view's name, to render from that view; not given together with view.", False, 80),
    ),
    kind="file",
)
def render(doc, path: str, width=None, height=None, samples=None, background=None, ground=None, view=None, saved=None) -> dict:
    target = pictures._target(path, "path")
    spec = _render_spec(doc, width, height, samples, background, ground, view, saved)
    asked = dict(spec, step="shown", revision=doc.revision)
    try:
        with pictures._unlocked(doc):
            data = broker.ask(asked, WAIT_SECONDS)
    except PictureProblem as err:
        raise CommandError(str(err)) from None
    return pictures._write(str(target), data, "path") | {"samples": spec["render"]["samples"], "view": spec["view"], "background": spec["background"]}


@precheck("picture.render")
def render_first(doc, path: str, width=None, height=None, samples=None, background=None, ground=None, view=None, saved=None) -> None:
    pictures._target(path, "path")
    _render_spec(doc, width, height, samples, background, ground, view, saved)
    pictures._window()
