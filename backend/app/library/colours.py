from __future__ import annotations

import colorsys
from dataclasses import dataclass
from pathlib import Path

from .headers import decode

MAIN_COLOUR = 16
EDGE_COLOUR = 24
FINISHES = ("CHROME", "PEARLESCENT", "RUBBER", "MATTE_METALLIC", "METAL")
GROUPS = ("solid", "transparent", "chrome", "pearl", "metallic", "rubber", "material")
HUES = ("reds", "oranges", "yellows", "greens", "blues", "purples", "pinks", "browns", "greys")
DIRECT_FIRST = 0x2000000
DIRECT_LAST = 0x2FFFFFF
FALLBACK_VALUE = "#9BA19D"
FALLBACK_EDGE = "#333333"


@dataclass(slots=True)
class Colour:
    code: int
    name: str
    value: str
    edge: str
    alpha: int = 255
    luminance: int = 0
    finish: str = ""
    material: str = ""
    defined: bool = True

    @property
    def label(self) -> str:
        return self.name.replace("_", " ")

    @property
    def group(self) -> str:
        if self.material:
            return "material"
        if self.finish == "CHROME":
            return "chrome"
        if self.finish == "PEARLESCENT":
            return "pearl"
        if self.finish in {"METAL", "MATTE_METALLIC"}:
            return "metallic"
        if self.finish == "RUBBER":
            return "rubber"
        if self.alpha < 255:
            return "transparent"
        return "solid"

    @property
    def hue(self) -> str:
        return hue_family(self.value)

    def as_dict(self) -> dict[str, object]:
        return {
            "code": self.code,
            "name": self.name,
            "label": self.label,
            "value": self.value,
            "edge": self.edge,
            "alpha": self.alpha,
            "luminance": self.luminance,
            "finish": self.finish or self.material,
            "group": self.group,
            "hue": self.hue,
            "defined": self.defined,
        }


def _rgb(text: str) -> str | None:
    word = text.strip()
    if word.startswith("#"):
        digits = word[1:]
    elif word.lower().startswith("0x"):
        digits = word[2:]
    else:
        return None
    if len(digits) != 6:
        return None
    try:
        int(digits, 16)
    except ValueError:
        return None
    return "#" + digits.upper()


def _int(text: str, default: int) -> int:
    try:
        return int(text)
    except ValueError:
        return default


def parse_colour_line(line: str) -> tuple[Colour, str] | None:
    words = line.split()
    if len(words) < 3 or words[0] != "0" or words[1].upper() != "!COLOUR":
        return None
    name = words[2]
    fields: dict[str, str] = {}
    finish = ""
    material = ""
    index = 3
    while index < len(words):
        tag = words[index].upper()
        if tag == "MATERIAL":
            material = words[index + 1].upper() if index + 1 < len(words) else "MATERIAL"
            break
        if tag in FINISHES:
            finish = tag
            index += 1
            continue
        if tag in {"CODE", "VALUE", "EDGE", "ALPHA", "LUMINANCE"} and index + 1 < len(words):
            fields.setdefault(tag, words[index + 1])
            index += 2
            continue
        index += 1
    if "CODE" not in fields or "VALUE" not in fields or "EDGE" not in fields:
        return None
    code = _int(fields["CODE"], -1)
    value = _rgb(fields["VALUE"])
    if code < 0 or value is None:
        return None
    colour = Colour(
        code=code,
        name=name,
        value=value,
        edge=value,
        alpha=max(0, min(255, _int(fields.get("ALPHA", "255"), 255))),
        luminance=max(0, min(255, _int(fields.get("LUMINANCE", "0"), 0))),
        finish=finish,
        material=material,
    )
    return colour, fields["EDGE"]


def hue_family(value: str) -> str:
    red, green, blue = (int(value[i:i + 2], 16) / 255 for i in (1, 3, 5))
    hue, light, saturation = colorsys.rgb_to_hls(red, green, blue)
    degrees = hue * 360
    if saturation < 0.18 or light < 0.08 or light > 0.94 or (light < 0.2 and saturation < 0.5):
        return "greys"
    if 15 <= degrees < 45 and light < 0.45:
        return "browns"
    if degrees < 15 or degrees >= 345:
        return "reds"
    if degrees < 45:
        return "oranges"
    if degrees < 70:
        return "yellows"
    if degrees < 170:
        return "greens"
    if degrees < 255:
        return "blues"
    if degrees < 290:
        return "purples"
    return "pinks"


class ColourTable:
    def __init__(self, colours: list[Colour], update: str = "") -> None:
        self.update = update
        self._order = [colour.code for colour in colours]
        self._by_code = {colour.code: colour for colour in colours}
        self._by_name = {colour.name.lower(): colour for colour in colours}

    def __len__(self) -> int:
        return len(self._order)

    def get(self, code: int) -> Colour | None:
        return self._by_code.get(code)

    def describe(self, code: int) -> Colour:
        known = self.get(code)
        if known is not None:
            return known
        if DIRECT_FIRST <= code <= DIRECT_LAST:
            value = f"#{code & 0xFFFFFF:06X}"
            return Colour(code=code, name=f"Direct_{value[1:]}", value=value, edge=FALLBACK_EDGE, defined=False)
        return Colour(code=code, name=f"Unknown_{code}", value=FALLBACK_VALUE, edge=FALLBACK_EDGE, defined=False)

    def find(self, word: str | int) -> Colour | None:
        if isinstance(word, int):
            return self.get(word)
        text = word.strip()
        if text.lstrip("-").isdigit():
            return self.get(int(text))
        return self._by_name.get(text.lower().replace(" ", "_"))

    def all(self) -> list[Colour]:
        return [self._by_code[code] for code in self._order]

    def swatches(self, group: str = "", hue: str = "", text: str = "") -> list[Colour]:
        words = text.lower().replace("_", " ").split()
        chosen = []
        for colour in self.all():
            if colour.code in (MAIN_COLOUR, EDGE_COLOUR):
                continue
            if group and colour.group != group:
                continue
            if hue and hue != "all" and colour.hue != hue:
                continue
            label = colour.label.lower()
            if words and not all(word in label or word == str(colour.code) for word in words):
                continue
            chosen.append(colour)
        return chosen

    def grouped(self) -> dict[str, list[Colour]]:
        groups: dict[str, list[Colour]] = {name: [] for name in GROUPS}
        for colour in self.swatches():
            groups[colour.group].append(colour)
        return groups


def parse_colours(text: str) -> ColourTable:
    colours: list[Colour] = []
    edges: dict[int, str] = {}
    seen: set[int] = set()
    update = ""
    for raw in text.removeprefix("﻿").splitlines():
        line = raw.strip()
        if line.startswith("0 !LDRAW_ORG") and not update:
            words = line.split()
            if "UPDATE" in words and words.index("UPDATE") + 1 < len(words):
                update = words[words.index("UPDATE") + 1]
            continue
        parsed = parse_colour_line(line)
        if parsed is None:
            continue
        colour, edge = parsed
        if colour.code in seen:
            continue
        seen.add(colour.code)
        colours.append(colour)
        edges[colour.code] = edge
    by_code = {colour.code: colour for colour in colours}
    for colour in colours:
        written = edges[colour.code]
        direct = _rgb(written)
        if direct is not None:
            colour.edge = direct
            continue
        target = by_code.get(_int(written, -1))
        colour.edge = target.value if target is not None else "#333333"
    return ColourTable(colours, update)


def read_colours(path: Path) -> ColourTable:
    return parse_colours(decode(path.read_bytes()))
