from __future__ import annotations

import hashlib
import json
import os
import re
import threading
import time
from pathlib import Path

from .recipe import KINDS, FlexProblem, clean, is_links
from .shape import drawn

FOLDER = "flex"
SHAPE = 1
NAME = re.compile(r"^fbflex-[0-9a-f]{16}\.dat$")
KEEP_BYTES = 96 * 1024 * 1024
KEEP_DAYS = 7
_LOCK = threading.Lock()
_TIDIED: list[int] = []


def is_name(part: str) -> bool:
    return bool(NAME.match(part.strip().lower()))


def text_of(recipe: dict) -> str:
    return json.dumps(recipe, separators=(",", ":"), sort_keys=True)


def name_of(recipe: dict) -> str:
    return "fbflex-%s.dat" % hashlib.sha256(("%d " % SHAPE + text_of(recipe)).encode()).hexdigest()[:16]


def block(recipe: dict) -> str:
    """The whole part file: a header, the recipe it was made from, and its shape."""
    shape, length = drawn(recipe)
    name = name_of(recipe)
    title = "%s, %s studs %s" % (KINDS[recipe["kind"]]["title"], ("%.1f" % (length / 20)).rstrip("0").rstrip("."), "round" if recipe.get("closed") or "wheels" in recipe else "long")
    head = [
        "0 " + title,
        "0 Name: " + name,
        "0 Author: FormBlocks",
        "0 !LDRAW_ORG Unofficial_Part",
        "0 BFC CERTIFY CCW",
        "0 !CATEGORY Flexible",
        "0 !FORMBLOCKS FLEX %s %s" % (text_of(recipe), name),
    ]
    return "\r\n".join([*head, *shape]) + "\r\n"


class Store:
    """Recipes are kept for good and are small; the part files made from them are made again when they are missing."""

    def __init__(self, data_dir: Path) -> None:
        self.folder = Path(data_dir) / FOLDER

    def _file(self, name: str) -> Path:
        return self.folder / "parts" / name

    def _recipe(self, name: str) -> Path:
        return self.folder / "recipes" / (name[:-4] + ".json")

    def _write(self, path: Path, text: str) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        part = path.with_name("%s.part-%d-%d" % (path.name, os.getpid(), threading.get_ident()))
        part.write_text(text, encoding="utf-8", newline="")
        os.replace(part, path)

    def keep(self, recipe: dict) -> str:
        """The name of the part this recipe makes, its file written."""
        name = name_of(recipe)
        path = self._file(name)
        if not path.is_file():
            text = block(recipe)
            with _LOCK:
                if not path.is_file():
                    self._write(self._recipe(name), text_of(recipe) + "\n")
                    self._write(path, text)
                    if not _TIDIED:
                        _TIDIED.append(self.tidy())
        return name

    def note(self, recipe: dict) -> str:
        """Kept by name only: the file is made when something asks for the part."""
        name = name_of(recipe)
        if not self._recipe(name).is_file():
            self._write(self._recipe(name), text_of(recipe) + "\n")
        return name

    def recipe(self, part: str) -> dict | None:
        if not is_name(part):
            return None
        try:
            return clean(json.loads(self._recipe(part.strip().lower()).read_text(encoding="utf-8")))
        except (OSError, ValueError):
            return None

    def path(self, part: str) -> Path | None:
        if not is_name(part):
            return None
        name = part.strip().lower()
        path = self._file(name)
        if path.is_file():
            return path
        recipe = self.recipe(name)
        if recipe is None or is_links(recipe):
            return None
        try:
            made = self.keep(recipe)
        except FlexProblem:
            return None
        return path if made == name else None

    def tidy(self) -> int:
        """Takes away part files nobody asked for lately once there are many; a recipe makes its own again."""
        rows = []
        try:
            with os.scandir(self.folder / "parts") as entries:
                for entry in entries:
                    info = entry.stat()
                    rows.append((max(info.st_mtime, info.st_atime), info.st_size, entry.path))
        except OSError:
            return 0
        over, gone = sum(r[1] for r in rows) - KEEP_BYTES, 0
        for used, size, path in sorted(rows):
            if over <= 0 or time.time() - used < KEEP_DAYS * 86400:
                break
            try:
                os.unlink(path)
            except OSError:
                continue
            over -= size
            gone += 1
        return gone
