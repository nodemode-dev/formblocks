from __future__ import annotations

import json
import re
from collections.abc import Iterable
from dataclasses import dataclass, field

from .colours import format_colour_code, parse_colour_code
from .errors import LineError
from .lines import Record, Vec3, split_fields, tokens
from .numbers import format_fixed, parse_int, parse_number

FORMBLOCKS = "!FORMBLOCKS"
LAYOUT_VERSION = 1
VIEWS_LAYOUT = 2

PERSPECTIVE = "PERSPECTIVE"
ORTHOGRAPHIC = "ORTHOGRAPHIC"
PROJECTIONS = (PERSPECTIVE, ORTHOGRAPHIC)
GRIDS = ("STUD", "PLATE", "QUARTER", "FINE", "FREE")
UNKNOWN_RELEASE = "unknown"

_RELEASE = re.compile(r"\d{4}-\d{2}")
_HEX = re.compile(r"#[0-9A-Fa-f]{6}")
_BREAKS = re.compile(r"[\r\n]+")


def clean_name(name: str) -> str:
    return _BREAKS.sub(" ", name).strip()


def _no_constant(name: str):
    raise ValueError("%s is not a JSON number" % name)


def strict_json(text: str) -> dict:
    """One JSON object without NaN or Infinity; anything else is a ValueError."""
    try:
        found = json.loads(text, parse_constant=_no_constant)
    except RecursionError:
        raise ValueError("the JSON is nested too deeply") from None
    if not isinstance(found, dict):
        raise ValueError("the JSON is not an object")
    return found


def _line(word: str, *parts: str) -> str:
    return " ".join(p for p in ("0", FORMBLOCKS, word, *parts) if p)


def _vec(values: Vec3) -> list[str]:
    return [format_fixed(v) for v in values]


@dataclass(frozen=True)
class StepName(Record):
    name: str = ""

    line_type = 0

    def to_text(self) -> str:
        return _line("STEPNAME", clean_name(self.name))


@dataclass(frozen=True)
class FblkMark(Record):
    version: int = LAYOUT_VERSION

    line_type = 0

    def to_text(self) -> str:
        return _line("FBLK", str(self.version))


@dataclass(frozen=True)
class LibraryRelease(Record):
    release: str = UNKNOWN_RELEASE

    line_type = 0

    def to_text(self) -> str:
        return _line("LIBRARY", self.release)


@dataclass(frozen=True)
class Camera(Record):
    projection: str = PERSPECTIVE
    fov: float = 30.0
    position: Vec3 = (0.0, 0.0, 0.0)
    focus: Vec3 = (0.0, 0.0, 0.0)
    up: Vec3 = (0.0, -1.0, 0.0)

    line_type = 0

    def to_text(self) -> str:
        return _line("CAMERA", self.projection, format_fixed(self.fov), *_vec(self.position), *_vec(self.focus), *_vec(self.up))


@dataclass(frozen=True)
class StepCamera(Record):
    projection: str = PERSPECTIVE
    fov: float = 30.0
    position: Vec3 = (0.0, 0.0, 0.0)
    focus: Vec3 = (0.0, 0.0, 0.0)
    up: Vec3 = (0.0, -1.0, 0.0)

    line_type = 0

    def to_text(self) -> str:
        return _line("STEPCAMERA", self.projection, format_fixed(self.fov), *_vec(self.position), *_vec(self.focus), *_vec(self.up))


@dataclass(frozen=True)
class SavedView(Record):
    projection: str = PERSPECTIVE
    fov: float = 30.0
    position: Vec3 = (0.0, 0.0, 0.0)
    focus: Vec3 = (0.0, 0.0, 0.0)
    up: Vec3 = (0.0, -1.0, 0.0)
    name: str = ""

    line_type = 0

    def to_text(self) -> str:
        return _line("VIEW", self.projection, format_fixed(self.fov), *_vec(self.position), *_vec(self.focus), *_vec(self.up), clean_name(self.name))


@dataclass(frozen=True)
class Snap(Record):
    on: bool = True
    grid: str = "STUD"

    line_type = 0

    def to_text(self) -> str:
        return _line("SNAP", "ON" if self.on else "OFF", self.grid)


@dataclass(frozen=True)
class CurrentColour(Record):
    code: int = 16

    line_type = 0

    def to_text(self) -> str:
        return _line("COLOUR", format_colour_code(self.code))


@dataclass(frozen=True)
class Show(Record):
    step: int = 1
    submodel: str = ""

    line_type = 0

    def to_text(self) -> str:
        return _line("SHOW", str(self.step), clean_name(self.submodel))


@dataclass(frozen=True)
class NextPlacement(Record):
    hidden: bool = False
    open: bool = False
    pivot: Vec3 | None = None
    frozen: bool = False
    glow: int = 0
    glow_colour: str = ""
    material: str = ""

    line_type = 0

    def to_text(self) -> str:
        if self.material and not (self.hidden or self.open):
            return _line("NEXT", "MATERIAL", clean_name(self.material))
        if self.pivot is not None and not (self.hidden or self.open):
            return _line("NEXT", "PIVOT", *_vec(self.pivot))
        if self.frozen and not (self.hidden or self.open):
            return _line("NEXT", "FROZEN")
        if self.glow and not (self.hidden or self.open):
            return _line("NEXT", "GLOW", str(self.glow), self.glow_colour)
        return _line("NEXT", "HIDDEN" if self.hidden else "", "OPEN" if self.open else "")


@dataclass(frozen=True)
class PlanLine(Record):
    text: str = "{}"

    line_type = 0

    def to_text(self) -> str:
        return _line("PLAN", clean_name(self.text))


@dataclass(frozen=True)
class ManualLine(Record):
    text: str = "{}"

    line_type = 0

    def to_text(self) -> str:
        return _line("MANUAL", clean_name(self.text))


@dataclass(frozen=True)
class PathLine(Record):
    text: str = "{}"

    line_type = 0

    def to_text(self) -> str:
        return _line("PATH", clean_name(self.text))


@dataclass(frozen=True)
class AnimationLine(Record):
    text: str = "{}"

    line_type = 0

    def to_text(self) -> str:
        return _line("ANIMATION", clean_name(self.text))


@dataclass(frozen=True)
class FlexLine(Record):
    name: str = ""
    text: str = "{}"

    line_type = 0

    def to_text(self) -> str:
        return _line("FLEX", clean_name(self.text), clean_name(self.name))


@dataclass(frozen=True)
class BinPart(Record):
    part: str = ""
    colour: int = 16
    count: int = 1

    line_type = 0

    def to_text(self) -> str:
        return _line("BIN", format_colour_code(self.colour), str(self.count), self.part)


LIGHT_KINDS = ("POINT", "SPOT", "SUN")


@dataclass(frozen=True)
class Light(Record):
    kind: str = "POINT"
    intensity: float = 1.0
    colour: str = "#FFFFFF"
    position: Vec3 = (0.0, -400.0, 0.0)
    target: Vec3 = (0.0, 0.0, 0.0)
    angle: float = 45.0
    name: str = ""

    line_type = 0

    def to_text(self) -> str:
        return _line("LIGHT", self.kind, format_fixed(self.intensity, 6), self.colour, *_vec(self.position), *_vec(self.target), format_fixed(self.angle), clean_name(self.name))


@dataclass(frozen=True)
class LightMore(Record):
    text: str = "{}"

    line_type = 0

    def to_text(self) -> str:
        return _line("LIGHTX", clean_name(self.text))


@dataclass(frozen=True)
class ViewMore(Record):
    text: str = "{}"

    line_type = 0

    def to_text(self) -> str:
        return _line("VIEWX", clean_name(self.text))


@dataclass(frozen=True)
class SceneLine(Record):
    text: str = "{}"

    line_type = 0

    def to_text(self) -> str:
        return _line("SCENE", clean_name(self.text))


SCENE_WORDS = {"LIGHTX": LightMore, "VIEWX": ViewMore, "SCENE": SceneLine}
STATE_TYPES = (FblkMark, LibraryRelease, Camera, SavedView, Snap, CurrentColour, Show, PlanLine, BinPart, Light, ManualLine, LightMore, ViewMore, SceneLine)
STATE_TYPES += (PathLine, AnimationLine, FlexLine)
OWN_TYPES = (StepName, StepCamera, NextPlacement, *STATE_TYPES)


def _fail(line_no: int | None, expected: str, found: str) -> LineError:
    return LineError(line_no, expected, found)


def _is_object(text: str) -> bool:
    try:
        return isinstance(json.loads(text), dict)
    except (ValueError, RecursionError):
        return False


def parse_formblocks_line(rest: str, line_no: int | None = None, source: str | None = None) -> Record | None:
    head, after = split_fields(rest, 1)
    word = head[0] if head else ""
    words = tokens(after)
    common = {"line_no": line_no, "source": source}
    if word == "STEPNAME":
        return StepName(name=after, **common)
    if word == "FBLK":
        if len(words) != 1:
            raise _fail(line_no, "one layout version after FBLK", after)
        return FblkMark(version=parse_int(words[0], line_no), **common)
    if word == "LIBRARY":
        if len(words) != 1 or not (_RELEASE.fullmatch(words[0]) or words[0] == UNKNOWN_RELEASE):
            raise _fail(line_no, "a release YYYY-RR or unknown after LIBRARY", after)
        return LibraryRelease(release=words[0], **common)
    if word == "CAMERA":
        if len(words) != 11 or words[0] not in PROJECTIONS:
            raise _fail(line_no, "PERSPECTIVE or ORTHOGRAPHIC, a field of view and nine numbers after CAMERA", after)
        n = [parse_number(t, line_no) for t in words[1:]]
        return Camera(projection=words[0], fov=n[0], position=(n[1], n[2], n[3]), focus=(n[4], n[5], n[6]), up=(n[7], n[8], n[9]), **common)
    if word == "STEPCAMERA":
        if len(words) != 11 or words[0] not in PROJECTIONS:
            raise _fail(line_no, "PERSPECTIVE or ORTHOGRAPHIC, a field of view and nine numbers after STEPCAMERA", after)
        n = [parse_number(t, line_no) for t in words[1:]]
        return StepCamera(projection=words[0], fov=n[0], position=(n[1], n[2], n[3]), focus=(n[4], n[5], n[6]), up=(n[7], n[8], n[9]), **common)
    if word == "VIEW":
        found, name = split_fields(after, 11)
        if len(found) != 11 or found[0] not in PROJECTIONS or not name:
            raise _fail(line_no, "PERSPECTIVE or ORTHOGRAPHIC, a field of view, nine numbers and a name after VIEW", after)
        n = [parse_number(t, line_no) for t in found[1:]]
        return SavedView(projection=found[0], fov=n[0], position=(n[1], n[2], n[3]), focus=(n[4], n[5], n[6]), up=(n[7], n[8], n[9]), name=" ".join(name.split()), **common)
    if word == "SNAP":
        if len(words) != 2 or words[0] not in ("ON", "OFF") or words[1] not in GRIDS:
            raise _fail(line_no, "ON or OFF, then STUD, PLATE, QUARTER, FINE or FREE after SNAP", after)
        return Snap(on=words[0] == "ON", grid=words[1], **common)
    if word == "COLOUR":
        if len(words) != 1:
            raise _fail(line_no, "one colour code after COLOUR", after)
        return CurrentColour(code=parse_colour_code(words[0], line_no), **common)
    if word == "SHOW":
        found, submodel = split_fields(after, 1)
        if not found or not submodel:
            raise _fail(line_no, "a step number and a submodel name after SHOW", after)
        step = parse_int(found[0], line_no)
        if step < 1:
            raise _fail(line_no, "a step number from 1 after SHOW", found[0])
        return Show(step=step, submodel=submodel, **common)
    if word == "PLAN":
        if not after.strip():
            raise _fail(line_no, "the plan as one JSON object after PLAN", after)
        return PlanLine(text=after.strip(), **common)
    if word == "MANUAL":
        if not after.strip().startswith("{"):
            raise _fail(line_no, "one submodel's manual layout as one JSON object after MANUAL", after)
        return ManualLine(text=after.strip(), **common)
    if word in ("ANIMATION", "PATH"):
        try:
            strict_json(after)
        except ValueError:
            raise _fail(line_no, "one %s as one JSON object after %s" % ("animation" if word == "ANIMATION" else "camera path", word), after[:60]) from None
        return (AnimationLine if word == "ANIMATION" else PathLine)(text=after.strip(), **common)
    if word == "FLEX":
        text = after.strip()
        try:
            recipe, end = json.JSONDecoder().raw_decode(text)
        except (ValueError, RecursionError):
            recipe, end = None, 0
        if not isinstance(recipe, dict) or not text[end:].strip():
            raise _fail(line_no, "a flexible part as one JSON object and the name of the part or submodel after FLEX", after[:60])
        return FlexLine(name=text[end:].strip(), text=text[:end], **common)
    if word == "BIN":
        found, part = split_fields(after, 2)
        if len(found) != 2 or not part:
            raise _fail(line_no, "a colour code, a count and a part file after BIN", after)
        count = parse_int(found[1], line_no)
        if count < 1:
            raise _fail(line_no, "a count from 1 after BIN", found[1])
        return BinPart(colour=parse_colour_code(found[0], line_no), count=count, part=part.strip(), **common)
    if word == "LIGHT":
        found, name = split_fields(after, 10)
        if len(found) != 10 or found[0] not in LIGHT_KINDS or not _HEX.fullmatch(found[2]) or not name:
            raise _fail(line_no, "POINT, SPOT or SUN, an intensity, a colour #RRGGBB, six numbers, an angle and a name after LIGHT", after)
        n = [parse_number(t, line_no) for t in (found[1], *found[3:])]
        return Light(kind=found[0], intensity=n[0], colour=found[2].upper(), position=(n[1], n[2], n[3]), target=(n[4], n[5], n[6]), angle=n[7], name=" ".join(name.split()), **common)
    if word in SCENE_WORDS:
        if not _is_object(after):
            raise _fail(line_no, "one JSON object after %s" % word, after[:80])
        return SCENE_WORDS[word](text=after.strip(), **common)
    if word == "NEXT":
        if words[:1] == ["MATERIAL"]:
            said = after.strip()[len("MATERIAL") :].strip()
            if not _is_object(said):
                raise _fail(line_no, "one JSON object after NEXT MATERIAL", after[:80])
            return NextPlacement(material=said, **common)
        if words[:1] == ["PIVOT"]:
            if len(words) != 4:
                raise _fail(line_no, "three numbers after NEXT PIVOT", after)
            return NextPlacement(pivot=tuple(parse_number(t, line_no) for t in words[1:]), **common)
        if words == ["FROZEN"]:
            return NextPlacement(frozen=True, **common)
        if words[:1] == ["GLOW"]:
            if len(words) not in (2, 3) or not words[1].isascii() or not words[1].isdigit() or not 0 <= int(words[1]) <= 100:
                raise _fail(line_no, "a whole number from 0 to 100 after NEXT GLOW", after)
            if len(words) == 3 and not _HEX.fullmatch(words[2]):
                raise _fail(line_no, "a colour written as #RRGGBB after NEXT GLOW and its number", after)
            return NextPlacement(glow=int(words[1]), glow_colour="".join(words[2:]).upper(), **common)
        if words not in (["HIDDEN"], ["OPEN"], ["HIDDEN", "OPEN"]):
            raise _fail(line_no, "HIDDEN, OPEN, HIDDEN OPEN, FROZEN, GLOW, MATERIAL or PIVOT after NEXT", after)
        return NextPlacement(hidden="HIDDEN" in words, open="OPEN" in words, **common)
    return None


@dataclass
class ProjectState:
    version: int | None = LAYOUT_VERSION
    library: str | None = None
    camera: Camera | None = None
    snap: Snap | None = None
    colour: int | None = None
    show: Show | None = None
    views: list[SavedView] = field(default_factory=list)
    plan: PlanLine | None = None
    bin: list[BinPart] = field(default_factory=list)
    lights: list[Light] = field(default_factory=list)
    manual: list[ManualLine] = field(default_factory=list)
    animations: list[AnimationLine | PathLine] = field(default_factory=list)
    flex: list[FlexLine] = field(default_factory=list)
    views_more: list[ViewMore] = field(default_factory=list)
    lights_more: list[LightMore] = field(default_factory=list)
    scene: SceneLine | None = None

    @property
    def is_project(self) -> bool:
        return self.version is not None


def read_state(records: Iterable[Record]) -> ProjectState:
    state = ProjectState(version=None)
    for record in records:
        if isinstance(record, FblkMark) and state.version is None:
            state.version = record.version
        elif isinstance(record, LibraryRelease) and state.library is None:
            state.library = record.release
        elif isinstance(record, Camera) and state.camera is None:
            state.camera = record
        elif isinstance(record, SavedView) and all(v.name.casefold() != record.name.casefold() for v in state.views):
            state.views.append(record)
        elif isinstance(record, Snap) and state.snap is None:
            state.snap = record
        elif isinstance(record, CurrentColour) and state.colour is None:
            state.colour = record.code
        elif isinstance(record, Show) and state.show is None:
            state.show = record
        elif isinstance(record, PlanLine) and state.plan is None:
            state.plan = record
        elif isinstance(record, BinPart):
            state.bin.append(record)
        elif isinstance(record, Light) and all(v.name.casefold() != record.name.casefold() for v in state.lights):
            state.lights.append(record)
        elif isinstance(record, ManualLine):
            state.manual.append(record)
        elif isinstance(record, (AnimationLine, PathLine)):
            state.animations.append(record)
        elif isinstance(record, FlexLine):
            state.flex.append(record)
        elif isinstance(record, ViewMore):
            state.views_more.append(record)
        elif isinstance(record, LightMore):
            state.lights_more.append(record)
        elif isinstance(record, SceneLine) and state.scene is None:
            state.scene = record
    return state


def scene_records(state: ProjectState) -> list[Record]:
    """The lines an LDraw export keeps of the project: saved views and lights for other renderers, and the manual layout."""
    return [*state.views, *state.lights, *state.manual, *state.animations, *state.flex, *scene_extras(state)]


def scene_extras(state: ProjectState) -> list[Record]:
    return [*state.views_more, *state.lights_more, *([state.scene] if state.scene is not None else [])]


def state_records(state: ProjectState) -> list[Record]:
    out: list[Record] = [FblkMark(version=VIEWS_LAYOUT if state.views else LAYOUT_VERSION)]
    out.append(LibraryRelease(release=state.library or UNKNOWN_RELEASE))
    if state.camera is not None:
        out.append(state.camera)
    out.extend(state.views)
    if state.snap is not None:
        out.append(state.snap)
    if state.colour is not None:
        out.append(CurrentColour(code=state.colour))
    if state.show is not None:
        out.append(state.show)
    if state.plan is not None:
        out.append(state.plan)
    out.extend(state.bin)
    out.extend(state.lights)
    out.extend(state.manual)
    out.extend(state.animations)
    out.extend(state.flex)
    out.extend(scene_extras(state))
    return out
