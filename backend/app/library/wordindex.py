from __future__ import annotations

from bisect import bisect_left
from collections.abc import Iterable
from typing import TYPE_CHECKING

from .searchtext import match_rule

if TYPE_CHECKING:
    from .index import PartEntry


class WordMap:
    def __init__(self) -> None:
        self._map: dict[str, set[str]] = {}
        self._sorted: list[str] = []

    def add(self, word: str, number: str) -> None:
        self._map.setdefault(word, set()).add(number)

    def seal(self) -> None:
        self._sorted = sorted(self._map)

    def starting(self, prefix: str) -> Iterable[str]:
        start = bisect_left(self._sorted, prefix)
        for word in self._sorted[start:]:
            if not word.startswith(prefix):
                break
            yield word

    def numbers(self, query_word: str) -> set[str]:
        exact, prefix = match_rule(query_word)
        found = set(self._map.get(exact, ()))
        if prefix:
            for word in self.starting(prefix):
                found |= self._map[word]
        return found

    def all_of(self, query_words: list[str]) -> set[str]:
        result: set[str] | None = None
        for word in sorted(query_words, key=len, reverse=True):
            numbers = self.numbers(word)
            result = numbers if result is None else result & numbers
            if not result:
                return set()
        return result or set()


class WordIndex:
    def __init__(self, entries: Iterable[PartEntry]) -> None:
        self.description = WordMap()
        self.everything = WordMap()
        numbers: list[str] = []
        for entry in entries:
            if not entry.listed:
                continue
            number = entry.number
            numbers.append(number)
            for word in entry.words:
                self.description.add(word, number)
                self.everything.add(word, number)
            for word in entry.extra_words:
                self.everything.add(word, number)
            self.everything.add(number, number)
        self.description.seal()
        self.everything.seal()
        self.numbers = sorted(numbers)

    def numbers_starting(self, prefix: str) -> list[str]:
        start = bisect_left(self.numbers, prefix)
        found = []
        for number in self.numbers[start:]:
            if not number.startswith(prefix):
                break
            found.append(number)
        return found
