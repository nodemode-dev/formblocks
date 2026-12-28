import shutil
import subprocess
from pathlib import Path

from app.cmd import anim_tools
from app.cmd.commands import picture as pictures
from app.cmd.registry import CommandError, Param, command, precheck
from app.core import config
from app.doc import camera as cameras
from app.doc import events, files
from app.services import play
from app.services.picture import NO_WINDOW, PictureProblem, broker

FPS_MIN = 6
FPS_MAX = 60
FRAMES_MAX = 3600
DEFAULT_SIZE = (1280, 720)

KIND = Param("kind", "string", "One of the kinds play.kinds lists, such as rain, exploded, macro or flipbook; rain when left out.", False, 20)
SPEED = Param("speed", "number", "%g to %g times the kind's own pace; 1 when left out." % (play.SPEED_MIN, play.SPEED_MAX), False)
HOLD = Param("hold", "number", "Seconds the finished animation stays at the end, 0 to %g, the same at any speed; %g, or the saved animation's own, when left out." % (play.HOLD_MAX, play.HOLD), False)
LENGTH = Param("length", "number", "Seconds the building takes at speed 1, %g to %g, without the hold; when left out it follows the number of parts, about 4 to 40. For a kind only: a saved animation has the lengths of its clips." % (play.LENGTH_MIN, play.LENGTH_MAX), False)
ANIMATION = Param("animation", "string", "The name or id of an animation saved in the model (anim.list), instead of kind.", False, anim_tools.REF)
FRAME_LOOK = (
    Param("width", "integer", "Width in pixels, %d to %d; %d when left out." % (pictures.SIDE_MIN, pictures.SIDE_MAX, DEFAULT_SIZE[0]), False),
    Param("height", "integer", "Height in pixels, %d to %d; %d when left out." % (pictures.SIDE_MIN, pictures.SIDE_MAX, DEFAULT_SIZE[1]), False),
    Param("background", "string", "scene, white or transparent; scene when left out.", False, 12),
    Param("ground", "boolean", "Draw the ground grid; true when left out.", False),
    Param("view", "string", "current for the camera as the person left it, or front, back, left, right, top, bottom or corner fitted to the model; corner when left out. The macro, orbit, exploded and scatter kinds move the camera from there.", False, 12),
    Param("camera", "string", "A camera's name (cameras.list), to draw through it instead of view; the picture takes the camera's shape when no size is given.", False, cameras.NAME_MAX),
)


def _kind(value) -> str:
    chosen = (value or "rain").strip().lower()
    if chosen not in play.IDS:
        raise CommandError("kind is one of %s." % ", ".join(play.IDS))
    return chosen


def _chosen(doc, kind, animation):
    return anim_tools.chosen(doc, kind, animation, _kind)


def _speed(value) -> float:
    if value is None:
        return 1.0
    if not play.SPEED_MIN <= float(value) <= play.SPEED_MAX:
        raise CommandError("speed is %g to %g, not %g." % (play.SPEED_MIN, play.SPEED_MAX, float(value)))
    return float(value)


def _hold(value, chosen="rain") -> float:
    if value is None:
        return play.HOLD if isinstance(chosen, str) else float(chosen["animation"]["endHold"])
    if not 0 <= float(value) <= play.HOLD_MAX:
        raise CommandError("hold is 0 to %g seconds, not %g." % (play.HOLD_MAX, float(value)))
    return float(value)


def _length(value, chosen="rain") -> float | None:
    if value is None:
        return None
    if not isinstance(chosen, str):
        raise CommandError("length goes with kind. A saved animation has the lengths of its clips; change them with anim.save, or use speed.")
    if not play.LENGTH_MIN <= float(value) <= play.LENGTH_MAX:
        raise CommandError("length is %g to %g seconds, not %g." % (play.LENGTH_MIN, play.LENGTH_MAX, float(value)))
    return float(value)


def _look(doc, width, height, background, ground, view, camera=None) -> dict:
    if camera is not None:
        if view is not None:
            raise CommandError("view and camera: give one of them, not both.")
        size = (width, height) if width or height or pictures._pose(doc, None, camera)["ratio"] else DEFAULT_SIZE
        return pictures._spec(doc, *size, None, background, ground, None, None, camera, short=DEFAULT_SIZE[1])
    if (width is None) != (height is None):
        raise CommandError("width and height: give both, or neither for %d by %d." % DEFAULT_SIZE)
    shown = (view or "corner").strip().lower()
    if shown == "step":
        raise CommandError("view is current, front, back, left, right, top, bottom or corner for Play Build.")
    spec = pictures._spec(doc, width or DEFAULT_SIZE[0], height or DEFAULT_SIZE[1], None, background, ground, shown, None)
    return spec


def _ask(doc, spec: dict, kind: str | dict, at: float, timing: dict) -> bytes:
    asked = dict(spec, step="all", revision=doc.revision, play=anim_tools.play_spec(kind, at) | timing)
    try:
        with pictures._unlocked(doc):
            return broker.ask(asked)
    except PictureProblem as err:
        raise CommandError(str(err)) from None


def _info(doc, kind: str | dict, timing: dict) -> dict:
    try:
        with pictures._unlocked(doc):
            found = broker.ask_json({"play": anim_tools.play_spec(kind, 0) | timing, "revision": doc.revision})
    except PictureProblem as err:
        raise CommandError(str(err)) from None
    duration = found.get("duration")
    run = found.get("run")
    if not isinstance(duration, (int, float)) or duration <= 0 or not isinstance(run, (int, float)) or run <= 0:
        raise CommandError("The window did not say how long the animation is.")
    return {"duration": float(duration), "run": float(run), "parts": int(found.get("parts") or 0)}


def _window() -> None:
    if not broker.window_open():
        raise CommandError(NO_WINDOW)


def _ffmpeg() -> str | None:
    return None if config.is_mobile() else shutil.which("ffmpeg")


def _no_video() -> str:
    if config.is_mobile():
        return "FormBlocks for %s cannot run ffmpeg, so only the frames were written, as pictures. Record in the Play Build bar saves a video." % config.system_name()
    return "ffmpeg was not found, so only the frames were written; any video editor can join them."


@command("play.kinds", "Play Build Kinds", "List the Play Build animation kinds: each one's id, name and what it looks like.", kind="read")
def kinds(doc) -> dict:
    return {"kinds": [{"id": k, "name": n, "description": d} for k, n, d in play.KINDS], "ffmpeg": _ffmpeg() is not None}


@command(
    "play.start",
    "Play Build",
    "Play the model's build as an animation in the open window: every part of the submodel being edited arrives in building order in the kind chosen (rain down, exploded view closing, macro close-ups, the manual as a flipbook, and more; see play.kinds), or a saved animation. The model is not changed; play.stop, Esc or any edit ends it and puts the view back.",
    params=(KIND, SPEED, Param("loop", "boolean", "Start again at the end until stopped; false, or the saved animation's own choice, when left out.", False), ANIMATION, HOLD, LENGTH),
    kind="read",
)
def start(doc, kind=None, speed=None, loop=None, animation=None, hold=None, length=None) -> dict:
    chosen = _chosen(doc, kind, animation)
    asked = {"speed": _speed(speed), "loop": bool(loop), "hold": _hold(hold, chosen), "length": _length(length, chosen)}
    _window()
    parts = len(doc.model.ids(doc.editing))
    if animation is not None:
        asked["loop"] = chosen["animation"]["loop"] if loop is None else loop
        events.to_windows({"type": "play", "action": "start", "kind": "animation", **asked, "sequence": chosen})
        return {**anim_tools.label(chosen), **asked, "parts": parts, "notes": chosen["notes"]}
    events.to_windows({"type": "play", "action": "start", "kind": chosen, **asked})
    return {"kind": chosen, **asked, "parts": parts}


@precheck("play.start")
def start_first(doc, kind=None, speed=None, loop=None, animation=None, hold=None, length=None) -> None:
    chosen = _chosen(doc, kind, animation)
    _speed(speed)
    _hold(hold, chosen)
    _length(length, chosen)
    _window()


@command("play.stop", "Stop Play Build", "Stop a Play Build animation in the window and show the model as it was.", kind="read")
def stop(doc) -> dict:
    events.to_windows({"type": "play", "action": "stop"})
    return {"stopped": True}


@command(
    "play.frame",
    "Play Build Frame",
    "Save one frame of a Play Build animation as a PNG: at 0 the start, at 1 the end, at 0.5 halfway. An agent can look at it to check how a kind looks on this model. Needs the window open, which draws it.",
    params=(
        Param("path", "string", "The full path of the PNG to write, in a folder that exists.", True, 4096),
        KIND,
        Param("at", "number", "How far through the whole run, its hold at the end included, 0 to 1; 0.5 when left out.", False),
    ) + FRAME_LOOK + (ANIMATION, HOLD),
    kind="file",
)
def frame(doc, path: str, kind=None, at=None, width=None, height=None, background=None, ground=None, view=None, animation=None, hold=None, camera=None) -> dict:
    chosen = _chosen(doc, kind, animation)
    where = 0.5 if at is None else float(at)
    if not 0 <= where <= 1:
        raise CommandError("at is 0 to 1, not %g." % where)
    data = _ask(doc, _look(doc, width, height, background, ground, view, camera), chosen, where, {"hold": _hold(hold, chosen)})
    return {**pictures._write(path, data, "path"), **anim_tools.label(chosen), "at": where}


@precheck("play.frame")
def frame_first(doc, path: str, kind=None, at=None, width=None, height=None, background=None, ground=None, view=None, animation=None, hold=None, camera=None) -> None:
    _hold(hold, _chosen(doc, kind, animation))
    _window()


@command(
    "play.frames",
    "Save Play Build Video",
    "Save a whole Play Build animation as numbered PNG frames, frame-0001.png and on, in a folder, and, when ffmpeg is on the PATH, as an MP4 video beside them. The window draws every frame at the size asked, so the video is smooth whatever the computer's speed. Needs the window open.",
    params=(
        Param("folder", "string", "The full path of the folder to write; made when it does not exist, in a folder that does.", True, 4096),
        KIND,
        SPEED,
        Param("fps", "integer", "Frames a second, %d to %d; 30 when left out." % (FPS_MIN, FPS_MAX), False),
        Param("video", "string", "The MP4 file's name in the folder, such as build.mp4; build-[kind].mp4 when left out. Written only when ffmpeg is found.", False, 200),
        Param("keep_frames", "boolean", "Keep the PNG frames after the MP4 is made; true when left out, and always when there is no ffmpeg.", False),
    ) + FRAME_LOOK + (ANIMATION, HOLD, LENGTH),
    kind="file",
)
def frames(doc, folder: str, kind=None, speed=None, fps=None, video=None, keep_frames=None, width=None, height=None, background=None, ground=None, view=None, animation=None, hold=None, length=None, camera=None) -> dict:
    chosen = _chosen(doc, kind, animation)
    pace = _speed(speed)
    held = _hold(hold, chosen)
    seconds = _length(length, chosen)
    rate = 30 if fps is None else int(fps)
    if not FPS_MIN <= rate <= FPS_MAX:
        raise CommandError("fps is %d to %d, not %d." % (FPS_MIN, FPS_MAX, rate))
    try:
        where = files.resolve(folder, "folder")
    except files.FileProblem as err:
        raise CommandError(str(err)) from None
    if not where.parent.is_dir():
        raise CommandError("folder: %s does not exist, so the folder cannot be made in it." % where.parent)
    name = (video or "build-%s.mp4" % anim_tools.stem(chosen)).strip()
    if "/" in name or "\\" in name or not name.lower().endswith(".mp4"):
        raise CommandError("video is a file name ending in .mp4, without a folder.")
    spec = _look(doc, width, height, background, ground, view, camera)
    return render_video(doc, where, chosen, pace, rate, spec, name, keep_frames, held, seconds)


def render_video(doc, where: Path, chosen: str | dict, pace: float, rate: int, spec: dict, name: str, keep_frames, hold: float | None = None, length: float | None = None) -> dict:
    hold = _hold(hold, chosen)
    timing = {"speed": pace, "hold": hold, "length": length}
    info = _info(doc, chosen, timing)
    run = info["run"]
    count = max(2, round(run * rate))
    begins = run - hold - info["duration"] / pace
    stills: dict[str, bytes] = {}
    if count > FRAMES_MAX:
        raise CommandError("That is %d frames; at most %d are saved at once. Raise speed or lower fps." % (count, FRAMES_MAX))
    where.mkdir(exist_ok=True)
    written = []
    for i in range(count):
        target = where / ("frame-%04d.png" % (i + 1))
        clock = run * i / (count - 1)
        still = "first" if clock <= begins else "last" if clock >= run - hold else None
        data = stills.get(still) or _ask(doc, spec, chosen, i / (count - 1), timing)
        if still:
            stills[still] = data
        files.write(target, data, "folder")
        written.append(target)
    out = {**anim_tools.label(chosen), "folder": str(where), "frames": count, "fps": rate, "seconds": round(count / rate, 2), "parts": info["parts"]}
    tool = _ffmpeg()
    if keep_frames is not False or tool is None:
        for old in where.glob("frame-[0-9][0-9][0-9][0-9].png"):
            if int(old.stem[6:]) > count:
                old.unlink(missing_ok=True)
    if tool is None:
        return {**out, "video": None, "note": _no_video()}
    movie = where / name
    joined = subprocess.run([tool, "-y", "-loglevel", "error", "-framerate", str(rate), "-i", str(where / "frame-%04d.png"), "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2", "-frames:v", str(count), str(movie)], capture_output=True, text=True, timeout=600)
    if joined.returncode != 0:
        return {**out, "video": None, "note": "ffmpeg could not make the video: %s" % (joined.stderr.strip().splitlines() or ["no reason given"])[-1]}
    if keep_frames is False:
        for f in written:
            f.unlink(missing_ok=True)
        out["frames_kept"] = False
    return {**out, "video": str(movie), "bytes": Path(movie).stat().st_size}


@precheck("play.frames")
def frames_first(doc, folder: str, kind=None, speed=None, fps=None, video=None, keep_frames=None, width=None, height=None, background=None, ground=None, view=None, animation=None, hold=None, length=None, camera=None) -> None:
    chosen = _chosen(doc, kind, animation)
    _speed(speed)
    _hold(hold, chosen)
    _length(length, chosen)
    _window()
