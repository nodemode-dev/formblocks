from __future__ import annotations

from dataclasses import dataclass

from .errors import StructureError
from .lines import Record

FILE = "FILE"
NOFILE = "NOFILE"
DATA = "!DATA"
CHUNK = "!:"


@dataclass(frozen=True)
class FileStart(Record):
    name: str = ""

    line_type = 0

    def to_text(self) -> str:
        return f"0 FILE {self.name}"


@dataclass(frozen=True)
class NoFile(Record):
    line_type = 0

    def to_text(self) -> str:
        return "0 NOFILE"


@dataclass(frozen=True)
class DataStart(Record):
    name: str = ""

    line_type = 0

    def to_text(self) -> str:
        return f"0 !DATA {self.name}"


@dataclass(frozen=True)
class DataChunk(Record):
    payload: str = ""

    line_type = 0

    def to_text(self) -> str:
        return f"0 !: {self.payload}"


def parse_mpd_line(keyword: str, rest: str, line_no: int | None, source: str | None) -> Record | None:
    common = {"line_no": line_no, "source": source}
    if keyword == FILE:
        if not rest:
            raise StructureError(line_no, "a file name after 0 FILE", source or "")
        return FileStart(name=rest, **common)
    if keyword == NOFILE:
        if rest:
            raise StructureError(line_no, "nothing after 0 NOFILE", rest)
        return NoFile(**common)
    if keyword == DATA:
        if not rest:
            raise StructureError(line_no, "a file name after 0 !DATA", source or "")
        return DataStart(name=rest, **common)
    if keyword == CHUNK:
        return DataChunk(payload=rest, **common)
    return None
