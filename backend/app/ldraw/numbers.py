from __future__ import annotations

import math
import re
from decimal import Decimal

from .errors import LineError

_DECIMAL = re.compile(r"[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?")
_INTEGER = re.compile(r"[+-]?\d+")


def parse_number(token: str, line_no: int | None = None) -> float:
    if not _DECIMAL.fullmatch(token):
        raise LineError(line_no, "a decimal number", token)
    value = float(token)
    if not math.isfinite(value):
        raise LineError(line_no, "a finite number", token)
    return value


def parse_int(token: str, line_no: int | None = None) -> int:
    if not _INTEGER.fullmatch(token):
        raise LineError(line_no, "a whole number", token)
    return int(token)


def _strip_zeros(text: str) -> str:
    if "." in text:
        text = text.rstrip("0").rstrip(".")
    if text in ("-0", "+0", ""):
        return "0"
    return text


def format_number(value: float) -> str:
    if not math.isfinite(value):
        raise ValueError(f"cannot write {value!r} in an LDraw file")
    if value == 0:
        return "0"
    if value.is_integer() and abs(value) < 1e16:
        return str(int(value))
    text = repr(float(value))
    if "e" in text or "E" in text:
        text = format(Decimal(text), "f")
    return _strip_zeros(text)


def format_fixed(value: float, places: int = 3) -> str:
    if not math.isfinite(value):
        raise ValueError(f"cannot write {value!r} in an LDraw file")
    return _strip_zeros(f"{value:.{places}f}")
