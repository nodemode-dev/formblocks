from __future__ import annotations

from dataclasses import dataclass, field

from .colours import MAIN_COLOUR
from .errors import LDrawError
from .formblocks import ProjectState
from .header import model_header, write_header
from .lines import Record, SubfileRef
from .mpd import DataBlock, MpdDocument, MpdFile, join_mpd, normalise_name, reachable_names, same_name, split_mpd
from .steps import ModelBlock, Step, read_block, write_block
from .text import UTF8, decode_bytes, parse_text, write_bytes

DEFAULT_NAME = "main.ldr"


@dataclass
class Submodel:
    name: str | None
    block: ModelBlock
    trailer: list[Record] = field(default_factory=list)


@dataclass
class ModelFile:
    parts: list[Submodel | DataBlock] = field(default_factory=list)
    preamble: list[Record] = field(default_factory=list)
    issues: list[LDrawError] = field(default_factory=list)
    encoding: str = UTF8
    had_bom: bool = False
    was_mpd: bool = False

    @property
    def submodels(self) -> list[Submodel]:
        return [p for p in self.parts if isinstance(p, Submodel)]

    @property
    def data(self) -> list[DataBlock]:
        return [p for p in self.parts if isinstance(p, DataBlock)]

    @property
    def main(self) -> Submodel | None:
        submodels = self.submodels
        return submodels[0] if submodels else None

    @property
    def state(self) -> ProjectState:
        main = self.main
        return main.block.state if main else ProjectState(version=None)

    def find(self, name: str) -> Submodel | DataBlock | None:
        for part in self.parts:
            if part.name is not None and same_name(part.name, name):
                return part
        return None

    def reachable(self) -> set[str]:
        main = self.main
        if main is None:
            return set()
        uses = {
            normalise_name(s.name): [r.name for _, _, r in s.block.placements()]
            for s in self.submodels
            if s.name is not None
        }
        return reachable_names(main.name or "", uses)

    def unreferenced(self) -> list[Submodel]:
        reached = self.reachable()
        return [s for s in self.submodels[1:] if s.name is None or normalise_name(s.name) not in reached]


def read_model_file(source: str | bytes) -> ModelFile:
    if isinstance(source, bytes):
        decoded = decode_bytes(source)
        text, encoding, had_bom = decoded.text, decoded.encoding, decoded.had_bom
    else:
        text, encoding, had_bom = source, UTF8, source.startswith("﻿")
    document = split_mpd(parse_text(text))
    model = ModelFile(
        preamble=document.preamble,
        issues=list(document.issues),
        encoding=encoding,
        had_bom=had_bom,
        was_mpd=document.is_mpd,
    )
    for block in document.blocks:
        if isinstance(block, MpdFile):
            model.parts.append(Submodel(block.name, read_block(block.lines), list(block.trailer)))
        else:
            model.parts.append(block)
    return model


UNTITLED = "Untitled"


def new_model_file(name: str = "untitled.ldr", title: str = UNTITLED, author: str = "", username: str | None = None) -> ModelFile:
    header = write_header(model_header(title, name, author, username))
    block = ModelBlock(header=header, state=ProjectState(), steps=[Step()])
    return ModelFile(parts=[Submodel(name, block)])


def part_model_file(part_name: str, description: str = "", colour: int = MAIN_COLOUR, author: str = "") -> ModelFile:
    base = part_name.replace("\\", "/").rsplit("/", 1)[-1].rsplit(".", 1)[0] or UNTITLED
    model = new_model_file(f"{base}.ldr", description.strip() or base, author)
    model.main.block.steps[0].lines.append(SubfileRef(colour=colour, name=part_name))
    return model


def _name_of(submodel: Submodel) -> str:
    return submodel.name or submodel.block.read_header().name or DEFAULT_NAME


def model_records(model: ModelFile, project: bool = False, as_mpd: bool | None = None) -> list[Record]:
    if as_mpd is None:
        as_mpd = project or len(model.parts) != 1 or model.was_mpd
    document = MpdDocument(is_mpd=as_mpd)
    main = model.main
    for part in model.parts:
        if isinstance(part, Submodel):
            name = _name_of(part) if as_mpd else part.name
            title = (name or DEFAULT_NAME).rsplit(".", 1)[0]
            lines = write_block(part.block, project=project, main=part is main, title=title)
            document.blocks.append(MpdFile(name, lines, list(part.trailer)))
        else:
            document.blocks.append(part)
    return join_mpd(document, as_mpd)


def write_model_file(model: ModelFile, project: bool = False, as_mpd: bool | None = None) -> bytes:
    return write_bytes(model_records(model, project=project, as_mpd=as_mpd))
