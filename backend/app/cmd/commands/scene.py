from app.cmd.registry import CommandError, Param, command
from app.doc import camera, events, lights, scene
from app.doc.tabs import tabs

_TOLD: dict = {"tab": None, "seen": None}


def _seen(doc) -> tuple:
    project = doc.model.meta.get("project") or {}
    return project.get("lights"), project.get("views"), project.get("scene")


def _heard(message: dict) -> None:
    if message.get("type") not in ("doc", "tabs"):
        return
    held = tabs()
    doc = held.docs.get(held.active_id)
    if doc is None:
        return
    now = _seen(doc)
    if (doc.tab, now) == (_TOLD["tab"], _TOLD["seen"]):
        return
    _TOLD["tab"], _TOLD["seen"] = doc.tab, now
    events.publish({"type": "scene", "revision": doc.revision})


events.subscribe(_heard)


@command("scene.state", "Scene", "Answer everything that lights and frames the open model in one go: its lights, its cameras (the saved views) and its scene settings, in LDraw axes and in the window's axes.", read_only=True)
def state(doc) -> dict:
    return {"lights": lights.listed(doc.model), "cameras": [camera.view_answer(v) for v in camera.views_of(doc.model)], "settings": scene.settings_of(doc.model)}


@command("scene.get", "Scene Settings", "Answer the model's scene settings: the built-in studio light, ambient light, exposure, shadows, background, and whether the model's own lights are in use.", read_only=True)
def get(doc) -> dict:
    return {"settings": scene.settings_of(doc.model)}


@command(
    "scene.set",
    "Change Scene Settings",
    "Change how the model is lit; only what is given changes, and the settings are kept in the model's file. One undo step.",
    params=(
        Param("studio", "boolean", "Keep the built-in studio light on beside the model's own lights.", False),
        Param("ambient", "number", "Light from everywhere, 0 to 200 percent of the usual.", False),
        Param("exposure", "number", "Brighter or darker as a whole, -3 to 3; each 1 doubles or halves the light.", False),
        Param("shadows", "string", "off, low, medium or high quality.", False, 10),
        Param("background", "string", "What stands behind the model in the view, and in pictures and videos whose own background is scene: display for the Display panel's choice, studio, sky, dark or white.", False, 10),
        Param("lights", "boolean", "Whether the model's own lights light it. A model made before 0.33.0 starts with them off, so it looks as it did, until a light is changed.", False),
    ),
)
def change(doc, **given) -> dict:
    chosen = {k: v for k, v in given.items() if v is not None}
    if not chosen:
        raise CommandError("Give at least one of studio, ambient, exposure, shadows, background or lights.")
    try:
        settings = scene.change(doc.model, chosen)
    except scene.SceneProblem as err:
        raise CommandError(str(err)) from None
    doc.label = "Change scene settings"
    return {"settings": settings}
