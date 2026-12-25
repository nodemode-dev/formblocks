from __future__ import annotations

from functools import lru_cache

REGULAR = [28, 29, 47, 64, 64, 98, 64, 30, 36, 36, 50, 66, 29, 46, 29, 36, 63, 41, 61, 63, 65, 61, 62, 57, 62, 62, 29, 30, 66, 66, 66, 51, 97, 69, 65, 73, 72, 60, 59, 75, 74, 27, 57, 67, 57, 90, 76, 76, 64, 76, 64, 64, 65, 74, 69, 99, 68, 68, 63, 36, 36, 36, 47, 46, 32, 56, 61, 57, 61, 58, 37, 61, 59, 24, 24, 55, 24, 88, 59, 60, 61, 61, 38, 53, 36, 59, 57, 82, 55, 57, 55, 43, 34, 43, 66]
BOLD = [24, 34, 55, 65, 65, 99, 67, 34, 38, 38, 56, 68, 33, 47, 33, 39, 67, 43, 63, 65, 68, 64, 65, 58, 65, 65, 33, 34, 68, 68, 68, 56, 99, 75, 66, 74, 72, 61, 59, 75, 75, 28, 58, 72, 57, 93, 77, 76, 65, 78, 66, 65, 67, 73, 75, 99, 74, 73, 66, 38, 39, 38, 49, 48, 37, 58, 63, 59, 63, 60, 40, 63, 62, 27, 27, 58, 27, 91, 62, 61, 63, 63, 41, 56, 37, 62, 60, 85, 58, 60, 57, 47, 37, 47, 68]
MONO_WIDTH = 0.6
WIDE = 1.0
SAFE = 1.04
FAMILY = {"Inter": 1.0, "Source Sans 3": 0.96, "Source Serif 4": 1.02}


def _face(face) -> str:
    return str(face[0]) if isinstance(face, (list, tuple)) and face else "Inter"


def width(text: str, size: float, face=None, bold: bool = False, caps: bool = False) -> float:
    return _ems(text, _face(face), bold, caps) * size


@lru_cache(maxsize=8192)
def _ems(text: str, name: str, bold: bool, caps: bool) -> float:
    shown = text.upper() if caps else text
    extra = 0.06 * len(shown) if caps else 0.0
    if "mono" in name.lower():
        return (sum(MONO_WIDTH if ord(c) < 0x2E80 else WIDE for c in shown) + extra) * SAFE
    table = BOLD if bold else REGULAR
    total = sum(table[ord(c) - 32] / 100 if 32 <= ord(c) < 127 else 0.62 if ord(c) < 0x2E80 else WIDE for c in shown)
    return (total * FAMILY.get(name, 1.08) + extra) * SAFE


def shrink(text: str, room: float, size: float, least: float, face=None, bold: bool = False, caps: bool = False) -> tuple[str, float]:
    want = width(text, size, face, bold, caps)
    if want > room:
        size = max(least, size * room / want)
    return cut(text, room, size, face, bold, caps), size


def cut(text: str, room: float, size: float, face=None, bold: bool = False, caps: bool = False) -> str:
    if width(text, size, face, bold, caps) <= room:
        return text
    end = len(text)
    while end > 1 and width(text[:end].rstrip() + "...", size, face, bold, caps) > room:
        end -= 1
    return text[:end].rstrip() + "..."


def wrap(text: str, room: float, size: float, lines: int, face=None, bold: bool = False) -> list[str]:
    out: list[str] = []
    line = ""
    for word in text.split():
        while width(word, size, face, bold) > room and len(word) > 1:
            end = len(word)
            while end > 1 and width(word[:end], size, face, bold) > room - (width(line + " ", size, face, bold) if line else 0):
                end -= 1
            if end <= 1 and line:
                out.append(line)
                line = ""
                continue
            line = (line + " " + word[:end]).strip()
            out.append(line)
            line, word = "", word[end:]
        joined = (line + " " + word).strip()
        if line and width(joined, size, face, bold) > room:
            out.append(line)
            line = word
        else:
            line = joined
    if line:
        out.append(line)
    if lines and len(out) > lines:
        out = out[:lines - 1] + [cut(" ".join(out[lines - 1:]), room, size, face, bold)]
    return out
