from __future__ import annotations

import re

_SIZE = re.compile(r"(\d)\s*(?:x|by|×)\s*(?=\d)")
_TOKEN = re.compile(r"[a-z0-9]+(?:[./][a-z0-9]+)*")
_JOIN = re.compile(r"(?<=\d) x (?=\d)")
_TRAILING_X = re.compile(r"(\d) x$")
_SIZE_WORD = re.compile(r"[\d.]+(?:x[\d.]+)*x?")
_NUMBER = re.compile(r"[\d.]+")


def collapse(text: str) -> str:
    return " ".join(text.split())


def normalise(text: str) -> str:
    lowered = text.lower().replace("_", " ")
    return collapse(_SIZE.sub(r"\1 x ", lowered))


def tokens(text: str) -> list[str]:
    joined = _TRAILING_X.sub(r"\1x", _JOIN.sub("x", normalise(text)))
    return [word for word in _TOKEN.findall(joined) if word != "x"]


def is_size(word: str) -> bool:
    return "x" in word and bool(_SIZE_WORD.fullmatch(word))


def match_rule(query_word: str) -> tuple[str, str]:
    if is_size(query_word):
        return query_word, query_word if query_word.endswith("x") else query_word + "x"
    if any(char.isdigit() for char in query_word):
        return query_word, query_word + "x" if _NUMBER.fullmatch(query_word) else ""
    if len(query_word) == 1:
        return query_word, ""
    return query_word, query_word


def word_matches(query_word: str, word: str) -> bool:
    exact, prefix = match_rule(query_word)
    return word == exact or bool(prefix and word.startswith(prefix))


def all_words_in(query_words: list[str], words: list[str] | set[str]) -> bool:
    return all(any(word_matches(query, word) for word in words) for query in query_words)
