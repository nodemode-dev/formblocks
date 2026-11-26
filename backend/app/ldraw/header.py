from __future__ import annotations

import re
from dataclasses import dataclass

from .colours import format_colour_code, parse_colour_code
from .errors import LineError
from .lines import IDENTITY, Matrix3, Record, Vec3, tokens
from .numbers import format_number, parse_number

ORIGINAL = "ORIGINAL"
UPDATE = "UPDATE"

OFFICIAL_TYPES = ("Part", "Subpart", "Primitive", "8_Primitive", "48_Primitive", "Shortcut")
QUALIFIERS = ("Alias", "Physical_Colour", "Flexible_Section")

_HISTORY = re.compile(r"(\S+)\s+(\[[^\]]*\]|\{[^}]*\})\s*(.*)", re.S)
_SPACES = re.compile(r"\s+")


def _line(*parts: str) -> str:
    return " ".join(p for p in parts if p)


@dataclass(frozen=True)
class Name(Record):
    name: str = ""

    line_type = 0

    def to_text(self) -> str:
        return _line("0", "Name:", self.name)


@dataclass(frozen=True)
class Author(Record):
    realname: str = ""
    username: str | None = None

    line_type = 0

    def to_text(self) -> str:
        user = f"[{self.username}]" if self.username is not None else ""
        return _line("0", "Author:", self.realname, user)


@dataclass(frozen=True)
class LdrawOrg(Record):
    kind: str = ""
    qualifiers: tuple[str, ...] = ()
    release: str | None = None
    date: str = ""

    line_type = 0

    def to_text(self) -> str:
        return _line("0", "!LDRAW_ORG", self.kind, *self.qualifiers, self.release or "", self.date)

    @property
    def unofficial(self) -> bool:
        return self.kind.startswith("Unofficial_")

    @property
    def base_kind(self) -> str:
        return self.kind.removeprefix("Unofficial_")

    @property
    def is_part_type(self) -> bool:
        return self.base_kind in OFFICIAL_TYPES


@dataclass(frozen=True)
class License(Record):
    text: str = ""

    line_type = 0

    def to_text(self) -> str:
        return _line("0", "!LICENSE", self.text)


@dataclass(frozen=True)
class Help(Record):
    text: str = ""

    line_type = 0

    def to_text(self) -> str:
        return _line("0", "!HELP", self.text)


@dataclass(frozen=True)
class Category(Record):
    name: str = ""

    line_type = 0

    def to_text(self) -> str:
        return _line("0", "!CATEGORY", self.name)


@dataclass(frozen=True)
class Keywords(Record):
    words: tuple[str, ...] = ()

    line_type = 0

    def to_text(self) -> str:
        return _line("0", "!KEYWORDS", ", ".join(self.words))


@dataclass(frozen=True)
class CmdLine(Record):
    text: str = ""

    line_type = 0

    def to_text(self) -> str:
        return _line("0", "!CMDLINE", self.text)


@dataclass(frozen=True)
class Preview(Record):
    colour: int = 16
    position: Vec3 = (0.0, 0.0, 0.0)
    matrix: Matrix3 = IDENTITY

    line_type = 0

    def to_text(self) -> str:
        numbers = " ".join(format_number(n) for n in (*self.position, *self.matrix))
        return _line("0", "!PREVIEW", format_colour_code(self.colour), numbers)


@dataclass(frozen=True)
class History(Record):
    date: str = ""
    who: str = ""
    text: str = ""

    line_type = 0

    def to_text(self) -> str:
        return _line("0", "!HISTORY", self.date, self.who, self.text)

    @property
    def username(self) -> str | None:
        return self.who[1:-1] if self.who.startswith("[") else None

    @property
    def realname(self) -> str | None:
        return self.who[1:-1] if self.who.startswith("{") else None


def parse_author(rest: str) -> tuple[str, str | None]:
    if rest.endswith("]") and "[" in rest:
        cut = rest.rindex("[")
        return rest[:cut].strip(), rest[cut + 1 : -1].strip()
    return rest, None


def parse_ldraw_org(words: list[str]) -> tuple[str, tuple[str, ...], str | None, str]:
    if not words:
        return "", (), None, ""
    kind, rest = words[0], words[1:]
    release, date = None, ""
    if len(rest) >= 2 and rest[-2] == UPDATE:
        release, date, rest = UPDATE, rest[-1], rest[:-2]
    elif rest and rest[-1] == ORIGINAL:
        release, rest = ORIGINAL, rest[:-1]
    return kind, tuple(rest), release, date


def parse_keywords(rest: str) -> tuple[str, ...]:
    words = (_SPACES.sub(" ", w).strip() for w in rest.split(","))
    return tuple(w for w in words if w)


def parse_history(rest: str) -> tuple[str, str, str]:
    match = _HISTORY.fullmatch(rest)
    if not match:
        return "", "", rest
    return match.group(1), match.group(2), match.group(3).strip()


def parse_preview(rest: str, line_no: int | None) -> tuple[int, Vec3, Matrix3]:
    found = tokens(rest)
    if len(found) != 13:
        raise LineError(line_no, "a colour and 12 numbers after !PREVIEW", rest)
    colour = parse_colour_code(found[0], line_no)
    values = [parse_number(t, line_no) for t in found[1:]]
    return colour, (values[0], values[1], values[2]), tuple(values[3:])


def parse_header_line(keyword: str, rest: str, line_no: int | None, source: str | None) -> Record | None:
    common = {"line_no": line_no, "source": source}
    if keyword == "Name:":
        return Name(name=rest, **common)
    if keyword == "Author:":
        realname, username = parse_author(rest)
        return Author(realname=realname, username=username, **common)
    if keyword == "!LDRAW_ORG":
        kind, qualifiers, release, date = parse_ldraw_org(tokens(rest))
        return LdrawOrg(kind=kind, qualifiers=qualifiers, release=release, date=date, **common)
    if keyword == "!LICENSE":
        return License(text=rest, **common)
    if keyword == "!HELP":
        return Help(text=rest, **common)
    if keyword == "!CATEGORY":
        return Category(name=rest, **common)
    if keyword == "!KEYWORDS":
        return Keywords(words=parse_keywords(rest), **common)
    if keyword == "!CMDLINE":
        return CmdLine(text=rest, **common)
    if keyword == "!PREVIEW":
        colour, position, matrix = parse_preview(rest, line_no)
        return Preview(colour=colour, position=position, matrix=matrix, **common)
    if keyword == "!HISTORY":
        date, who, text = parse_history(rest)
        return History(date=date, who=who, text=text, **common)
    return None
