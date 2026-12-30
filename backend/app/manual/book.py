from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class Row:
    count: int
    part: str
    number: str
    description: str
    colour: str
    hex: str
    code: int = 16
    size: tuple[float, float] = (60.0, 46.0)
    pictured: bool = True
    shot: object | None = None


@dataclass
class Step:
    number: int
    shot: object | None = None
    rows: list[Row] = field(default_factory=list)
    sub: object | None = None
    sub_count: int = 1
    group: str | None = None
    brk: bool = False
    per_page: int | None = None
    zoom: float | None = None
    details: list = field(default_factory=list)
    notes: list = field(default_factory=list)
    submodel: str | None = None
    index: int = 0
    layout: dict = field(default_factory=dict)
    arrows: list = field(default_factory=list)


@dataclass
class Manual:
    title: str
    subtitle: str
    steps: list[Step]
    bom: list[Row]
    parts: int
    credit: str
    cover: object | None = None
    finals: list = field(default_factory=list)


def chunks(steps: list[Step], per: int) -> list[tuple[int, list[Step], int]]:
    out: list[tuple[int, list[Step], int]] = []
    running: dict = {}
    current: list[Step] = []
    start, size = 0, per
    for i, s in enumerate(steps):
        if s.per_page:
            running[s.group] = s.per_page
        want = running.get(s.group, per)
        if current and (len(current) >= size or s.brk or s.per_page or s.group != current[-1].group):
            out.append((start, current, size))
            current = []
        if not current:
            start, size = i, want
        current.append(s)
    if current:
        out.append((start, current, size))
    return out
