from __future__ import annotations

import re
from collections.abc import Iterable
from dataclasses import dataclass, field

from .colours import EDGE_COLOUR, MAIN_COLOUR, direct_code, direct_rgb, is_direct
from .errors import ColourError, LDrawError
from .lines import Record, tokens
from .numbers import format_number, parse_number

COLOUR = "!COLOUR"
FINISHES = ("CHROME", "PEARLESCENT", "RUBBER", "MATTE_METALLIC", "METAL")
MATERIALS = ("GLITTER", "SPECKLE", "FABRIC")
FABRICS = ("VELVET", "CANVAS", "STRING", "FUR")

_NAME = re.compile(r"[A-Za-z][A-Za-z0-9_]*")
_RGB = re.compile(r"(?:#|0[xX])([0-9A-Fa-f]{6})")
_CODE = re.compile(r"\d+")


def parse_rgb(token: str, line_no: int | None = None) -> int:
    match = _RGB.fullmatch(token)
    if not match:
        raise ColourError(line_no, "an RGB value written #RRGGBB or 0xRRGGBB", token)
    return int(match.group(1), 16)


def format_rgb(value: int) -> str:
    return f"#{value:06X}"


def _byte(token: str, tag: str, line_no: int | None) -> int:
    if not _CODE.fullmatch(token) or int(token) > 255:
        raise ColourError(line_no, f"a whole number from 0 to 255 after {tag}", token)
    return int(token)


@dataclass(frozen=True)
class Material:
    kind: str
    value: int | None = None
    alpha: int | None = None
    luminance: int | None = None
    fraction: float | None = None
    vfraction: float | None = None
    size: float | None = None
    minsize: float | None = None
    maxsize: float | None = None
    fabric: str | None = None

    def to_text(self) -> str:
        parts = ["MATERIAL", self.kind]
        if self.kind == "FABRIC":
            if self.fabric:
                parts.append(self.fabric)
            return " ".join(parts)
        if self.value is not None:
            parts += ["VALUE", format_rgb(self.value)]
        for tag, number in (("ALPHA", self.alpha), ("LUMINANCE", self.luminance)):
            if number is not None:
                parts += [tag, str(number)]
        for tag, decimal in (
            ("FRACTION", self.fraction),
            ("VFRACTION", self.vfraction),
            ("SIZE", self.size),
            ("MINSIZE", self.minsize),
            ("MAXSIZE", self.maxsize),
        ):
            if decimal is not None:
                parts += [tag, format_number(decimal)]
        return " ".join(parts)


def parse_material(words: list[str], line_no: int | None) -> Material:
    if not words or words[0].upper() not in MATERIALS:
        raise ColourError(line_no, "GLITTER, SPECKLE or FABRIC after MATERIAL", " ".join(words))
    kind = words[0].upper()
    if kind == "FABRIC":
        if len(words) > 2 or (len(words) == 2 and words[1].upper() not in FABRICS):
            raise ColourError(line_no, "VELVET, CANVAS, STRING or FUR after FABRIC", " ".join(words[1:]))
        return Material(kind=kind, fabric=words[1].upper() if len(words) == 2 else None)
    found: dict[str, object] = {}
    rest = words[1:]
    if len(rest) % 2:
        raise ColourError(line_no, f"tag and value pairs after {kind}", " ".join(rest))
    for tag, token in zip(rest[0::2], rest[1::2]):
        tag = tag.upper()
        if tag in found:
            raise ColourError(line_no, f"{tag} once in a {kind} material", tag)
        if tag == "VALUE":
            found["value"] = parse_rgb(token, line_no)
        elif tag in ("ALPHA", "LUMINANCE"):
            found[tag.lower()] = _byte(token, tag, line_no)
        elif tag in ("FRACTION", "VFRACTION", "SIZE", "MINSIZE", "MAXSIZE"):
            found[tag.lower()] = parse_number(token, line_no)
        else:
            raise ColourError(line_no, f"VALUE, ALPHA, LUMINANCE, FRACTION, VFRACTION, SIZE, MINSIZE or MAXSIZE in a {kind} material", tag)
    if "value" not in found or "fraction" not in found:
        raise ColourError(line_no, f"VALUE and FRACTION in a {kind} material", " ".join(words))
    if kind == "GLITTER" and "vfraction" not in found:
        raise ColourError(line_no, "VFRACTION in a GLITTER material", " ".join(words))
    if kind == "SPECKLE" and "vfraction" in found:
        raise ColourError(line_no, "no VFRACTION in a SPECKLE material", " ".join(words))
    has_size = "size" in found
    has_range = "minsize" in found and "maxsize" in found
    if has_size == has_range or (not has_range and ("minsize" in found or "maxsize" in found)):
        raise ColourError(line_no, f"either SIZE or MINSIZE and MAXSIZE in a {kind} material", " ".join(words))
    return Material(kind=kind, **found)


@dataclass(frozen=True)
class ColourDef(Record):
    name: str = ""
    code: int = 0
    value: int = 0
    edge: int = 0
    edge_is_rgb: bool = False
    alpha: int | None = None
    luminance: int | None = None
    finish: str | None = None
    material: Material | None = None

    line_type = 0

    def to_text(self) -> str:
        edge = format_rgb(self.edge) if self.edge_is_rgb else str(self.edge)
        parts = ["0", COLOUR, self.name, "CODE", str(self.code), "VALUE", format_rgb(self.value), "EDGE", edge]
        if self.alpha is not None:
            parts += ["ALPHA", str(self.alpha)]
        if self.luminance is not None:
            parts += ["LUMINANCE", str(self.luminance)]
        if self.finish:
            parts.append(self.finish)
        if self.material:
            parts.append(self.material.to_text())
        return " ".join(parts)

    @property
    def rgb(self) -> tuple[int, int, int]:
        return (self.value >> 16) & 0xFF, (self.value >> 8) & 0xFF, self.value & 0xFF

    @property
    def edge_code(self) -> int:
        if self.edge_is_rgb:
            return direct_code((self.edge >> 16) & 0xFF, (self.edge >> 8) & 0xFF, self.edge & 0xFF)
        return self.edge

    @property
    def transparent(self) -> bool:
        return self.alpha is not None and self.alpha < 255


def parse_colour_definition(rest: str, line_no: int | None = None, source: str | None = None) -> ColourDef:
    words = tokens(rest)
    if not words or not _NAME.fullmatch(words[0]):
        raise ColourError(line_no, "a colour name starting with a letter, then letters, digits or _", words[0] if words else "")
    name = words[0]
    found: dict[str, object] = {}
    index = 1
    while index < len(words):
        tag = words[index].upper()
        if tag == "MATERIAL":
            if "finish" in found:
                raise ColourError(line_no, "a finish word or MATERIAL, not both", words[index])
            found["material"] = parse_material(words[index + 1 :], line_no)
            break
        if tag in FINISHES:
            if "finish" in found:
                raise ColourError(line_no, "at most one finish word", words[index])
            found["finish"] = tag
            index += 1
            continue
        if tag not in ("CODE", "VALUE", "EDGE", "ALPHA", "LUMINANCE"):
            raise ColourError(line_no, "CODE, VALUE, EDGE, ALPHA, LUMINANCE, a finish word or MATERIAL", words[index])
        if index + 1 >= len(words):
            raise ColourError(line_no, f"a value after {tag}", "")
        if tag.lower() in found:
            raise ColourError(line_no, f"{tag} once", tag)
        token = words[index + 1]
        if tag == "CODE":
            if not _CODE.fullmatch(token):
                raise ColourError(line_no, "a whole number after CODE", token)
            found["code"] = int(token)
        elif tag == "VALUE":
            found["value"] = parse_rgb(token, line_no)
        elif tag == "EDGE":
            if _RGB.fullmatch(token):
                found["edge"], found["edge_is_rgb"] = parse_rgb(token, line_no), True
            elif _CODE.fullmatch(token):
                found["edge"] = int(token)
            else:
                raise ColourError(line_no, "a colour code or an RGB value after EDGE", token)
        else:
            found[tag.lower()] = _byte(token, tag, line_no)
        index += 2
    for required in ("code", "value", "edge"):
        if required not in found:
            raise ColourError(line_no, f"{required.upper()} in a !COLOUR line", rest)
    return ColourDef(name=name, line_no=line_no, source=source, **found)


@dataclass
class ColourTable:
    colours: dict[int, ColourDef] = field(default_factory=dict)
    issues: list[LDrawError] = field(default_factory=list)

    def __len__(self) -> int:
        return len(self.colours)

    def __contains__(self, code: int) -> bool:
        return code in self.colours

    def get(self, code: int) -> ColourDef | None:
        return self.colours.get(code)

    def define(self, colour: ColourDef) -> None:
        self.colours[colour.code] = colour

    def with_local(self, definitions: Iterable[ColourDef]) -> ColourTable:
        table = ColourTable(dict(self.colours), list(self.issues))
        for colour in definitions:
            table.define(colour)
        return table

    def palette(self) -> list[ColourDef]:
        return [c for code, c in self.colours.items() if code not in (MAIN_COLOUR, EDGE_COLOUR)]

    def rgb(self, code: int) -> tuple[int, int, int] | None:
        if is_direct(code):
            return direct_rgb(code)
        colour = self.colours.get(code)
        return colour.rgb if colour else None

    def edge_code(self, code: int) -> int:
        colour = self.colours.get(code)
        return colour.edge_code if colour else EDGE_COLOUR


def read_colour_table(source: str | bytes | Iterable[Record]) -> ColourTable:
    if isinstance(source, (str, bytes)):
        from .text import parse_text

        source = parse_text(source)
    table = ColourTable()
    for record in source:
        if isinstance(record, ColourDef):
            table.define(record)
        elif isinstance(getattr(record, "error", None), ColourError):
            table.issues.append(record.error)
    return table
