from __future__ import annotations

from collections.abc import Iterator, Sequence
from dataclasses import dataclass, field, replace

from .bfc import INVERTNEXT, Bfc
from .formblocks import STATE_TYPES, NextPlacement, ProjectState, StepCamera, StepName, clean_name, read_state, scene_records, state_records
from .header import Header, Title, header_length, read_header
from .lines import Blank, Record, SubfileRef
from .meta import StepBreak


def _is_invertnext(record: Record) -> bool:
    return isinstance(record, Bfc) and record.statement == INVERTNEXT


@dataclass
class Step:
    lines: list[Record] = field(default_factory=list)
    name: str | None = None
    flags: dict[int, NextPlacement] = field(default_factory=dict)
    closed: bool = False
    camera: StepCamera | None = None

    def placements(self) -> Iterator[tuple[int, SubfileRef]]:
        for index, record in enumerate(self.lines):
            if isinstance(record, SubfileRef):
                yield index, record


@dataclass
class ModelBlock:
    header: list[Record] = field(default_factory=list)
    state: ProjectState = field(default_factory=lambda: ProjectState(version=None))
    steps: list[Step] = field(default_factory=lambda: [Step()])

    def read_header(self) -> Header:
        return read_header(self.header)

    def placements(self) -> Iterator[tuple[int, int, SubfileRef]]:
        for number, step in enumerate(self.steps, 1):
            for index, record in step.placements():
                yield number, index, record


def split_steps(records: Sequence[Record]) -> list[Step]:
    steps: list[Step] = []
    current = Step()
    pending: NextPlacement | None = None
    passed_invert = False
    marked = False
    for record in records:
        if isinstance(record, StepBreak):
            current.closed = True
            steps.append(current)
            current, pending, marked = Step(), None, False
            continue
        if isinstance(record, NextPlacement):
            if pending is not None and not passed_invert:
                record = replace(pending, hidden=pending.hidden or record.hidden, open=pending.open or record.open, pivot=record.pivot if record.pivot is not None else pending.pivot, frozen=pending.frozen or record.frozen, glow=record.glow or pending.glow, glow_colour=record.glow_colour or pending.glow_colour, material=record.material or pending.material)
            pending, passed_invert = record, False
            continue
        if isinstance(record, StepName):
            if current.name is None:
                current.name = clean_name(record.name) or None
            pending, marked = None, True
            continue
        if isinstance(record, StepCamera):
            if current.camera is None:
                current.camera = record
            pending = None
            continue
        if isinstance(record, STATE_TYPES):
            pending = None
            continue
        if _is_invertnext(record) and pending is not None and not passed_invert:
            passed_invert = True
        elif isinstance(record, SubfileRef) and pending is not None:
            current.flags[len(current.lines)] = pending
            pending = None
        else:
            pending = None
        current.lines.append(record)
    trailing_blanks = all(isinstance(r, Blank) for r in current.lines) and current.name is None and current.camera is None and not marked
    if not steps or not trailing_blanks:
        steps.append(current)
    return steps


def _said(flag: NextPlacement, placement_state: bool) -> list[NextPlacement]:
    said = []
    if placement_state and flag.frozen:
        said.append(NextPlacement(frozen=True))
    if flag.glow:
        said.append(NextPlacement(glow=flag.glow, glow_colour=flag.glow_colour))
    if flag.material:
        said.append(NextPlacement(material=flag.material))
    if placement_state and (flag.hidden or flag.open):
        said.append(NextPlacement(hidden=flag.hidden, open=flag.open))
    if flag.pivot is not None:
        said.append(NextPlacement(pivot=flag.pivot))
    return said


def join_steps(steps: Sequence[Step], placement_state: bool = True) -> list[Record]:
    out: list[Record] = []
    last = len(steps) - 1
    for number, step in enumerate(steps):
        if step.name:
            out.append(StepName(name=clean_name(step.name)))
        if step.camera is not None:
            out.append(step.camera)
        for index, record in enumerate(step.lines):
            flag = step.flags.get(index)
            if flag is not None and isinstance(record, SubfileRef):
                for line in _said(flag, placement_state):
                    if index > 0 and _is_invertnext(step.lines[index - 1]):
                        out.insert(len(out) - 1, line)
                    else:
                        out.append(line)
            out.append(record)
        if placement_state and number == last and number > 0 and not step.name and step.camera is None and all(isinstance(r, Blank) for r in step.lines):
            out.append(StepName(name=""))
        if step.closed or number < last:
            out.append(StepBreak())
    return out


def read_block(records: Sequence[Record]) -> ModelBlock:
    end = header_length(records)
    body = records[end:]
    return ModelBlock(header=list(records[:end]), state=read_state(body), steps=split_steps(body))


def _needs_title(header: list[Record], body: list[Record], project: bool) -> bool:
    return not any(isinstance(r, Title) for r in header)


def write_block(block: ModelBlock, project: bool = False, main: bool = True, title: str = "") -> list[Record]:
    header = list(block.header)
    body: list[Record] = state_records(block.state) if project and main else scene_records(block.state) if main else []
    body += join_steps(block.steps, placement_state=project)
    if _needs_title(header, body, project):
        header.insert(0, Title(text=title))
    return header + body
