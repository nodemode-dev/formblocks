from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path

from .headers import Header

DATA_FILE = Path(__file__).with_name("categories.json")
SPECIAL_PREFIXES = ("~|", "~", "=", "|", "_")
_NATURAL = re.compile(r"(\d+)")


@lru_cache(maxsize=1)
def approved() -> dict[str, object]:
    with open(DATA_FILE, encoding="utf-8") as handle:
        return json.load(handle)


def approved_names() -> list[str]:
    return list(approved()["approved"])


def strip_prefix(description: str) -> str:
    for prefix in SPECIAL_PREFIXES:
        if description.startswith(prefix):
            return description[len(prefix):].lstrip()
    return description


def category_of(header: Header) -> str:
    if header.category:
        return header.category
    words = strip_prefix(header.description).split()
    return words[0] if words else ""


def natural_key(text: str) -> list[object]:
    collapsed = " ".join(text.lower().split())
    return [int(piece) if piece.isdigit() else piece for piece in _NATURAL.split(collapsed)]
