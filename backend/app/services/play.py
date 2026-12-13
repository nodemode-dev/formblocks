from app.doc import files

KINDS = [
    ("rain", "Rain Down", "Every part falls from above into its place in building order and settles with a small bounce."),
    ("steps", "Step by Step", "Each building step's parts drop in together, with a pause between steps; the label names the step."),
    ("exploded", "Exploded View", "The model starts exploded outward from its middle and every part slides home, the exploded view closing up."),
    ("macro", "Macro Assembly", "The camera flies close to each part as it arrives, one part at a time, then pulls back to the whole model."),
    ("flipbook", "Manual Flipbook", "Like turning a manual's pages: each step appears at once with earlier steps faded and the new parts outlined."),
    ("layers", "Layer Sweep", "The model rises from the ground one plate height at a time, lowest layer first."),
    ("spiral", "Spiral In", "Parts fly in on a spiral round the model, turning as they come down."),
    ("grow", "Grow", "Parts grow from nothing where they stand, bottom of the model first."),
    ("scatter", "Scatter and Gather", "Every part starts scattered on the ground round the model and hops into place in building order."),
    ("wire", "Wireframe to Solid", "The whole model is drawn as edges first, and each part fills in with its colour in building order."),
    ("orbit", "Orbit Cinematic", "The parts rain down while the camera makes one full turn round the model."),
    ("colours", "Colour Sort", "Parts arrive colour by colour, the most used colour first, spinning down together."),
    ("rewind", "Rewind", "Disassembly: the finished model comes apart in reverse building order, each part lifting away."),
    ("slide", "Conveyor Slide", "Parts slide in from the left of the view in building order."),
    ("pop", "Pop In", "Parts pop into place with a springy overshoot, quickly, in building order."),
]
IDS = [k[0] for k in KINDS]
SPEED_MIN = 0.25
SPEED_MAX = 4.0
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
