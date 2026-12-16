from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path

HEADER_BYTES = 64 * 1024
_UPDATE = re.compile(r"^\d{4}-\d{2}$")


@dataclass(slots=True)
class Header:
    description: str = ""
    name: str = ""
    author: str = ""
    org_type: str = ""
    qualifiers: list[str] = field(default_factory=list)
    update: str = ""
    licence: str = ""
    category: str = ""
    keywords: list[str] = field(default_factory=list)
    first_reference: str = ""


def decode(data: bytes) -> str:
    if data.startswith(b"\xef\xbb\xbf"):
        data = data[3:]
    return data.decode("utf-8", errors="replace")


def _after(line: str, tag: str) -> str:
    return line[len(tag):].strip()


def _read_org(header: Header, text: str) -> None:
    words = text.split()
    if not words:
        return
    header.org_type = words[0]
    rest = words[1:]
    for index, word in enumerate(rest):
        upper = word.upper()
        if upper == "UPDATE" and index + 1 < len(rest):
            header.update = rest[index + 1]
            return
        if upper == "ORIGINAL":
            header.update = "ORIGINAL"
            return
        header.qualifiers.append(word)


def _reference_of(line: str) -> str:
    parts = line.split(None, 14)
    return parts[14].strip() if len(parts) == 15 else ""


def _block_line(body: str) -> bool:
    words = body.split(None, 1)
    return (len(words) == 2 and words[0] == "FILE") or body == "NOFILE"


def parse_header(text: str) -> Header:
    header = Header()
    text = text.removeprefix("﻿")
    seen_title = False
    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            continue
        kind = line.split(None, 1)[0]
        if kind != "0":
            if kind == "1":
                header.first_reference = _reference_of(line)
            if kind in {"1", "2", "3", "4", "5"}:
                break
            continue
        body = line[1:].strip()
        if not seen_title and _block_line(body):
            continue
        if not seen_title:
            seen_title = True
            header.description = body
            continue
        if body.startswith("Name:"):
            header.name = _after(body, "Name:")
        elif body.startswith("Author:"):
            header.author = _after(body, "Author:")
        elif body.startswith("!LDRAW_ORG"):
            _read_org(header, _after(body, "!LDRAW_ORG"))
        elif body.startswith("!LICENSE"):
            header.licence = _after(body, "!LICENSE")
        elif body.startswith("!CATEGORY") and not header.category:
            header.category = " ".join(_after(body, "!CATEGORY").split())
        elif body.startswith("!KEYWORDS"):
            for word in _after(body, "!KEYWORDS").split(","):
                word = " ".join(word.split())
                if word:
                    header.keywords.append(word)
    return header


def read_header(path: Path) -> Header:
    with open(path, "rb") as handle:
        data = handle.read(HEADER_BYTES)
    return parse_header(decode(data))


def release_of(header: Header) -> str:
    return header.update if _UPDATE.match(header.update) else ""
