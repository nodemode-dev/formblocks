from __future__ import annotations

import re
from collections.abc import Iterable
from dataclasses import dataclass

from .errors import LDrawError, LineError
from .lines import BadLine, Blank, Record, parse_drawing, split_fields
from .meta import parse_meta, title_of
from .mpd import DataStart, FileStart, NoFile

UTF8 = "utf-8"
CP1252 = "cp1252"
LATIN1 = "latin-1"
BOM = "﻿"
CRLF = "\r\n"

_BREAK = re.compile(r"\r\n|\n|\r")


@dataclass(frozen=True)
class Decoded:
    text: str
    encoding: str
    had_bom: bool


def decode_bytes(data: bytes) -> Decoded:
    had_bom = data.startswith(BOM.encode(UTF8))
    if had_bom:
        data = data[3:]
    for encoding in (UTF8, CP1252, LATIN1):
        try:
            return Decoded(data.decode(encoding), encoding, had_bom)
        except UnicodeDecodeError:
            continue
    raise AssertionError("latin-1 decodes every byte")


def encode_text(text: str) -> bytes:
    return text.encode(UTF8)


def split_lines(text: str) -> list[str]:
    if text.startswith(BOM):
        text = text[1:]
    if not text:
        return []
    lines = _BREAK.split(text)
    if lines and lines[-1] == "":
        lines.pop()
    return lines


def parse_line(text: str, line_no: int | None = None) -> Record:
    try:
        found, _ = split_fields(text, 1)
        if not found:
            return Blank(text=text, line_no=line_no, source=text)
        if found[0] == "0":
            return parse_meta(text, line_no)
        if found[0] in ("1", "2", "3", "4", "5"):
            return parse_drawing(text, line_no)
        raise LineError(line_no, "a line type from 0 to 5", found[0])
    except LDrawError as error:
        if error.line_no is None:
            error = error.at(line_no)
        return BadLine(text=text, error=error, line_no=line_no, source=text)


def parse_text(source: str | bytes) -> list[Record]:
    text = decode_bytes(source).text if isinstance(source, bytes) else source
    records: list[Record] = []
    expect_title = True
    for line_no, line in enumerate(split_lines(text), 1):
        record = parse_line(line, line_no)
        if isinstance(record, Blank):
            records.append(record)
            continue
        if expect_title and record.line_type == 0 and not isinstance(record, (FileStart, DataStart, NoFile)):
            record = title_of(line, line_no)
        if isinstance(record, BadLine) and expect_title and split_fields(line, 1)[0][:1] == ["0"]:
            record = title_of(line, line_no)
        expect_title = isinstance(record, FileStart)
        records.append(record)
    return records


def issues(records: Iterable[Record]) -> list[LDrawError]:
    return [r.error for r in records if isinstance(r, BadLine) and r.error is not None]


def write_text(records: Iterable[Record]) -> str:
    lines = [r.to_text() for r in records]
    return CRLF.join(lines) + CRLF if lines else ""


def write_bytes(records: Iterable[Record]) -> bytes:
    return encode_text(write_text(records))
