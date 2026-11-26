from __future__ import annotations

import re

from .errors import LineError

MAIN_COLOUR = 16
EDGE_COLOUR = 24
DIRECT_BASE = 0x2000000
DIRECT_LAST = 0x2FFFFFF
HEX_FORM_FROM = 0x1000000

_DECIMAL_CODE = re.compile(r"\d+")
_HEX_CODE = re.compile(r"0[xX][0-9A-Fa-f]+")


def parse_colour_code(token: str, line_no: int | None = None) -> int:
    if _DECIMAL_CODE.fullmatch(token):
        return int(token)
    if _HEX_CODE.fullmatch(token):
        return int(token, 16)
    raise LineError(line_no, "a colour number, decimal or 0x2RRGGBB", token)


def format_colour_code(code: int) -> str:
    if code < 0:
        raise ValueError(f"colour code {code} is negative")
    if code >= HEX_FORM_FROM:
        return f"0x{code:X}"
    return str(code)


def is_direct(code: int) -> bool:
    return DIRECT_BASE <= code <= DIRECT_LAST


def direct_rgb(code: int) -> tuple[int, int, int]:
    if not is_direct(code):
        raise ValueError(f"colour code {code} is not a direct colour")
    value = code - DIRECT_BASE
    return (value >> 16) & 0xFF, (value >> 8) & 0xFF, value & 0xFF


def direct_code(red: int, green: int, blue: int) -> int:
    for part in (red, green, blue):
        if not 0 <= part <= 255:
            raise ValueError(f"colour part {part} is outside 0 to 255")
    return DIRECT_BASE + (red << 16) + (green << 8) + blue


def resolve_code(code: int, current: int, edge_of) -> int:
    if code == MAIN_COLOUR:
        return current
    if code == EDGE_COLOUR:
        return edge_of(current)
    return code
