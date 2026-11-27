from __future__ import annotations

import threading
from pathlib import Path

import numpy as np

from app.ldraw import EDGE_COLOUR, MAIN_COLOUR, ColourTable, direct_code, read_colour_table

FALLBACK_EDGE = direct_code(0x33, 0x33, 0x33)


class EdgeTable:
    def __init__(self, table: ColourTable | None = None) -> None:
        self.table = table
        self._edges: dict[int, int] = {MAIN_COLOUR: EDGE_COLOUR, EDGE_COLOUR: EDGE_COLOUR}

    def edge(self, code: int) -> int:
        known = self._edges.get(code)
        if known is not None:
            return known
        found = self.table.get(code) if self.table is not None else None
        edge = found.edge_code if found is not None else FALLBACK_EDGE
        self._edges[code] = edge
        return edge

    def recolour(self, codes: np.ndarray, current: int) -> np.ndarray:
        if current == MAIN_COLOUR or codes.size == 0:
            return codes
        out = codes.copy()
        out[codes == MAIN_COLOUR] = current
        out[codes == EDGE_COLOUR] = self.edge(current)
        return out


_loaded: dict[str, tuple[tuple[int, int], EdgeTable]] = {}
_lock = threading.Lock()


def edge_table(config: Path | None) -> EdgeTable:
    if config is None:
        return EdgeTable()
    try:
        info = config.stat()
    except OSError:
        return EdgeTable()
    stamp = (info.st_size, info.st_mtime_ns)
    key = str(config)
    with _lock:
        held = _loaded.get(key)
        if held is not None and held[0] == stamp:
            return held[1]
    table = EdgeTable(read_colour_table(config.read_bytes()))
    with _lock:
        _loaded[key] = (stamp, table)
    return table
