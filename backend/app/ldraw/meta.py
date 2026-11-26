from __future__ import annotations

from dataclasses import dataclass

from .bfc import parse_bfc
from .colour_table import COLOUR, parse_colour_definition
from .formblocks import FORMBLOCKS, parse_formblocks_line
from .header import parse_header_line
from .lines import Meta, Record, split_fields, tokens
from .mpd import parse_mpd_line

STEP = "STEP"
COMMENT = "//"


@dataclass(frozen=True)
class Title(Record):
    text: str = ""

    line_type = 0

    def to_text(self) -> str:
        return f"0 {self.text}" if self.text else "0"


@dataclass(frozen=True)
class Comment(Record):
    text: str = ""

    line_type = 0

    def to_text(self) -> str:
        return f"0 {COMMENT} {self.text}" if self.text else f"0 {COMMENT}"


@dataclass(frozen=True)
class Step(Record):
    line_type = 0

    def to_text(self) -> str:
        return f"0 {STEP}"


def title_of(text: str, line_no: int | None = None) -> Title:
    return Title(text=split_fields(text, 1)[1], line_no=line_no, source=text)


def parse_meta(text: str, line_no: int | None = None) -> Record:
    found, rest = split_fields(text, 2)
    keyword = found[1] if len(found) > 1 else ""
    common = {"line_no": line_no, "source": text}
    if keyword.startswith(COMMENT):
        body = text[text.index(COMMENT) + len(COMMENT) :].rstrip()
        return Comment(text=body[1:] if body.startswith(" ") else body, **common)
    if keyword == STEP and not rest:
        return Step(**common)
    if keyword == "BFC":
        return parse_bfc(tokens(rest), line_no, text)
    if keyword == COLOUR:
        return parse_colour_definition(rest, line_no, text)
    if keyword == FORMBLOCKS:
        own = parse_formblocks_line(rest, line_no, text)
        if own is not None:
            return own
        return Meta(text=text, **common)
    for parse in (parse_header_line, parse_mpd_line):
        record = parse(keyword, rest, line_no, text)
        if record is not None:
            return record
    return Meta(text=text, **common)
