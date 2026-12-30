import math

import numpy as np

from app.cmd import aiming
from app.cmd.registry import CommandError, Param, command
from app.doc import camera, lights, scene

TURN_EACH = 70.0
RIG_NAMES = ", ".join(lights.RIGS)
NAME = Param("name", "string", "The light's name, compared without regard to capitals.", True, lights.NAME_MAX)
LIGHT_FIELDS = (
    Param("kind", "string", "point shines every way like a bulb, spot is a cone, sun is even light from one direction; a new light is a point when left out.", False, 10),
    Param("position", "array", "Where the light is, in LDraw units (-Y is up).", False, 3, items="number", min_items=3),
    Param("target", "array", "Where the light points, in LDraw units; its power is measured there.", False, 3, items="number", min_items=3),
    Param("power", "number", "How bright, 0 to 100, as the window's slider reads it: 50 lights a white surface at the target fully, whatever the distance. Not with intensity.", False),
    Param("intensity", "number", "How bright in physical units: candela for point and spot, lux for the sun, as glTF reads them. Not with power.", False),
    Param("colour", "string", "The light's colour as #RRGGBB.", False, 7),
    Param("angle", "number", "A spot's whole cone in degrees, 1 to 179.", False),
    Param("enabled", "boolean", "Whether the light is on.", False),
    Param("shadow", "boolean", "Whether the light casts shadows; the scene's own shadows setting must be on as well.", False),
    Param("softness", "number", "How soft its shadows and a spot's edge are, 0 for hard to 1 for the softest.", False),
    Param("range", "number", "How far a point or spot reaches, in LDU; 0 for no end.", False),
    Param("beam", "number", "How much a spot's cone shows in the air, as in mist or on a stage: 0 for clear air to 1 for the thickest. Render Image lets parts throw shadows through it.", False),
    aiming.axes_param(),
)


def _at(found: list[dict], name: str) -> int:
    at = lights.find(found, name)
    if at < 0:
        known = ", ".join(v["name"] for v in found) or "none yet"
        raise CommandError("name: there is no light called %s; the lights are %s." % (" ".join(str(name).split())[: lights.NAME_MAX], known))
    return at


def _name(text: str, field: str) -> str:
    try:
        return camera.clean_name(text, field)
    except camera.CameraProblem as err:
        raise CommandError(str(err)) from None


def _made(light: dict) -> dict:
    try:
        made = lights.clean(light)
    except (lights.LightProblem, TypeError, ValueError, OverflowError) as err:
        raise CommandError(str(err)) from None
    if made["kind"] != "point" and lights.reach(made) < 1.0:
        raise CommandError("position and target are at least 1 LDU apart, so the light has a direction.")
    return made


def _shaped(before: dict, given: dict) -> dict:
    given = {k: v for k, v in given.items() if v is not None}
    axes = given.pop("axes", None)
    for field in ("position", "target"):
        if field in given:
            given[field] = aiming.placed(given[field], field, axes)
    aiming.placed(None, "position", axes)
    power = given.pop("power", None)
    if power is not None and "intensity" in given:
        raise CommandError("power and intensity: give one of them, not both.")
    made = _made(before | given)
    if power is None and "intensity" not in given and made["kind"] != before["kind"]:
        power = lights.power_of(before)
    if power is not None:
        try:
            made["intensity"] = lights.intensity_for(made, power)
        except lights.LightProblem as err:
            raise CommandError(str(err)) from None
    return made


def _room(found: list[dict], more: int = 1) -> None:
    if len(found) + more > lights.LIGHTS_MAX:
        raise CommandError("A model holds at most %d lights." % lights.LIGHTS_MAX)


@command("lights.list", "Lights", "List the model's lights: name, kind, position, target, intensity, power, colour, angle, whether each is on, casts shadows, how soft and how far it reaches, in LDraw axes, and its places in the window's axes under scene. Lights are kept in the model file and exported to glTF and FormShot.", kind="read")
def lights_list(doc) -> dict:
    return {"lights": lights.listed(doc.model), "most": lights.LIGHTS_MAX}


@command(
    "lights.add",
    "Add Light",
    "Add a light to the model. With no position it is placed above and in front of the model, aimed at its middle and bright enough to see. One undo step.",
    params=(Param("name", "string", "The light's name; Point light, Spot light or Sun with a number when left out.", False, lights.NAME_MAX), *LIGHT_FIELDS),
)
def lights_add(doc, name=None, **given) -> dict:
    found = lights.lights_of(doc.model)
    kind = str(given.get("kind") or "point").strip().lower()
    if kind not in lights.KINDS:
        raise CommandError("kind is point, spot or sun, not %s." % kind)
    if name is None or not str(name).strip():
        name = lights.free_name(found, {"point": "Point light", "spot": "Spot light", "sun": "Sun"}[kind])
    name = _name(name, "name")
    if lights.find(found, name) >= 0:
        raise CommandError("name: there is already a light called %s." % name)
    _room(found)
    middle, radius = aiming.ball(doc)
    if given.get("target") is not None:
        middle = camera.scene(aiming.placed(given["target"], "target", given.get("axes")))
    turn = math.radians(TURN_EACH * len(found))
    x, y, z = lights.FRONT_LEFT
    direction = (x * math.cos(turn) + z * math.sin(turn), y, z * math.cos(turn) - x * math.sin(turn))
    position, target = lights.beside(direction, middle, max(radius * 2.6, 120.0))
    base = {"name": name, "kind": kind, "position": position, "target": target, "intensity": 1.0, "colour": "#FFFFFF", "angle": 45.0} | lights.MORE
    if given.get("power") is None and given.get("intensity") is None:
        given["power"] = lights.POWER_FULL
    made = _shaped(base, given | {"kind": kind})
    if given.get("angle") is None and given.get("position") is None:
        made["angle"] = lights.cone_over(lights.reach(made), radius)
    lights.set_lights(doc.model, found + [made])
    scene.light_up(doc.model)
    doc.label = "Add light %s" % made["name"]
    return {"light": lights.answer(made), "lights": len(found) + 1}


@command(
    "lights.set",
    "Change Light",
    "Change a light; only what is given changes, so position alone moves the light and keeps its target, and target alone turns it. One undo step.",
    params=(NAME, Param("rename", "string", "A new name.", False, lights.NAME_MAX), *LIGHT_FIELDS),
)
def lights_set(doc, name: str, rename=None, **given) -> dict:
    found = lights.lights_of(doc.model)
    at = _at(found, name)
    new = _name(rename, "rename") if rename is not None else found[at]["name"]
    if lights.find(found, new) not in (-1, at):
        raise CommandError("rename: there is already a light called %s." % new)
    made = _shaped(found[at] | {"name": new}, given)
    return _keep(doc, found, at, made, "Change light %s")


def _keep(doc, found: list[dict], at: int, made: dict, label: str) -> dict:
    if made != found[at]:
        found[at] = made
        lights.set_lights(doc.model, found)
        scene.start_drawing(doc.model)
        doc.label = label % made["name"]
    return {"light": lights.answer(made)}


@command("lights.aim", "Aim Light", "Turn a light to point at a part, at the middle of the selection, or at a place; the light stays where it is. One undo step.", params=(NAME, *aiming.aim_params("the light points")))
def lights_aim(doc, name: str, part=None, point=None, selection=None, axes=None) -> dict:
    found = lights.lights_of(doc.model)
    at = _at(found, name)
    target, what = aiming.aimed_at(doc, part, point, selection, axes)
    return _keep(doc, found, at, _made(found[at] | {"target": target}), "Aim light %s") | {"aimed": what}


@command(
    "lights.duplicate",
    "Duplicate Light",
    "Copy a light under a new name, a little to the side of the first. One undo step.",
    params=(NAME, Param("to", "string", "The copy's name; the first name with the next free number when left out.", False, lights.NAME_MAX)),
)
def lights_duplicate(doc, name: str, to=None) -> dict:
    found = lights.lights_of(doc.model)
    first = found[_at(found, name)]
    _room(found)
    new = lights.free_name(found, first["name"]) if to is None else _name(to, "to")
    if lights.find(found, new) >= 0:
        raise CommandError("to: there is already a light called %s." % new)
    position, target = np.asarray(first["position"]), np.asarray(first["target"])
    side = np.cross(target - position, (0.0, -1.0, 0.0))
    size = float(np.linalg.norm(side))
    side = side / size if size > 1e-6 else np.array((1.0, 0.0, 0.0))
    made = _made(first | {"name": new, "position": (position + side * max(lights.reach(first) * 0.25, 40.0)).tolist()})
    lights.set_lights(doc.model, found + [made])
    scene.start_drawing(doc.model)
    doc.label = "Duplicate light %s" % first["name"]
    return {"light": lights.answer(made), "lights": len(found) + 1}


@command(
    "lights.setup",
    "Light Setup",
    "Light the model with a ready-made set of lights placed to fit its size. With replace, the default, it takes the place of the lights there are and sets the scene's studio light, ambient light and exposure to suit; without, its lights are added and the scene stays as it is. One undo step.",
    params=(
        Param("rig", "string", "%s; built-in goes back to the studio light alone." % RIG_NAMES, True, 20),
        Param("replace", "boolean", "Take the place of the lights there are; true when left out.", False),
    ),
)
def lights_setup(doc, rig: str, replace=None) -> dict:
    chosen = "-".join(str(rig).lower().replace("_", " ").replace("-", " ").split())
    if chosen not in lights.RIGS:
        raise CommandError("rig is one of %s, not %s." % (RIG_NAMES, rig))
    fresh = replace is not False
    before = [] if fresh else lights.lights_of(doc.model)
    middle, radius = aiming.ball(doc)
    made = lights.rig(chosen, middle, radius, before)
    _room(before, len(made))
    lights.set_lights(doc.model, before + made)
    if fresh:
        scene.set_rig(doc.model, lights.RIGS[chosen]["scene"])
    if made:
        scene.light_up(doc.model)
    doc.label = "Light setup %s" % lights.RIGS[chosen]["title"]
    return {"rig": chosen, "added": [v["name"] for v in made], "lights": lights.listed(doc.model), "settings": scene.settings_of(doc.model)}


@command("lights.remove", "Remove Light", "Remove a light from the model. One undo step.", params=(NAME,))
def lights_remove(doc, name: str) -> dict:
    found = lights.lights_of(doc.model)
    gone = found.pop(_at(found, name))
    lights.set_lights(doc.model, found)
    doc.label = "Remove light %s" % gone["name"]
    return {"removed": gone["name"], "lights": len(found)}
