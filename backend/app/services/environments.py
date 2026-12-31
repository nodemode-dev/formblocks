"""The environments a model can stand in: photographed light all round it, 8,192 by 4,096 pixels, all CC0. Each is a WebP
picture of all that a screen can show and a small second one that says how much brighter its lamps and its sun are."""

from __future__ import annotations

import functools
import json
from pathlib import Path

FOLDER = Path(__file__).resolve().parent.parent / "data" / "environments"
KINDS = {"studio": "studio", "nature": "nature", "sunrise-sunset": "sunset", "night": "night", "indoor": "indoor", "urban": "city"}

FILES = {"picture": ".jpg", "sky": ".webp", "gain": ".gain.webp"}


@functools.cache
def listed() -> tuple[dict, ...]:
    pack = json.loads((FOLDER / "pack.json").read_text(encoding="utf-8"))
    out = []
    for item in pack["items"]:
        by = [t[3:] for t in item["tags"] if t.startswith("by:")]
        out.append({"id": item["id"], "name": item["name"].replace(" (Pure Sky)", ""), "kind": KINDS.get(item["category"], "nature"), "by": ", ".join(by), "source": item["source_page"], "level": item["level"]})
    order = list(dict.fromkeys(KINDS.values()))
    return tuple(sorted(out, key=lambda e: (order.index(e["kind"]), e["name"])))


def names() -> tuple[str, ...]:
    return tuple(e["id"] for e in listed())


def file_of(identity: str, what: str) -> Path | None:
    """The small `picture`, the large `sky`, or its `gain`: how many times brighter each place is than the sky shows, in 16ths of a doubling."""
    if identity not in names() or what not in FILES:
        return None
    return FOLDER / (identity + FILES[what])
