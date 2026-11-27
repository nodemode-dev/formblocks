from __future__ import annotations

from pathlib import Path

from app.ldraw import BfcState, EdgeLine, OptionalLine, Quad, SubfileRef, Triangle

from .colours import EdgeTable
from .errors import MeshError
from .piece import Piece, PieceBuilder
from .shared import Shared, Stamp, primitives, stamp_of
from .sources import Sources, part_file
from .transforms import Placement

CW = "CW"


class Walk:
    def __init__(self, sources: Sources, edges: EdgeTable, part: str) -> None:
        self.sources = sources
        self.edges = edges
        self.part = part
        self.warnings: list[str] = []
        self.files_read = 0
        self._pieces: dict[Path, Piece] = {}
        self._visiting: set[Path] = set()
        self._found: dict[str, Path | None] = {}
        self._stamps: dict[Path, frozenset[Stamp]] = {}

    def _find(self, reference: str) -> Path | None:
        if reference in self._found:
            return self._found[reference]
        path = self._found[reference] = self.sources.find(reference)
        return path

    def flatten(self) -> Piece:
        reference = part_file(self.part)
        path = self.sources.find(reference)
        if path is None:
            raise MeshError(self.part, "not found", missing=reference)
        return self._piece(path, (reference,))

    @property
    def stamps(self) -> frozenset[Stamp]:
        return frozenset().union(*self._stamps.values())

    def _shareable(self, path: Path) -> bool:
        folder = self.sources.check.primitives
        return folder is not None and path.is_relative_to(folder)

    def _piece(self, path: Path, chain: tuple[str, ...]) -> Piece:
        known = self._pieces.get(path)
        if known is not None:
            return known
        if path in self._visiting:
            raise MeshError(self.part, f"{chain[-1]} refers back to itself through " + " > ".join(chain))
        shareable = self._shareable(path)
        held = primitives.get(self.sources.quality.value, path) if shareable else None
        if held is not None:
            self.warnings.extend(held.warnings)
            piece, stamps = held.piece, held.stamps
        else:
            mark = len(self.warnings)
            self._visiting.add(path)
            try:
                piece, stamps = self._build(path, chain)
            finally:
                self._visiting.discard(path)
            if shareable:
                primitives.put(self.sources.quality.value, path, Shared(piece, tuple(self.warnings[mark:]), stamps))
        self._pieces[path] = piece
        self._stamps[path] = stamps
        return piece

    def _build(self, path: Path, chain: tuple[str, ...]) -> tuple[Piece, frozenset[Stamp]]:
        own = stamp_of(path)
        try:
            records = self.sources.read(path)
        except OSError as error:
            raise MeshError(self.part, f"{chain[-1]} could not be read ({error.strerror or error})") from error
        self.files_read += 1
        stamps: set[Stamp] = {own} if own is not None else set()
        state = BfcState()
        builder = PieceBuilder()
        for record in records:
            inverted = state.feed(record)
            if isinstance(record, Triangle):
                builder.triangle(record.points, record.colour, state.winding == CW, state.culling)
            elif isinstance(record, Quad):
                builder.quad(record.points, record.colour, state.winding == CW, state.culling)
            elif isinstance(record, EdgeLine):
                builder.edge(record.points, record.colour)
            elif isinstance(record, OptionalLine):
                builder.optional(record.points, record.colour)
            elif isinstance(record, SubfileRef):
                stamps |= self._place(builder, record, inverted, state.culling, chain)
        return builder.build(), frozenset(stamps)

    def _place(self, builder: PieceBuilder, record: SubfileRef, inverted: bool, culled: bool, chain: tuple[str, ...]) -> frozenset[Stamp]:
        placement = Placement.of(record.position, record.matrix)
        if placement.singular:
            self.warnings.append(f"{chain[-1]} line {record.line_no}: {record.name} has a singular matrix and was left out")
            return frozenset()
        path = self._find(record.name)
        if path is None:
            raise MeshError(self.part, "not found", missing=record.name, chain=chain)
        child = self._piece(path, (*chain, record.name))
        builder.add(child.placed(placement, record.colour, placement.mirrors != inverted, culled, self.edges))
        return self._stamps[path]
