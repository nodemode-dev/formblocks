from __future__ import annotations

from collections.abc import Collection
from dataclasses import dataclass

from .categories import natural_key
from .index import KIND_MOVED, PartEntry, PartIndex
from .names import part_number
from .searchtext import all_words_in, collapse, tokens

RANK_NUMBER = 0
RANK_NUMBER_PREFIX = 1
RANK_DESCRIPTION = 2
RANK_OTHER = 3
RANK_NAMES = ("number", "number prefix", "description", "keywords or category")


@dataclass(slots=True)
class Hit:
    entry: PartEntry
    rank: int
    target: PartEntry | None = None

    def as_dict(self) -> dict[str, object]:
        shown = self.entry.as_dict()
        shown["rank"] = RANK_NAMES[self.rank]
        if self.target is not None and self.target is not self.entry:
            shown["target_description"] = self.target.description
            shown["target_category"] = self.target.category
        return shown


def _number_query(text: str) -> str:
    stripped = text.strip()
    if not stripped or any(char.isspace() for char in stripped):
        return ""
    return part_number(stripped)


def _rank(entry: PartEntry, number: str, words: list[str]) -> int | None:
    if number and entry.number == number:
        return RANK_NUMBER
    if not entry.listed:
        return None
    if number and entry.number.startswith(number):
        return RANK_NUMBER_PREFIX
    if not words:
        return None
    if all_words_in(words, entry.words):
        return RANK_DESCRIPTION
    if all_words_in(words, entry.words | entry.extra_words | {entry.number}):
        return RANK_OTHER
    return None


def search(
    index: PartIndex,
    text: str,
    *,
    category: str = "",
    within: Collection[str] | None = None,
    exclude: Collection[str] | None = None,
    include_printed: bool = False,
    limit: int | None = 200,
) -> list[Hit]:
    number = _number_query(text)
    words = tokens(text)
    wanted_category = category.strip().lower()
    inside = {part_number(item) for item in within} if within is not None else None
    hidden = {part_number(item) for item in exclude} if exclude else set()
    hits: list[Hit] = []
    for entry in index.entries():
        if inside is not None and entry.number not in inside:
            continue
        if entry.number in hidden:
            continue
        if not number and not words:
            if not wanted_category or not entry.listed:
                continue
            rank = RANK_DESCRIPTION
        else:
            rank = _rank(entry, number, words)
            if rank is None:
                continue
        if wanted_category and entry.category.lower() != wanted_category:
            continue
        if entry.printed and not include_printed and rank != RANK_NUMBER:
            continue
        target = index.follow(entry.number) if entry.kind == KIND_MOVED else None
        hits.append(Hit(entry, rank, target))
    if number or words:
        hits.sort(key=lambda hit: (hit.rank, len(collapse(hit.entry.description)), natural_key(hit.entry.number)))
    else:
        hits.sort(key=lambda hit: (natural_key(hit.entry.description), natural_key(hit.entry.number)))
    return hits if limit is None else hits[: max(0, limit)]
