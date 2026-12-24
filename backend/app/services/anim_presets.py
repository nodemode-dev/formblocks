from __future__ import annotations

from app.services.play import KINDS


def _recipe(**given) -> dict:
    came = given.pop("come", (0, 0, 0))
    space = given.pop("space", "view")
    base = {
        "order": "build", "group": "part", "each": 0.8, "overlap": 0.8, "pause": 0.0,
        "from": {"across": float(came[0]), "up": float(came[1]), "toward": float(came[2]), "space": space},
        "outward": 0.0, "scatter": 0.0, "spiral": 0.0, "spin": 0.0, "tip": 0.0, "size": 1.0, "opacity": 1.0, "ease": "out", "edges": "part", "dim": 0.0, "ghost": False,
    }
    return base | {k: float(v) if isinstance(v, int) and not isinstance(v, bool) else v for k, v in given.items()}


NEAREST = {
    "rain": _recipe(each=1.1, overlap=0.8, come=(0, 320, 0), ease="bounce"),
    "steps": _recipe(group="step", each=0.7, overlap=0, pause=0.35, come=(0, 80, 0), opacity=0),
    "exploded": _recipe(each=1.4, overlap=0.9, outward=260, come=(0, 60, 0), ease="in-out", ghost=True),
    "macro": _recipe(each=0.9, overlap=0, pause=0.15, come=(0, 70, 0)),
    "flipbook": _recipe(group="step", each=0.3, overlap=0, pause=0.6, ease="linear", edges="accent", dim=0.55),
    "layers": _recipe(order="bottom-up", group="layer", each=0.6, overlap=0, pause=0.05, come=(0, -40, 0), opacity=0),
    "spiral": _recipe(each=1.6, overlap=0.85, come=(0, 260, 0), outward=220, spiral=1.25),
    "grow": _recipe(order="bottom-up", each=0.8, overlap=0.7, size=0),
    "scatter": _recipe(each=1.2, overlap=0.8, scatter=260, outward=80, spin=180, ease="in-out"),
    "wire": _recipe(each=0.9, overlap=0.75, opacity=0, edges="accent", ghost=True),
    "orbit": _recipe(each=1.1, overlap=0.8, come=(0, 320, 0), ease="bounce"),
    "colours": _recipe(order="colour", group="colour", each=1.0, overlap=0, pause=0.25, come=(0, 220, 0), spin=180),
    "rewind": _recipe(each=0.9, overlap=0.8, come=(0, 320, 0), opacity=0, ease="out"),
    "slide": _recipe(each=0.9, overlap=0.75, come=(-380, 0, 0), opacity=0),
    "pop": _recipe(each=0.45, overlap=0.8, size=0, ease="back"),
}
REVERSED = ("rewind",)


def _type(tid: str, name: str, description: str, **recipe) -> dict:
    return {"id": tid, "name": name, "description": description, "builtIn": True, "recipe": _recipe(**recipe)}


TYPES = [
    _type("snowfall", "Snowfall", "Parts drift down slowly from all over, turning a little, and settle softly.", order="random", each=2.6, overlap=0.93, come=(0, 380, 0), scatter=140, spin=90, tip=25, opacity=0, ease="out"),
    _type("magnet", "Magnet", "Parts hang around the model, then snap in faster and faster, middle first.", order="inside-out", each=1.5, overlap=0.88, outward=170, ease="in", edges="accent"),
    _type("domino", "Domino", "Parts tip over into place one after another from left to right.", order="left-right", each=0.7, overlap=0.85, come=(-24, 30, 0), space="model", tip=90, ease="bounce"),
    _type("curtain", "Curtain", "The model is let down layer by layer from the top, like a curtain.", order="top-down", group="layer", each=1.0, overlap=0.5, come=(0, 36, 0), opacity=0, ease="in-out"),
    _type("whirl", "Whirl", "Parts spin out of nothing in a tight whirl round the model.", each=2.0, overlap=0.9, outward=150, spiral=0.75, spin=360, size=0.4, opacity=0, ease="in-out"),
    _type("float-in", "Float in", "Parts float in from the viewer's side, one step at a time, without a bump.", group="step", each=1.8, overlap=0.55, come=(0, 50, 240), opacity=0, ease="in-out"),
    _type("fold-down", "Fold down", "Parts swing down from the outside in and spring into place.", order="outside-in", each=1.1, overlap=0.85, come=(0, 90, 0), outward=60, tip=-120, ease="spring"),
    _type("shuffle", "Shuffle", "Parts hop in from scattered places in no order at all.", order="random", each=0.9, overlap=0.88, come=(0, 40, 0), scatter=320, spin=270, ease="back"),
    _type("wave", "Wave", "A wave runs from front to back and lifts every part up into place.", order="front-back", each=1.0, overlap=0.92, come=(0, -120, 0), size=0.2, opacity=0, ease="spring"),
    _type("blueprint", "Blueprint", "The whole model shows as faint outlines, and each step fills in with its edges lit.", group="step", each=0.9, overlap=0, pause=0.25, opacity=0, ease="in-out", edges="accent", ghost=True),
    _type("assembly-line", "Assembly line", "Each step's parts ride in together from one side while earlier steps dim.", group="step", each=1.1, overlap=0.1, pause=0.15, come=(-420, 0, 0), ease="in-out", dim=0.3),
]


def _clip(kind: str, length: float, steps=None, hold: float = 0.0, reverse: bool = False, join: str = "cut", seconds: float = 0.0) -> dict:
    return {
        "id": "", "type": kind, "scope": {"what": "steps", "steps": [float(steps[0]), float(steps[1])]} if steps else {"what": "all"},
        "length": float(length), "speed": 1.0, "reverse": reverse, "delay": 0.0, "hold": float(hold), "join": {"how": join, "seconds": float(seconds)},
    }


def _orbit(start: float, length: float, turns: float, height: float, distance: float = 1.0, ease: str = "linear", blend: float = 0.8) -> dict:
    return {"id": "", "start": float(start), "length": float(length), "ease": ease, "blend": float(blend), "source": {"kind": "orbit", "turns": float(turns), "height": float(height), "distance": float(distance)}}


def _follow(start: float, length: float, distance: float, blend: float = 0.8) -> dict:
    return {"id": "", "start": float(start), "length": float(length), "ease": "in-out", "blend": float(blend), "source": {"kind": "follow", "distance": float(distance)}}


def _preset(pid: str, name: str, description: str, clips: list, moves: list, loop: bool = False, end: float = 1.0) -> dict:
    clips = [c | {"id": "c%d" % (n + 1)} for n, c in enumerate(clips)]
    moves = [m | {"id": "m%d" % (n + 1), "blend": m["blend"] if m["start"] else 0.0} for n, m in enumerate(moves)]
    return {
        "id": pid, "name": name, "description": description, "builtIn": True,
        "animation": {"id": pid, "name": name, "clips": clips, "camera": moves, "loop": loop, "endHold": float(end)},
        "types": [],
    }


PRESETS = [
    _preset("showcase", "Showcase", "The model floats together, then the camera makes one slow turn round it.",
            [_clip("custom:float-in", 9, hold=0.5), _clip("still", 11.5)],
            [_orbit(0, 9.5, 0.3, 28, 1.05), _orbit(9.5, 8.5, 0.85, 20, 0.95, "linear", 1.5), _orbit(18, 3, 0.1, 20, 0.95, "out", 0)]),
    _preset("quick-build", "Quick build", "The whole build in five seconds, with parts popping in.",
            [_clip("pop", 5)], [_orbit(0, 5, 0.12, 28, 0.95)], end=1.5),
    _preset("build-and-back", "Build and take apart", "The parts rain down, the model stands a moment, then comes apart again. Made to loop.",
            [_clip("rain", 8), _clip("still", 2), _clip("rewind", 7)], [_orbit(0, 17, 1, 25, 1.05)], loop=True, end=0.5),
    _preset("step-tour", "Step tour", "Step by step with the camera close to what is new, then a look at the whole model.",
            [_clip("steps", 16), _clip("still", 5)], [_follow(0, 16, 2.2), _orbit(16, 5, 0.25, 25, 0.95, "in-out", 1.5)]),
    _preset("drone", "Drone fly-round", "The model rises layer by layer while the camera flies low round it, then climbs above it.",
            [_clip("layers", 10), _clip("still", 8)], [_orbit(0, 10, 1.25, 12, 1.1), _orbit(10, 8, 0.35, 50, 0.95, "out", 3)]),
    _preset("close-up", "Close-up assembly", "The camera stays close while parts snap in one by one, then pulls back.",
            [_clip("macro", 24), _clip("still", 4)], [_orbit(24, 4, 0.25, 25, 0.95, "in-out", 1.5)]),
    _preset("social-loop", "Loop for social", "Eight seconds that start and end on nothing: grow, one turn, gone. Loops without a jump.",
            [_clip("grow", 4), _clip("still", 2), _clip("pop", 2, reverse=True)], [_orbit(0, 8, 1, 22, 0.95, "linear", 0)], loop=True, end=0),
    _preset("manual-style", "Manual style", "Turns the steps like the pages of a manual, with new parts outlined and the camera still.",
            [_clip("flipbook", 14), _clip("still", 2)], []),
    _preset("three-acts", "Three acts", "One build in three ways: the first steps rain down, the middle spirals in, the last pops into place.",
            [_clip("rain", 5, (0, 0.34)), _clip("spiral", 5, (0.34, 0.67), join="overlap", seconds=0.5), _clip("pop", 4, (0.67, 1)), _clip("still", 4)],
            [_orbit(0, 13.5, 0.5, 26, 1.05), _orbit(13.5, 4, 0.12, 18, 0.95, "out", 1.5)]),
]

KIND_NAMES = {k: name for k, name, _ in KINDS}
