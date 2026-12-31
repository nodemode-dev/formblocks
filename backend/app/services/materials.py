"""The materials of the Form apps as FormBlocks uses them. Every preset has a picture here, and that is enough to put it on a
part; the full maps are drawn by FormMaterials, a program the person may download, and are used once they are there."""

from __future__ import annotations

import functools
import hashlib
import json
from pathlib import Path

from app import form_patina
from app.core import config
from app.doc import surface

DATA = Path(__file__).resolve().parent.parent / "data"
MAPS = 1024
WORDS_MAX = 12
UNKNOWN = ["a0a0a0", 1.0, 0, 0.55, 0.02]
YOURS = "Yours"


def unavailable() -> str:
    return config.not_on_android("Downloading FormMaterials") if config.is_mobile() else ""


@functools.cache
def presets() -> dict[str, dict]:
    shelves = json.loads((form_patina.OURS / "index.json").read_text(encoding="utf-8"))["shelves"]
    out = {}
    for shelf, rows in shelves.items():
        for stem, about in rows.items():
            out["form/" + stem] = {"id": "form/" + stem, "name": stem.replace("_", " ").capitalize(), "about": about, "shelf": shelf}
    return out


@functools.cache
def _looks() -> dict[str, list]:
    return json.loads((DATA / "material_looks.json").read_text(encoding="utf-8"))


def look_of(identity: str) -> tuple[str, float, bool]:
    """What the pictures say about a preset: its average colour, how much brighter it is than its picture, and whether it is metal."""
    found = _looks().get(identity.partition("/")[2], UNKNOWN)
    return "#" + found[0].upper(), found[1], bool(found[2])


def body_of(identity: str) -> tuple[float, float]:
    """What a preset's recipe says about its surface: how rough it is, and its relief over the size of a tile."""
    found = _looks().get(identity.partition("/")[2], UNKNOWN)
    return found[3], found[4]


def yours() -> list[dict]:
    if unavailable() or not form_patina.yours_dir().is_dir():
        return []
    return [{k: r[k] for k in ("id", "name", "about")} | {"shelf": YOURS} for r in form_patina.recipes() if r["yours"]]


def shelves() -> list[dict]:
    counts: dict[str, int] = {}
    for row in presets().values():
        counts[row["shelf"]] = counts.get(row["shelf"], 0) + 1
    return [{"name": name, "count": n} for name, n in counts.items()]


def find(words: str = "", shelf: str = "", offset: int = 0, limit: int = 60) -> tuple[list[dict], int]:
    wanted = words.lower().split()[:WORDS_MAX]
    rows = []
    for row in [*yours(), *presets().values()]:
        if shelf and row["shelf"].lower() != shelf.strip().lower():
            continue
        name, text = row["name"].lower(), " ".join((row["name"], row["about"], row["shelf"])).lower()
        if all(w in text for w in wanted):
            rows.append((0 if wanted and all(w in name for w in wanted) else 1, row))
    rows.sort(key=lambda r: r[0])
    return [r | {"colour": look_of(r["id"])[0]} for _, r in rows[offset : offset + limit]], len(rows)


def known(identity: str) -> bool:
    if identity in presets():
        return True
    return not unavailable() and any(r["id"] == identity for r in form_patina.recipes())


def name_of(identity: str) -> str:
    row = presets().get(identity)
    return row["name"] if row else identity.partition("/")[2].replace("_", " ").replace("-", " ").capitalize()


def picture(identity: str) -> Path | None:
    """The picture of a material, also where the recipes themselves are left out, as in the mobile apps."""
    if identity in presets():
        return form_patina.OURS / (identity.partition("/")[2] + ".webp")
    try:
        return form_patina.picture(identity)
    except form_patina.PatinaError:
        return None


def drawn(identity: str) -> dict | None:
    """The maps of a material when FormMaterials has drawn them on this computer already, at any size; nothing is drawn here."""
    if unavailable() or form_patina.ready() is None:
        return None
    try:
        _path, _stem, digest = form_patina._draft(identity, None)
        for size in (MAPS, *form_patina.SIZES):
            kept = form_patina._record(form_patina.made_dir() / hashlib.sha256(f"{digest} maps {size}".encode()).hexdigest()[:24])
            if kept is not None:
                return kept
    except (form_patina.PatinaError, OSError):
        return None
    return None


def cleaned(value: dict) -> dict:
    made = surface.clean(value)
    if not known(made["id"]):
        raise surface.SurfaceProblem("material: there is no %s on this computer; material.list finds the ones there are." % made["id"])
    return made
