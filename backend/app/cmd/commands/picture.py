from contextlib import contextmanager
from pathlib import Path

from app.cmd import args
from app.cmd.registry import CommandError, Param, command, precheck
from app.doc import camera, files
from app.services.picture import NO_WINDOW, SIDE_MAX, SIDE_MIN, PictureProblem, broker, png_path, write_png

BACKGROUNDS = ("scene", "white", "transparent")
VIEWS = ("current", "front", "back", "left", "right", "top", "bottom", "corner", "back-corner", "step")
SCALES = (1, 2, 4)
STEPS_MAX = 999
CAMERA_SHORT_SIDE = 1080

SIZE = (
    Param("width", "integer", "The picture's width in pixels, %d to %d; the view's own width times scale when left out." % (SIDE_MIN, SIDE_MAX), False),
    Param("height", "integer", "The picture's height in pixels, %d to %d; the view's own height times scale when left out." % (SIDE_MIN, SIDE_MAX), False),
    Param("scale", "integer", "1, 2 or 4: the view's own size times this, when width and height are left out; 1 when left out.", False),
)
LOOK = (
    Param("background", "string", "scene for the view's own background, white, or transparent; scene when left out.", False, 12),
    Param("ground", "boolean", "Draw the ground grid and the axes; true when left out.", False),
    Param("view", "string", "current for the camera as the person left it, front, back, left, right, top, bottom, corner or back-corner (the opposite corner) fitted to the model, or step for the step's own camera (the camera as left when the step has none); current when left out.", False, 12),
    Param("fade", "boolean", "Draw the parts of earlier steps faded so the step's own parts stand out; the window's own choice when left out.", False),
    Param("saved", "string", "A saved view's name, to draw from that view; not given together with view.", False, camera.NAME_MAX),
    Param("camera", "string", "A camera's name, to draw through it: the same as saved. With a picture shape of its own and no width and height, the picture takes that shape, 1080 pixels on its short side times scale.", False, camera.NAME_MAX),
    Param("alone", "boolean", "While a submodel is being edited, draw it by itself without the rest of the model.", False),
    Param("see", "array", "Placement ids to draw see-through, as an instruction booklet shows a part that sits behind or inside the new ones.", False, args.ID_MAX, items="string", min_items=0),
)


def _choice(value, allowed, field: str, default):
    chosen = default if value is None else str(value).strip().lower()
    if chosen not in allowed:
        raise CommandError("%s is one of %s." % (field, ", ".join(str(a) for a in allowed)))
    return chosen


def _side(value, field: str):
    if value is None:
        return None
    if not SIDE_MIN <= value <= SIDE_MAX:
        raise CommandError("%s is %d to %d pixels, not %d." % (field, SIDE_MIN, SIDE_MAX, value))
    return value


def _pose(doc, view, saved) -> dict | None:
    if saved is None:
        return None
    if view is not None:
        raise CommandError("view and saved: give one of them, not both.")
    views = camera.views_of(doc.model)
    at = camera.find(views, saved)
    if at < 0:
        raise CommandError("saved: there is no saved view called %s; the saved views are %s." % (" ".join(str(saved).split()), ", ".join(v["name"] for v in views) or "none yet"))
    return camera.picture_pose(views[at]) | {"ratio": camera.ratio_of(views[at])}


def _chosen(saved, named):
    if saved is not None and named is not None:
        raise CommandError("saved and camera: give one of them, not both; they name the same cameras.")
    return saved if named is None else named


def _fitted(w: int | None, h: int | None, ratio: float, short: float) -> tuple[int, int]:
    if w is None and h is None:
        w, h = (short * ratio, short) if ratio >= 1 else (short, short / ratio)
    wide, high = (h * ratio, h) if w is None else (w, w / ratio if h is None else h)
    shrink = min(1.0, SIDE_MAX / max(wide, high))
    return max(SIDE_MIN, round(wide * shrink)), max(SIDE_MIN, round(high * shrink))


def _step_pose(doc, spec: dict, number) -> dict:
    if spec["view"] != "step":
        return spec
    shown = doc.shown(doc.editing) if number in ("shown", "all") else number
    cam = doc.model.submodel(doc.editing)["steps"][shown - 1].get("camera")
    if not isinstance(cam, dict):
        return spec | {"view": "current"}
    return spec | {"view": "current", "pose": camera.scene_pose(cam) | {"fov": cam["fov"], "orthographic": cam["projection"] == "orthographic", "name": "step %d" % shown}}


def _spec(doc, width, height, scale, background, ground, view, fade, saved=None, alone=None, see=None, short=None) -> dict:
    if see:
        for pid in see:
            if doc.model.where(pid) is None:
                raise CommandError("see: there is no placement %s." % pid)
    w, h = _side(width, "width"), _side(height, "height")
    if scale is not None and scale not in SCALES:
        raise CommandError("scale is 1, 2 or 4, not %d." % scale)
    pose = _pose(doc, view, saved)
    ratio = pose.pop("ratio") if pose else None
    if ratio and (w is None or h is None):
        w, h = _fitted(w, h, ratio, short or CAMERA_SHORT_SIDE * (scale or 1))
    if (w is None) != (h is None):
        raise CommandError("width and height: give both, or neither for the view's own size.")
    return {
        "pose": pose,
        "width": w,
        "height": h,
        "scale": scale or 1,
        "background": _choice(background, BACKGROUNDS, "background", "scene"),
        "ground": True if ground is None else ground,
        "view": _choice(view, VIEWS, "view", "current"),
        "fade": fade,
        "alone": bool(alone),
        "see": list(see or []),
        "submodel": doc.model.name_of(doc.editing),
    }


def _step(doc, step) -> int | str:
    if step is None or str(step).strip().lower() in ("", "shown"):
        return "shown"
    text = str(step).strip().lower()
    if text == "all":
        return "all"
    if not text.isdigit():
        raise CommandError("step is shown, all, or a step number from 1.")
    count = doc.model.step_count(doc.editing)
    number = int(text)
    if not 1 <= number <= count:
        raise CommandError("step is from 1 to %d, the steps of %s, not %d." % (count, doc.model.name_of(doc.editing), number))
    return number


@contextmanager
def _unlocked(doc):
    held = 0
    while doc.lock._is_owned():
        doc.lock.release()
        held += 1
    try:
        yield
    finally:
        for _ in range(held):
            doc.lock.acquire()


def _draw(doc, spec: dict, step) -> bytes:
    asked = dict(spec, step=step, revision=doc.revision)
    try:
        with _unlocked(doc):
            return broker.ask(asked)
    except PictureProblem as err:
        raise CommandError(str(err)) from None


def _write(given: str, data: bytes, field: str) -> dict:
    try:
        return write_png(given, data, field)
    except (PictureProblem, files.FileProblem) as err:
        raise CommandError(str(err)) from None


def _target(given: str, field: str):
    try:
        return png_path(given, field)
    except (PictureProblem, files.FileProblem) as err:
        raise CommandError(str(err)) from None


@command(
    "picture.save",
    "Save Picture",
    "Draw the view as a PNG file in the open window, off screen at the size asked, and write it: the step shown, a step by number or the whole model, on the scene's background, white or transparent, with or without the ground grid and axes. Needs the FormBlocks window open.",
    params=(
        Param("path", "string", "The full path of the PNG file to write, ending in .png.", True, 4096),
        Param("step", "string", "shown for the step shown, all for the whole model, or a step number; shown when left out.", False, 8),
        *SIZE,
        *LOOK,
    ),
    kind="file",
)
def save(doc, path: str, step=None, width=None, height=None, scale=None, background=None, ground=None, view=None, fade=None, saved=None, camera=None, alone=None, see=None) -> dict:
    target = _target(path, "path")
    spec = _spec(doc, width, height, scale, background, ground, view, fade, _chosen(saved, camera), alone, see)
    chosen = _step(doc, step)
    spec = _step_pose(doc, spec, chosen)
    data = _draw(doc, spec, chosen)
    told = {"saved": spec["pose"]["name"]} if spec["pose"] else {}
    return _write(str(target), data, "path") | {"step": chosen, "view": spec["view"], "background": spec["background"]} | told


@command(
    "picture.steps",
    "Save Step Pictures",
    "Draw one PNG for every step of the submodel being edited, each showing the steps up to it, and write them into a folder as name-01.png, name-02.png and so on. Needs the FormBlocks window open.",
    params=(
        Param("folder", "string", "The full path of an existing folder to write the pictures into.", True, 4096),
        Param("name", "string", "The start of each file's name; step when left out.", False, 80),
        *SIZE,
        *LOOK,
    ),
    kind="file",
)
def steps(doc, folder: str, name=None, width=None, height=None, scale=None, background=None, ground=None, view=None, fade=None, saved=None, camera=None, alone=None, see=None) -> dict:
    try:
        where = files.resolve(folder, "folder")
    except files.FileProblem as err:
        raise CommandError(str(err)) from None
    if not where.is_dir():
        raise CommandError("folder is not an existing folder: %s." % where)
    stem = " ".join((name or "step").split()).strip(". ") or "step"
    if any(c in stem for c in '/\\:*?"<>|'):
        raise CommandError("name cannot hold / \\ : * ? \" < > or |.")
    spec = _spec(doc, width, height, scale, background, ground, view, fade, _chosen(saved, camera), alone, see)
    count =doc.model.step_count(doc.editing)
    if count > STEPS_MAX:
        raise CommandError("This submodel has %d steps; at most %d pictures are written at once." % (count, STEPS_MAX))
    digits = max(2, len(str(count)))
    written = []
    for number in range(1, count + 1):
        target = Path(where) / ("%s-%0*d.png" % (stem, digits, number))
        data = _draw(doc, _step_pose(doc, spec, number), number)
        written.append(_write(str(target), data, "folder")["written"])
    return {"folder": str(where), "written": written, "count": len(written), "submodel": spec["submodel"]}


def _window() -> None:
    if not broker.window_open():
        raise CommandError(NO_WINDOW)


@precheck("picture.save")
def save_first(doc, path: str, step=None, width=None, height=None, scale=None, background=None, ground=None, view=None, fade=None, saved=None, camera=None, alone=None, see=None) -> None:
    _target(path, "path")
    _spec(doc, width, height, scale, background, ground, view, fade, _chosen(saved, camera), alone, see)
    _step(doc, step)
    _window()


@precheck("picture.steps")
def steps_first(doc, folder: str, name=None, width=None, height=None, scale=None, background=None, ground=None, view=None, fade=None, saved=None, camera=None, alone=None, see=None) -> None:
    try:
        where = files.resolve(folder, "folder")
    except files.FileProblem as err:
        raise CommandError(str(err)) from None
    if not where.is_dir():
        raise CommandError("folder is not an existing folder: %s." % where)
    if any(c in (name or "") for c in '/\\:*?"<>|'):
        raise CommandError("name cannot hold / \\ : * ? \" < > or |.")
    _spec(doc, width, height, scale, background, ground, view, fade, _chosen(saved, camera), alone, see)
    if doc.model.step_count(doc.editing) > STEPS_MAX:
        raise CommandError("This submodel has more than %d steps; at most %d pictures are written at once." % (STEPS_MAX, STEPS_MAX))
    _window()
