from app.cmd.registry import CommandError, Param, command
from app.doc import camera, events, lights, scene
from app.doc.tabs import tabs
from app.services import environments, materials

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


@command("scene.environments", "Environments", "List the photographed places a model can stand in: id, name, kind (studio, nature, sunset, night, indoor or city) and who took it. scene.set takes the id as environment.", read_only=True)
def every_environment(doc) -> dict:
    return {"environments": [{k: v for k, v in e.items() if k != "level"} for e in environments.listed()]}


@command(
    "scene.set",
    "Change Scene Settings",
    "Change how the model is lit; only what is given changes, and the settings are kept in the model's file. One undo step.",
    params=(
        Param("studio", "boolean", "Keep the built-in studio light on beside the model's own lights.", False),
        Param("ambient", "number", "Light from everywhere, 0 to 200 percent of the usual.", False),
        Param("exposure", "number", "Brighter or darker as a whole, -3 to 3; each 1 doubles or halves the light.", False),
        Param("shadows", "string", "off, low, medium or high quality.", False, 10),
        Param("background", "string", "What stands behind the model in the view, and in pictures and videos whose own background is scene: display for the Display panel's choice, studio, sky, dark, white, or environment for the photographed place chosen as environment.", False, 11),
        Param("lights", "boolean", "Whether the model's own lights light it. A model made before 0.33.0 starts with them off, so it looks as it did, until a light is changed.", False),
        Param("environment", "string", "A photographed place whose light falls on the model from all round, an id from scene.environments, or none. It takes the place of the studio light and of ambient; the model's own lights stay.", False, 60),
        Param("environment_turn", "number", "The environment turned round the model, 0 to 360 degrees.", False),
        Param("environment_light", "number", "How bright the environment is, 0 to 400 percent.", False),
        Param("floor", "string", "What the model stands on: none, plain, checker, or a material's id from material.list, such as form/basket_parquet_oak.", False, 90),
        Param("floor_colour", "string", "The colour of a plain floor and of the first squares of a checker, as #RRGGBB.", False, 7),
        Param("floor_second", "string", "The colour of a checker's other squares, as #RRGGBB.", False, 7),
        Param("floor_gloss", "number", "How shiny a plain or checker floor is, 0 to 100 percent; from about 50 on it mirrors the model, in the view and in Render Image.", False),
        Param("floor_size", "number", "How large one square of a checker or one tile of a material floor is, in LDU.", False),
        Param("glow", "number", "How strongly all glowing parts shine, 0 to 400 percent.", False),
        Param("halo", "number", "How strong the soft shine round glowing parts is, 0 to 400 percent.", False),
        Param("halo_size", "number", "How far that shine reaches, 25 to 400 percent.", False),
        Param("glow_light", "number", "How much glowing parts light what stands round them in the view, 0 to 400 percent; the brightest four do. Render Image works this out for every one, whatever is set here.", False),
    ),
)
def change(doc, **given) -> dict:
    chosen = {k: v for k, v in given.items() if v is not None}
    if not chosen:
        raise CommandError("Give at least one setting to change.")
    try:
        chosen = {k: scene.CLEAN[k](v) for k, v in chosen.items()}
        if chosen.get("environment") and chosen["environment"] not in environments.names():
            raise CommandError("environment: there is no %s; scene.environments lists the ones there are." % chosen["environment"])
        if "/" in chosen.get("floor", "") and not materials.known(chosen["floor"]):
            raise CommandError("floor: there is no material %s on this computer; material.list finds the ones there are." % chosen["floor"])
        settings = scene.change(doc.model, chosen)
    except scene.SceneProblem as err:
        raise CommandError(str(err)) from None
    doc.label = "Change scene settings"
    return {"settings": settings}
