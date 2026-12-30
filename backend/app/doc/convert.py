from __future__ import annotations

from app.ldraw import (
    Bfc,
    DataBlock,
    EdgeLine,
    ModelBlock,
    ModelFile,
    NextPlacement,
    OptionalLine,
    ProjectState,
    Quad,
    Show,
    Step,
    SubfileRef,
    Submodel,
    Title,
    Triangle,
    line_warnings,
    parse_line,
    read_state,
    write_model_file,
)
from app.ldraw.bfc import INVERTNEXT as INVERT_NEXT

from app.flex.store import is_name

from . import animations, building, camera, flexible, lights, manual_layout, scene, surface, transform
from .model import META, PLACE, SUB, Model, key_of, new_placement

FALLBACK = "main.ldr"
KINDS = ("fblk", "ldr", "mpd")


def _text(record) -> str:
    return record.to_text()


def _record(text: str):
    return parse_line(text)


def _header_in(records) -> list:
    return [{"title": r.text} if isinstance(r, Title) else _text(r) for r in records]


def _header_out(header: list) -> list:
    return [Title(text=h["title"]) if isinstance(h, dict) else _record(h) for h in header]


def _is_invert(record) -> bool:
    return isinstance(record, Bfc) and record.statement == INVERT_NEXT


def _unique(key: str, taken: set[str]) -> str:
    if key not in taken:
        return key
    n = 2
    while "%s#%d" % (key, n) in taken:
        n += 1
    return "%s#%d" % (key, n)


def _steps_in(model: Model, steps: list[Step]) -> list[dict]:
    out = []
    for step in steps:
        items: list = []
        for index, record in enumerate(step.lines):
            if not isinstance(record, SubfileRef):
                items.append({"line": _text(record)})
                continue
            placement = new_placement(record.name, record.colour, record.position, record.matrix)
            flag = step.flags.get(index)
            if flag is not None:
                placement["hidden"], placement["open"] = flag.hidden, flag.open
                if flag.pivot is not None:
                    placement["pivot"] = transform.vec(flag.pivot)
                if flag.frozen:
                    placement["frozen"] = True
                placement.update(surface.from_flag(flag))
            if index > 0 and _is_invert(step.lines[index - 1]) and items and items[-1] == {"line": _text(step.lines[index - 1])}:
                items.pop()
                placement["invert"] = True
            pid = model.new_id()
            model.items[PLACE + pid] = placement
            items.append(pid)
        made = {"name": step.name, "closed": step.closed, "items": items}
        view = camera.from_record(step.camera) if step.camera is not None else None
        if view is not None:
            made["camera"] = view
        out.append(made)
    return out or [{"name": None, "closed": False, "items": []}]


def _loops(model: Model) -> list[str]:
    found = []
    for key in model.keys():
        for pid in model.ids(key):
            part = model.placement(pid)["part"]
            if model.is_use(part) and model.reaches(key_of(part), key):
                loop = "uses itself" if key_of(part) == key else "uses %s, which holds %s again" % (part, model.name_of(key))
                found.append("%s %s: that use is kept and saved as it is, and drawn as a marked box; delete it, or open the file in a text editor to change it." % (model.name_of(key), loop))
    return found


def _shapes_in(name: str, steps: list[Step]) -> list[str]:
    if not any(isinstance(r, (EdgeLine, Triangle, Quad, OptionalLine)) for s in steps for r in s.lines):
        return []
    return ["%s holds shapes of its own, which are kept in the file but not drawn, exported or counted as a part." % name]


def from_model_file(source: ModelFile, file_name: str = FALLBACK) -> tuple[Model, dict]:
    model = Model()
    blocks: list[dict] = []
    taken: set[str] = set()
    main = source.main
    show = None
    unseen: list[str] = []
    flex = list(source.state.flex)
    for part in source.parts:
        if isinstance(part, DataBlock):
            blocks.append({"data": part.name, "lines": [_text(r) for r in part.lines], "trailer": [_text(r) for r in part.trailer]})
            continue
        name = part.name or part.block.read_header().name or file_name or FALLBACK
        if part is not main and is_name(name):
            flex += part.block.state.flex
            continue
        key = _unique(key_of(name), taken)
        taken.add(key)
        model.items[SUB + key] = {
            "name": name,
            "header": _header_in(part.block.header),
            "trailer": [_text(r) for r in part.trailer],
            "steps": _steps_in(model, part.block.steps),
        }
        unseen += _shapes_in(name, part.block.steps)
        unseen += ["%s: %s" % (name, w) for s in part.block.steps for w in line_warnings(s.lines)]
        blocks.append({"model": key})
    state = source.state
    model.items[META] = {
        "main": key_of(main.name or main.block.read_header().name or file_name or FALLBACK) if main else None,
        "blocks": blocks,
        "project": {
            "library": state.library,
            "camera": _text(state.camera) if state.camera else None,
            "snap": _text(state.snap) if state.snap else None,
            "colour": state.colour,
            "views": camera.views_from_state(state.views, state.views_more),
            "plan": building.plan_from_text(state.plan.text) if state.plan else None,
            "bin": building.bin_from_records(state.bin),
            "lights": lights.from_records(state.lights, state.lights_more),
        },
        "plain": not source.was_mpd,
    }
    scene.keep(model, scene.from_record(state.scene))
    model.items[META]["project"]["manual"] = manual_layout.from_records(model, state.manual)
    moving, not_read = animations.from_lines(model, state.animations)
    model.items[META]["project"].update(moving)
    not_read += flexible.from_lines(model, flex)
    if state.show is not None:
        show = {"submodel": key_of(state.show.submodel), "step": state.show.step}
    info = {
        "show": show,
        "project": state.is_project,
        "issues": [str(e) for e in source.issues] + unseen + not_read + _loops(model),
        "encoding": source.encoding,
    }
    return model, info


def _steps_out(model: Model, steps: list[dict]) -> list[Step]:
    out = []
    for step in steps:
        lines = []
        flags = {}
        for item in step["items"]:
            if isinstance(item, dict):
                lines.append(_record(item["line"]))
                continue
            p = model.placement(item)
            if p["invert"]:
                lines.append(Bfc(statement=INVERT_NEXT))
            if p["hidden"] or p["open"] or p.get("pivot") or p.get("frozen") or p.get("glow") or p.get("material"):
                flags[len(lines)] = NextPlacement(
                    hidden=p["hidden"], open=p["open"], pivot=tuple(p["pivot"]) if p.get("pivot") else None, frozen=bool(p.get("frozen")), **surface.to_flag(p)
                )
            lines.append(SubfileRef(colour=p["colour"], position=tuple(p["position"]), matrix=tuple(p["rotation"]), name=p["part"]))
        view = step.get("camera")
        kept = camera.step_record(view) if isinstance(view, dict) else None
        out.append(Step(lines=lines, name=step["name"] or None, flags=flags, closed=step["closed"], camera=kept))
    return out


def _state(model: Model, show: dict | None, library: str | None = None, snap: str | None = None) -> ProjectState:
    project = model.meta.get("project") or {}
    lines = [_record(t) for t in (camera.line_of(model), snap or project.get("snap")) if t]
    state = read_state(lines)
    state.views = [camera.view_record(v) for v in camera.views_of(model)]
    state.plan = building.plan_record(model)
    state.bin = building.bin_records(model)
    state.lights = lights.records(model)
    state.views_more = camera.more_records(model)
    state.lights_more = lights.more_records(model)
    state.scene = scene.record_of(model)
    state.manual = manual_layout.records(model)
    state.animations = animations.records(model)
    state.flex = flexible.records(model)
    state.version = 1
    state.library = library or project.get("library")
    state.colour = project.get("colour")
    if show and model.submodel(show["submodel"]) is not None:
        state.show = Show(step=max(1, int(show["step"])), submodel=model.name_of(show["submodel"]))
    return state


def to_model_file(model: Model, show: dict | None = None, library: str | None = None, snap: str | None = None) -> ModelFile:
    parts: list = []
    for block in model.meta["blocks"]:
        if "data" in block:
            parts.append(DataBlock(block["data"], [_record(t) for t in block["lines"]], [_record(t) for t in block["trailer"]]))
            continue
        key = block["model"]
        sub = model.submodel(key)
        state = _state(model, show, library, snap) if key == model.main else ProjectState(version=None)
        body = ModelBlock(header=_header_out(sub["header"]), state=state, steps=_steps_out(model, sub["steps"]))
        parts.append(Submodel(sub["name"], body, [_record(t) for t in sub["trailer"]]))
    main = next((i for i, p in enumerate(parts) if isinstance(p, Submodel) and key_of(p.name) == model.main), None)
    if main:
        parts.insert(0, parts.pop(main))
    return ModelFile(parts=parts, was_mpd=not model.meta.get("plain", False))


def write(model: Model, kind: str, show: dict | None = None, library: str | None = None, snap: str | None = None) -> bytes:
    source = to_model_file(model, show, library, snap)
    if kind == "fblk":
        return write_model_file(source, project=True, as_mpd=True)
    made = flexible.blocks(model)
    if kind == "mpd" or made:
        return write_model_file(source, project=False, as_mpd=True) + "".join(made).encode("utf-8")
    single = len(source.parts) == 1 and isinstance(source.parts[0], Submodel)
    if single:
        part = source.parts[0]
        if not any(isinstance(r, Title) for r in part.block.header):
            part.block.header.insert(0, Title(text=(part.name or FALLBACK).rsplit(".", 1)[0]))
        part.name = None
    return write_model_file(source, project=False, as_mpd=not single)
