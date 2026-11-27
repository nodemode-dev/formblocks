from __future__ import annotations

import base64
import binascii
import re
from collections.abc import Sequence
from dataclasses import dataclass, field

from .errors import LDrawError, StructureError
from .lines import DRAWING_TYPES, BadLine, Blank, Record, references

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


CHUNK_WIDTH = 80
_BASE64 = re.compile(r"[A-Za-z0-9+/]*")
_LAST_CHUNK = re.compile(r"[A-Za-z0-9+/]*={0,2}")


def same_name(a: str, b: str) -> bool:
    return normalise_name(a) == normalise_name(b)


def normalise_name(name: str) -> str:
    return name.strip().replace("\\", "/").lower()


@dataclass
class MpdFile:
    name: str | None
    lines: list[Record] = field(default_factory=list)
    trailer: list[Record] = field(default_factory=list)


@dataclass
class DataBlock:
    name: str
    lines: list[Record] = field(default_factory=list)
    trailer: list[Record] = field(default_factory=list)

    @property
    def chunks(self) -> list[DataChunk]:
        return [r for r in self.lines if isinstance(r, DataChunk)]

    def payload(self) -> bytes:
        joined = "".join(c.payload for c in self.chunks)
        joined += "=" * (-len(joined) % 4)
        return base64.b64decode(joined, validate=True)

    @classmethod
    def from_bytes(cls, name: str, data: bytes) -> DataBlock:
        text = base64.b64encode(data).decode("ascii")
        return cls(name, [DataChunk(payload=text[i : i + CHUNK_WIDTH]) for i in range(0, len(text), CHUNK_WIDTH)])


Block = MpdFile | DataBlock


@dataclass
class MpdDocument:
    blocks: list[Block] = field(default_factory=list)
    preamble: list[Record] = field(default_factory=list)
    issues: list[LDrawError] = field(default_factory=list)
    is_mpd: bool = False

    @property
    def files(self) -> list[MpdFile]:
        return [b for b in self.blocks if isinstance(b, MpdFile)]

    @property
    def data(self) -> list[DataBlock]:
        return [b for b in self.blocks if isinstance(b, DataBlock)]

    @property
    def main(self) -> MpdFile | None:
        files = self.files
        return files[0] if files else None

    def find(self, name: str) -> Block | None:
        for block in self.blocks:
            if block.name is not None and same_name(block.name, name):
                return block
        return None

    def reachable(self) -> set[str]:
        main = self.main
        if main is None:
            return set()
        uses = {normalise_name(f.name): references(f.lines) for f in self.files if f.name is not None}
        return reachable_names(main.name or "", uses)


def reachable_names(main: str, uses: dict[str, list[str]]) -> set[str]:
    seen = {normalise_name(main)}
    waiting = [normalise_name(main)]
    while waiting:
        for name in uses.get(waiting.pop(), []):
            key = normalise_name(name)
            if key not in seen and key in uses:
                seen.add(key)
                waiting.append(key)
    return seen


def _check_chunks(block: DataBlock, issues: list[LDrawError]) -> None:
    chunks = block.chunks
    for index, chunk in enumerate(chunks):
        last = index == len(chunks) - 1
        text = chunk.payload
        if not (_LAST_CHUNK if last else _BASE64).fullmatch(text):
            issues.append(StructureError(chunk.line_no, "base64 characters A-Z a-z 0-9 + / in a 0 !: line", text))
        elif len(text) > CHUNK_WIDTH:
            issues.append(StructureError(chunk.line_no, f"at most {CHUNK_WIDTH} characters in a 0 !: line", f"{len(text)} characters"))
        elif not last and (len(text) % 4 or len(text) != len(chunks[0].payload)):
            issues.append(StructureError(chunk.line_no, "0 !: lines of one length, a multiple of 4, before the last", f"{len(text)} characters"))
    try:
        block.payload()
    except (binascii.Error, ValueError):
        issues.append(StructureError(chunks[0].line_no if chunks else None, f"base64 data that decodes in !DATA {block.name}", ""))


def split_mpd(records: Sequence[Record]) -> MpdDocument:
    document = MpdDocument(is_mpd=any(isinstance(r, (FileStart, DataStart)) for r in records))
    if not document.is_mpd:
        document.blocks.append(MpdFile(None, list(records)))
        document.issues += [r.error for r in records if isinstance(r, BadLine) and r.error]
        return document
    current: Block | None = None
    ignoring = False
    for record in records:
        if isinstance(record, FileStart):
            current, ignoring = MpdFile(record.name), False
            document.blocks.append(current)
            continue
        if isinstance(record, DataStart):
            current, ignoring = DataBlock(record.name), False
            document.blocks.append(current)
            continue
        if current is None:
            document.preamble.append(record)
            if isinstance(record, (*DRAWING_TYPES, BadLine)):
                document.issues.append(StructureError(record.line_no, "only comments before the first 0 FILE", record.to_text()))
            continue
        if ignoring:
            current.trailer.append(record)
            continue
        if isinstance(record, NoFile):
            ignoring = True
            continue
        if isinstance(current, DataBlock) and not isinstance(record, (DataChunk, Blank)):
            document.issues.append(StructureError(record.line_no, f"only 0 !: lines in !DATA {current.name}", record.to_text()))
        if isinstance(record, BadLine) and record.error:
            document.issues.append(record.error)
        current.lines.append(record)
    for block in document.data:
        _check_chunks(block, document.issues)
    return document


def join_mpd(document: MpdDocument, as_mpd: bool | None = None) -> list[Record]:
    if as_mpd is None:
        as_mpd = document.is_mpd or len(document.blocks) != 1
    if not as_mpd:
        if len(document.blocks) != 1 or not isinstance(document.blocks[0], MpdFile):
            raise StructureError(None, "one model and no data blocks for a single-file text", f"{len(document.blocks)} blocks")
        return list(document.blocks[0].lines)
    out: list[Record] = []
    for block in document.blocks:
        if not block.name:
            raise StructureError(None, "a name for every block of a multi-part text", "a block with no name")
        out.append(FileStart(name=block.name) if isinstance(block, MpdFile) else DataStart(name=block.name))
        out += block.lines
        if block.trailer:
            out.append(NoFile())
            out += block.trailer
    return out
