from __future__ import annotations

from dataclasses import dataclass, field

from .errors import LDrawError, LineError
from .lines import DRAWING_TYPES, Blank, Record, SubfileRef

CERTIFY = "CERTIFY"
NOCERTIFY = "NOCERTIFY"
CLIP = "CLIP"
NOCLIP = "NOCLIP"
INVERTNEXT = "INVERTNEXT"
CW = "CW"
CCW = "CCW"

WINDINGS = (CW, CCW)
STATEMENTS = (CERTIFY, NOCERTIFY, CW, CCW, CLIP, NOCLIP, INVERTNEXT)


@dataclass(frozen=True)
class Bfc(Record):
    statement: str = CERTIFY
    winding: str | None = None

    line_type = 0

    def to_text(self) -> str:
        parts = ["0", "BFC", self.statement]
        if self.winding is not None:
            parts.append(self.winding)
        return " ".join(parts)

    @property
    def sets_winding(self) -> str | None:
        if self.statement in WINDINGS:
            return self.statement
        if self.statement == CERTIFY:
            return self.winding or CCW
        return self.winding


def parse_bfc(params: list[str], line_no: int | None = None, source: str | None = None) -> Bfc:
    def made(statement: str, winding: str | None = None) -> Bfc:
        return Bfc(statement=statement, winding=winding, line_no=line_no, source=source)

    if len(params) == 1 and params[0] in STATEMENTS:
        return made(params[0])
    if len(params) == 2:
        first, second = params
        if first in (CERTIFY, CLIP) and second in WINDINGS:
            return made(first, second)
        if first in WINDINGS and second == CLIP:
            return made(CLIP, first)
    raise LineError(
        line_no,
        "BFC followed by CERTIFY [CW|CCW], NOCERTIFY, CW, CCW, CLIP [CW|CCW], NOCLIP or INVERTNEXT",
        " ".join(params),
    )


@dataclass
class BfcState:
    certified: bool | None = None
    winding: str = CCW
    clip: bool = True
    invert_next: bool = False
    seen_drawing: bool = False
    declared: bool = False
    issues: list[LDrawError] = field(default_factory=list)

    @property
    def culling(self) -> bool:
        return bool(self.certified) and self.clip

    def feed(self, record: Record) -> bool:
        if isinstance(record, Bfc):
            self._statement(record)
            return False
        if isinstance(record, Blank):
            return False
        inverted = False
        if isinstance(record, DRAWING_TYPES):
            if not self.seen_drawing:
                self.seen_drawing = True
                if self.certified is None:
                    self.certified = False
            if isinstance(record, SubfileRef):
                inverted = self.invert_next
        self.invert_next = False
        return inverted

    def _statement(self, record: Bfc) -> None:
        if record.statement in (CERTIFY, NOCERTIFY):
            if self.declared or self.seen_drawing:
                self.issues.append(LineError(record.line_no, "one CERTIFY or NOCERTIFY, before the first drawing line", record.to_text()))
                return
            self.declared = True
            self.certified = record.statement == CERTIFY
            if self.certified:
                self.winding = record.sets_winding or CCW
            return
        if self.certified is False:
            return
        if self.certified is None and not self.seen_drawing:
            self.certified = True
        if record.statement == INVERTNEXT:
            self.invert_next = True
            return
        winding = record.sets_winding
        if winding is not None:
            self.winding = winding
        if record.statement == CLIP:
            self.clip = True
        elif record.statement == NOCLIP:
            self.clip = False
