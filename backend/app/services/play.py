from app.doc import files

KINDS = [
    ("rain", "Rain Down", "Every part falls from above into its place in building order and settles with a small bounce."),
    ("steps", "Step by Step", "Each building step's parts settle in one after another, with a pause between steps; the label names the step."),
    ("exploded", "Exploded View", "The model opens out into an exploded view as the camera pulls back, waits a moment, then closes up from the bottom."),
    ("macro", "Macro Assembly", "The camera stays close to the parts as they arrive, then pulls back to the whole model."),
    ("flipbook", "Manual Flipbook", "Like turning a manual's pages: each step fades in with its parts outlined while the earlier steps turn see-through; the last page brings everything back."),
    ("layers", "Layer Sweep", "The model rises from the ground one layer at a time, lowest first."),
    ("spiral", "Spiral In", "Parts fly in on a spiral round the model, turning as they come down."),
    ("grow", "Grow", "Parts grow from nothing where they stand, bottom of the model first."),
    ("scatter", "Scatter and Gather", "Every part starts scattered on the ground round the model and hops into place in building order."),
    ("wire", "Wireframe to Solid", "The whole model is drawn as edges first, then each part fills in with its colour, bottom first."),
    ("orbit", "Orbit Cinematic", "The parts rain down while the camera makes one full turn round the model."),
    ("colours", "Colour Sort", "Parts arrive colour by colour, the most used colour first and bottom first in each; the parts still to come show as faint outlines."),
    ("rewind", "Rewind", "Disassembly: the finished model waits a moment, then comes apart from the last part placed, each one lifting away, until one part is left."),
    ("slide", "Conveyor Slide", "Parts slide in from the left of the view in building order."),
    ("pop", "Pop In", "Parts pop up where they stand with a small springy overshoot, quickly, in building order."),
]
IDS = [k[0] for k in KINDS]
SPEED_MIN = 0.25
SPEED_MAX = 4.0
HOLD = 2.0
HOLD_MAX = 5.0
LENGTH_MIN = 1.0
LENGTH_MAX = 120.0
WEBM = b"\x1a\x45\xdf\xa3"


class PlayProblem(ValueError):
    pass


def video_path(given: str, field: str = "path"):
    target = files.resolve(given, field)
    if target.suffix.lower() != ".webm":
        raise PlayProblem("%s must end in .webm, not %s." % (field, target.suffix or "no extension"))
    return target


def write_webm(given: str, data: bytes, field: str = "path") -> dict:
    if not data.startswith(WEBM):
        raise PlayProblem("The video is not a WebM file.")
    target = video_path(given, field)
    files.write(target, data, field)
    return {"written": str(target), "bytes": len(data)}
