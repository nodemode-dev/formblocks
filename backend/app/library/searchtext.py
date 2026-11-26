from __future__ import annotations

import re

_SIZE = re.compile(r"(\d)\s*(?:x|by|×)\s*(?=\d)")
_TOKEN = re.compile(r"[a-z0-9]+(?:[./][a-z0-9]+)*")


def collapse(text: str) -> str:
    return " ".join(text.split())


def normalise(text: str) -> str:
    lowered = text.lower().replace("_", " ")
    return collapse(_SIZE.sub(r"\1 x ", lowered))


def tokens(text: str) -> list[str]:
    return _TOKEN.findall(normalise(text))


def word_matches(query_word: str, word: str) -> bool:
    if len(query_word) == 1 or any(char.isdigit() for char in query_word):
        return word == query_word
    return word.startswith(query_word)


def all_words_in(query_words: list[str], words: list[str] | set[str]) -> bool:
    return all(any(word_matches(query, word) for word in words) for query in query_words)
