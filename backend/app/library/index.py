from __future__ import annotations

import os
import threading
from collections.abc import Callable, Collection, Sequence
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path

from app.flex.store import Store

from .categories import approved_names, category_of, natural_key
from .headers import Header, read_header, release_of
from .locate import LibraryCheck
from .names import normalise_reference, part_number
from .release import library_files, newest, release_of_file
from .searchtext import tokens
from .wordindex import WordIndex

Progress = Callable[[int, int], None]

KIND_PART = "part"
KIND_MOVED = "moved"
KIND_ALIAS = "alias"
KIND_OBSOLETE = "obsolete"
KIND_THIRD_PARTY = "third_party"
KIND_PHYSICAL_COLOUR = "physical_colour"
KIND_SUBPART = "subpart"
KIND_PRIMITIVE = "primitive"
LISTED_KINDS = frozenset({KIND_PART})
PRINTED_WORDS = frozenset({"pattern", "patterned", "print", "printed", "sticker", "stickers", "decorated"})
SAMPLE_SIZES = {"2 x 4": 0, "2 x 2": 1}


@dataclass(slots=True)
class PartEntry:
    number: str
    file: str
    description: str
    category: str
    keywords: list[str] = field(default_factory=list)
    org_type: str = ""
    qualifiers: list[str] = field(default_factory=list)
    update: str = ""
    author: str = ""
    licence: str = ""
    kind: str = KIND_PART
    moved_to: str = ""
    target: str = ""
    printed: bool = False
    words: frozenset[str] = frozenset()
    extra_words: frozenset[str] = frozenset()

    @property
    def listed(self) -> bool:
        return self.kind in LISTED_KINDS

    def as_dict(self) -> dict[str, object]:
        return {
            "number": self.number,
            "file": self.file,
            "description": self.description,
            "category": self.category,
            "keywords": list(self.keywords),
            "org_type": self.org_type,
            "qualifiers": list(self.qualifiers),
            "update": self.update,
            "author": self.author,
            "licence": self.licence,
            "kind": self.kind,
            "listed": self.listed,
            "moved_to": self.moved_to,
            "target": self.target,
            "printed": self.printed,
        }

    def finish(self) -> None:
        self.words = frozenset(tokens(self.description))
        extra = set(tokens(self.category))
        for keyword in self.keywords:
            extra.update(tokens(keyword))
        self.extra_words = frozenset(extra)
        self.printed = bool(self.words & PRINTED_WORDS) or self.category.lower().startswith("sticker")


def kind_of(header: Header) -> str:
    description = header.description
    org = header.org_type.lower().removeprefix("unofficial_")
    qualifiers = {word.lower() for word in header.qualifiers}
    if description.lower().startswith("~moved to"):
        return KIND_MOVED
    if org == "subpart":
        return KIND_SUBPART
    if org.endswith("primitive"):
        return KIND_PRIMITIVE
    if description.startswith("=") or "alias" in qualifiers:
        return KIND_ALIAS
    if description.startswith("_") or "physical_colour" in qualifiers:
        return KIND_PHYSICAL_COLOUR
    if description.startswith(("|", "~|")):
        return KIND_THIRD_PARTY
    if description.startswith("~"):
        return KIND_OBSOLETE
    return KIND_PART


def moved_target(header: Header) -> str:
    words = header.description.split()
    named = header.first_reference or (words[-1] if len(words) >= 3 else "")
    target = normalise_reference(named)
    return target[:-4] if target.endswith(".dat") else target


def entry_from(path: Path, header: Header) -> PartEntry:
    entry = PartEntry(
        number=part_number(path.name),
        file=path.name,
        description=header.description,
        category=category_of(header),
        keywords=list(header.keywords),
        org_type=header.org_type,
        qualifiers=list(header.qualifiers),
        update=release_of(header),
        author=header.author,
        licence=header.licence,
        kind=kind_of(header),
    )
    if entry.kind == KIND_MOVED:
        entry.moved_to = moved_target(header)
    entry.finish()
    return entry


class PartIndex:
    def __init__(self, entries: list[PartEntry], release: str = "", fingerprint: str = "", root: str = "") -> None:
        self.release = release
        self.fingerprint = fingerprint
        self.root = root
        self.approved = approved_names()
        self._entries = {entry.number: entry for entry in entries}
        self.made: Store | None = None
        self._shown: dict[str, PartEntry] = {}
        self._link_moves()
        self._words: WordIndex | None = None
        self._words_lock = threading.Lock()

    @property
    def word_index(self) -> WordIndex:
        with self._words_lock:
            if self._words is None:
                self._words = WordIndex(self._entries.values())
            return self._words

    def __len__(self) -> int:
        return len(self._entries)

    def __contains__(self, number: str) -> bool:
        return part_number(number) in self._entries

    def entries(self) -> list[PartEntry]:
        return list(self._entries.values())

    def get(self, number: str) -> PartEntry | None:
        key = part_number(number)
        return self._entries.get(key) or self._made(key)

    def _made(self, key: str) -> PartEntry | None:
        """A part FormBlocks made itself, which no list or search shows."""
        path = self.made.path(key + ".dat") if self.made is not None else None
        if path is None:
            return None
        if key not in self._shown:
            self._shown[key] = entry_from(path, read_header(path))
        return self._shown[key]

    def follow(self, number: str) -> PartEntry | None:
        entry = self.get(number)
        if entry is None or entry.kind != KIND_MOVED:
            return entry
        return self._entries.get(entry.target, entry)

    def _link_moves(self) -> None:
        for entry in self._entries.values():
            if entry.kind != KIND_MOVED:
                continue
            seen = {entry.number}
            current = entry.moved_to
            while True:
                nxt = self._entries.get(current)
                if nxt is None or nxt.kind != KIND_MOVED or nxt.moved_to in seen or not nxt.moved_to:
                    break
                seen.add(current)
                current = nxt.moved_to
            entry.target = current

    def listed(self) -> list[PartEntry]:
        return [entry for entry in self._entries.values() if entry.listed]

    def lookup(self, numbers: Sequence[str]) -> list[dict[str, object]]:
        shown: list[dict[str, object]] = []
        for number in numbers:
            entry = self.get(number)
            if entry is None:
                shown.append({"number": part_number(number), "in_library": False})
                continue
            row = entry.as_dict()
            row["in_library"] = True
            target = self.follow(number)
            if target is not None and target is not entry:
                row["target_description"] = target.description
            shown.append(row)
        return shown

    def categories(
        self,
        include_printed: bool = False,
        order: Sequence[str] = (),
        starred: Collection[str] = (),
    ) -> list[dict[str, object]]:
        counts: dict[str, int] = {}
        samples: dict[str, tuple[int, int, str, str]] = {}
        for entry in self.listed():
            if entry.printed and not include_printed:
                continue
            name = entry.category
            counts[name] = counts.get(name, 0) + 1
            text = " ".join(entry.description.lower().split())
            rank = (SAMPLE_SIZES.get(text.removeprefix(name.lower()).strip(), len(SAMPLE_SIZES)), len(text), text, entry.number)
            if name not in samples or rank < samples[name]:
                samples[name] = rank
        approved = {name.lower() for name in self.approved}
        place = {name.lower(): position for position, name in enumerate(order)}
        stars = {name.lower() for name in starred}

        def key(name: str) -> tuple[bool, int, str]:
            lowered = name.lower()
            return (lowered not in stars, place.get(lowered, len(place)), lowered)

        return [
            {"name": name, "count": counts[name], "sample": samples[name][3], "approved": name.lower() in approved, "starred": name.lower() in stars}
            for name in sorted(counts, key=key)
        ]

    def in_category(self, category: str, include_printed: bool = False) -> list[PartEntry]:
        wanted = category.lower()
        chosen = [
            entry
            for entry in self.listed()
            if entry.category.lower() == wanted and (include_printed or not entry.printed)
        ]
        return sorted(chosen, key=lambda entry: (natural_key(entry.description), natural_key(entry.number)))


def _dat_files(folder: Path | None) -> list[Path]:
    if folder is None:
        return []
    try:
        with os.scandir(folder) as entries:
            return [Path(entry.path) for entry in entries if entry.is_file() and entry.name.lower().endswith(".dat")]
    except OSError:
        return []


def _top_level_parts(check: LibraryCheck) -> list[Path]:
    official = _dat_files(check.parts)
    taken = {path.name.lower() for path in official}
    own = [path for path in _dat_files(check.own_parts) if path.name.lower() not in taken]
    return sorted([*official, *own], key=lambda path: path.name.lower())


def build_index(check: LibraryCheck, progress: Progress | None = None, workers: int = 8, fingerprint: str = "") -> PartIndex:
    paths = _top_level_parts(check)
    total = len(paths)
    entries: list[PartEntry] = []

    def one(path: Path) -> PartEntry | None:
        try:
            return entry_from(path, read_header(path))
        except OSError:
            return None

    with ThreadPoolExecutor(max_workers=max(1, workers)) as pool:
        for done, entry in enumerate(pool.map(one, paths), start=1):
            if entry is not None:
                entries.append(entry)
            if progress is not None and (done % 500 == 0 or done == total):
                progress(done, total)
    others = [path for path in library_files(check) if path.parent != check.parts]
    with ThreadPoolExecutor(max_workers=max(1, workers)) as pool:
        other_release = newest(pool.map(release_of_file, others))
    release = newest([other_release, *(entry.update for entry in entries)])
    return PartIndex(entries, release=release, fingerprint=fingerprint, root=str(check.root))
