from __future__ import annotations

import re
from collections.abc import Iterable
from dataclasses import dataclass, field

from .colours import EDGE_COLOUR, format_colour_code, parse_colour_code
from .errors import LDrawError, LineError
from .numbers import format_number, parse_number

Vec3 = tuple[float, float, float]
Matrix3 = tuple[float, float, float, float, float, float, float, float, float]

IDENTITY: Matrix3 = (1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0)

_TOKEN = re.compile(r"\S+")


def tokens(text: str) -> list[str]:
    return _TOKEN.findall(text)


def split_fields(text: str, count: int) -> tuple[list[str], str]:
    found: list[str] = []
    end = 0
    for match in _TOKEN.finditer(text):
        if len(found) == count:
            break
        found.append(match.group())
        end = match.end()
    return found, text[end:].strip()


@dataclass(frozen=True)
class Record:
    line_no: int | None = field(default=None, compare=False, repr=False, kw_only=True)
    source: str | None = field(default=None, compare=False, repr=False, kw_only=True)

    line_type = -1

    def to_text(self) -> str:
        raise NotImplementedError


@dataclass(frozen=True)
class Blank(Record):
    text: str = ""

    def to_text(self) -> str:
        return self.text


@dataclass(frozen=True)
class BadLine(Record):
    text: str = ""
    error: LDrawError | None = field(default=None, compare=False)

    def to_text(self) -> str:
        return self.text


@dataclass(frozen=True)
class Meta(Record):
    text: str = ""

    line_type = 0

    def to_text(self) -> str:
        return self.text

    @property
    def body(self) -> str:
        return split_fields(self.text, 1)[1]


def _points(values: list[float], count: int) -> tuple[Vec3, ...]:
    return tuple((values[i * 3], values[i * 3 + 1], values[i * 3 + 2]) for i in range(count))


def _write(line_type: int, colour: int, numbers: list[float]) -> str:
    return " ".join([str(line_type), format_colour_code(colour), *(format_number(n) for n in numbers)])


@dataclass(frozen=True)
class SubfileRef(Record):
    colour: int = 16
    position: Vec3 = (0.0, 0.0, 0.0)
    matrix: Matrix3 = IDENTITY
    name: str = ""

    line_type = 1

    def to_text(self) -> str:
        return _write(1, self.colour, [*self.position, *self.matrix]) + " " + self.name

    def determinant(self) -> float:
        a, b, c, d, e, f, g, h, i = self.matrix
        return a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)

    def transform(self) -> tuple[tuple[float, float, float, float], ...]:
        a, b, c, d, e, f, g, h, i = self.matrix
        x, y, z = self.position
        return ((a, b, c, x), (d, e, f, y), (g, h, i, z), (0.0, 0.0, 0.0, 1.0))


@dataclass(frozen=True)
class EdgeLine(Record):
    colour: int = EDGE_COLOUR
    points: tuple[Vec3, Vec3] = ((0.0, 0.0, 0.0), (0.0, 0.0, 0.0))
    extra: tuple[float, ...] = field(default=(), compare=False, repr=False, kw_only=True)

    line_type = 2

    def to_text(self) -> str:
        return _write(2, self.colour, [*(n for p in self.points for n in p), *self.extra])


@dataclass(frozen=True)
class Triangle(Record):
    colour: int = 16
    points: tuple[Vec3, Vec3, Vec3] = ((0.0, 0.0, 0.0),) * 3
    extra: tuple[float, ...] = field(default=(), compare=False, repr=False, kw_only=True)

    line_type = 3

    def to_text(self) -> str:
        return _write(3, self.colour, [*(n for p in self.points for n in p), *self.extra])


@dataclass(frozen=True)
class Quad(Record):
    colour: int = 16
    points: tuple[Vec3, Vec3, Vec3, Vec3] = ((0.0, 0.0, 0.0),) * 4
    extra: tuple[float, ...] = field(default=(), compare=False, repr=False, kw_only=True)

    line_type = 4

    def to_text(self) -> str:
        return _write(4, self.colour, [*(n for p in self.points for n in p), *self.extra])


@dataclass(frozen=True)
class OptionalLine(Record):
    colour: int = EDGE_COLOUR
    points: tuple[Vec3, Vec3, Vec3, Vec3] = ((0.0, 0.0, 0.0),) * 4
    extra: tuple[float, ...] = field(default=(), compare=False, repr=False, kw_only=True)

    line_type = 5

    def to_text(self) -> str:
        return _write(5, self.colour, [*(n for p in self.points for n in p), *self.extra])


_SHAPES = {2: (EdgeLine, 2), 3: (Triangle, 3), 4: (Quad, 4), 5: (OptionalLine, 4)}

DRAWING_TYPES = (SubfileRef, EdgeLine, Triangle, Quad, OptionalLine)

NAME_LIMIT = 255
NAME_AVOID = "&#|?"


def name_problems(name: str) -> list[str]:
    problems: list[str] = []
    if not name.strip():
        problems.append("the file name is empty")
    if len(name) > NAME_LIMIT:
        problems.append(f"the file name is longer than {NAME_LIMIT} characters")
    avoided = sorted({c for c in name if c in NAME_AVOID})
    if avoided:
        problems.append("the file name holds " + " ".join(avoided) + ", which file names should avoid")
    return problems


def references(records: Iterable[Record]) -> list[str]:
    return [r.name for r in records if isinstance(r, SubfileRef)]


SINGULAR = 1e-9


def warnings(records: Iterable[Record]) -> list[LDrawError]:
    found: list[LDrawError] = []
    for record in records:
        if not isinstance(record, SubfileRef):
            continue
        if record.colour == EDGE_COLOUR:
            found.append(LineError(record.line_no, "a colour other than 24 on a type 1 line", "24"))
        if abs(record.determinant()) <= SINGULAR:
            found.append(LineError(record.line_no, "a matrix that is not singular on a type 1 line", "determinant 0"))
        for problem in name_problems(record.name):
            found.append(LineError(record.line_no, "a file name the format allows", problem))
    return found


def parse_drawing(text: str, line_no: int | None = None) -> Record:
    head, rest = split_fields(text, 1)
    line_type = head[0] if head else ""
    if line_type == "1":
        found, name = split_fields(text, 14)
        if len(found) < 14:
            raise LineError(line_no, "a colour, 3 position numbers and 9 matrix numbers on a type 1 line", text.strip())
        if not name:
            raise LineError(line_no, "a file name after the matrix on a type 1 line", text.strip())
        colour = parse_colour_code(found[1], line_no)
        values = [parse_number(t, line_no) for t in found[2:14]]
        return SubfileRef(
            colour=colour,
            position=(values[0], values[1], values[2]),
            matrix=tuple(values[3:12]),
            name=name,
            line_no=line_no,
            source=text,
        )
    if line_type in ("2", "3", "4", "5"):
        kind, count = _SHAPES[int(line_type)]
        found = tokens(text)
        wanted = 2 + count * 3
        if len(found) < wanted:
            raise LineError(line_no, f"at least {wanted - 1} fields after the type on a type {line_type} line", f"{len(found) - 1} fields")
        colour = parse_colour_code(found[1], line_no)
        values = [parse_number(t, line_no) for t in found[2:]]
        return kind(colour=colour, points=_points(values, count), extra=tuple(values[count * 3:]), line_no=line_no, source=text)
    raise LineError(line_no, "a line type from 0 to 5", line_type)
