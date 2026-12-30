"""The environments a model can stand in: photographed light all round it, 1,024 by 512 pixels in Radiance files, all CC0."""

from __future__ import annotations

import functools
import json
from pathlib import Path

FOLDER = Path(__file__).resolve().parent.parent / "data" / "environments"
KINDS = {"studio": "studio", "nature": "nature", "sunrise-sunset": "sunset", "night": "night", "indoor": "indoor", "urban": "city"}


@functools.cache
def listed() -> tuple[dict, ...]:
    pack = json.loads((FOLDER / "pack.json").read_text(encoding="utf-8"))
    out = []
    for item in pack["items"]:
        by = [t[3:] for t in item["tags"] if t.startswith("by:")]
        out.append({"id": item["id"], "name": item["name"].replace(" (Pure Sky)", ""), "kind": KINDS.get(item["category"], "nature"), "by": ", ".join(by), "source": item["source_page"]})
    order = list(dict.fromkeys(KINDS.values()))
    return tuple(sorted(out, key=lambda e: (order.index(e["kind"]), e["name"])))


def names() -> tuple[str, ...]:
    return tuple(e["id"] for e in listed())


def file_of(identity: str, picture: bool = False) -> Path | None:
    if identity not in names():
        return None
    return FOLDER / (identity + (".jpg" if picture else "_1k.hdr"))
