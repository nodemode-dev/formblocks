from __future__ import annotations

from collections.abc import Collection
from dataclasses import dataclass

from .categories import natural_key
from .index import KIND_MOVED, PartEntry, PartIndex
from .names import part_number
from .searchtext import collapse, tokens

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

    def as_line(self) -> str:
        shown = self.target if self.target is not None else self.entry
        description = collapse(shown.description)
        if shown is not self.entry:
            description = f"{description} (moved to {shown.number})"
        return f"{self.entry.number}\t{description}\t{shown.category}"


def _number_query(text: str) -> str:
    stripped = text.strip()
    if not stripped or any(char.isspace() for char in stripped):
        return ""
    return part_number(stripped)


def _ranked(index: PartIndex, number: str, words: list[str], wanted_category: str) -> dict[str, int]:
    ranks: dict[str, int] = {}
    if not number and not words:
        if wanted_category:
            for entry in index.listed():
                ranks[entry.number] = RANK_DESCRIPTION
        return ranks
    found = index.word_index
    if words:
        for candidate in found.everything.all_of(words):
            ranks[candidate] = RANK_OTHER
        for candidate in found.description.all_of(words):
            ranks[candidate] = RANK_DESCRIPTION
    if number:
        for candidate in found.numbers_starting(number):
            ranks[candidate] = RANK_NUMBER_PREFIX
        if index.get(number) is not None:
            ranks[number] = RANK_NUMBER
    return ranks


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
    order = list(dict.fromkeys(part_number(item) for item in within)) if within is not None else []
    inside = set(order) if within is not None else None
    browsing = inside is not None and not number and not words
    hidden = {part_number(item) for item in exclude} if exclude else set()
    ranks = {name: RANK_DESCRIPTION for name in order} if browsing else _ranked(index, number, words, wanted_category)
    hits: list[Hit] = []
    for found_number, rank in ranks.items():
        entry = index.get(found_number)
        if entry is None:
            continue
        if inside is not None and entry.number not in inside:
            continue
        if entry.number in hidden:
            continue
        if wanted_category and entry.category.lower() != wanted_category:
            continue
        if entry.printed and not include_printed and rank != RANK_NUMBER and not browsing:
            continue
        target = index.follow(entry.number) if entry.kind == KIND_MOVED else None
        hits.append(Hit(entry, rank, target))
    if number or words:
        hits.sort(key=lambda hit: (hit.rank, len(collapse(hit.entry.description)), natural_key(hit.entry.number)))
    elif not browsing:
        hits.sort(key=lambda hit: (natural_key(hit.entry.description), natural_key(hit.entry.number)))
    return hits if limit is None else hits[: max(0, limit)]
