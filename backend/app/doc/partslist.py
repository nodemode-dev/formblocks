from __future__ import annotations

import csv
import io
from collections.abc import Iterator
from dataclasses import dataclass, field

from app.library.categories import natural_key

from . import transform, views
from .model import Model

MAIN_COLOUR = 16
SCOPES = ("model", "submodel", "step", "this_step")
GROUPS = ("part", "colour")
SORTS = ("number", "description", "colour", "count")
GROUP_SORT = {"part": "number", "colour": "colour"}
EXPAND = ("expand", "row")
SEPARATORS = {"comma": ",", "tab": "\t"}
HEADER = ("Part", "Description", "Colour", "Colour name", "Count")
MISSING = "Not in this library"
BOM = "﻿"
RISKY = ("=", "+", "-", "@", "\t", "\r")


@dataclass(frozen=True)
class Placed:
    part: str
    colour: int
    position: tuple[float, float, float]
    rotation: tuple[float, ...]


def _colour(own: int, outer: int) -> int:
    return outer if own == MAIN_COLOUR else own


def walk(model: Model, key: str, through: int | None = None, colour: int = MAIN_COLOUR, position=(0.0, 0.0, 0.0), rotation=transform.IDENTITY, path: tuple[str, ...] = ()) -> Iterator[Placed]:
    if key in path:
        return
    steps = model.submodel(key)["steps"]
    if through is not None:
        steps = steps[:through]
    for step in steps:
        for item in step["items"]:
            if not isinstance(item, str):
                continue
            p = model.placement(item)
            here = transform.add(transform.mat_vec(rotation, p["position"]), position)
            turn = transform.mat_mul(rotation, p["rotation"])
            shade = _colour(p["colour"], colour)
            inner = model.find(p["part"])
            if inner is not None:
                yield from walk(model, inner, None, shade, here, turn, path + (key,))
            else:
                yield Placed(p["part"], shade, tuple(here), tuple(turn))


def span(doc, scope: str) -> tuple[str, int, int | None]:
    if scope == "model":
        return doc.model.main, 0, None
    if scope == "submodel":
        return doc.editing, 0, None
    if scope == "step":
        return doc.editing, 0, doc.step
    return doc.editing, max(doc.step - 1, 0), doc.step


@dataclass
class Tally:
    count: int = 0
    holders: dict[str, None] = field(default_factory=dict)
    use: str | None = None


def names(model: Model, key: str, colour: int, path: tuple[str, ...]) -> Iterator[tuple[str, int]]:
    if key in path:
        return
    for step in model.submodel(key)["steps"]:
        for item in step["items"]:
            if not isinstance(item, str):
                continue
            p = model.placement(item)
            shade = _colour(p["colour"], colour)
            inner = model.find(p["part"])
            if inner is not None:
                yield from names(model, inner, shade, path + (key,))
            else:
                yield p["part"], shade


def tally(model: Model, key: str, first: int = 0, last: int | None = None, expand: bool = True) -> dict[tuple[str, int], Tally]:
    found: dict[tuple[str, int], Tally] = {}

    def add(name: str, colour: int, holder: str, use: str | None) -> None:
        entry = found.get((name.lower(), colour))
        if entry is None:
            entry = found[(name.lower(), colour)] = Tally(use=use)
        entry.count += 1
        entry.holders[holder] = None

    for step in model.submodel(key)["steps"][first:last]:
        for item in step["items"]:
            if not isinstance(item, str):
                continue
            p = model.placement(item)
            inner = model.find(p["part"])
            if inner is None:
                add(p["part"], p["colour"], item, None)
            elif not expand:
                add(model.name_of(inner), p["colour"], item, inner)
            else:
                for part, colour in names(model, inner, p["colour"], (key,)):
                    add(part, colour, item, None)
    return found


def _primary(sort: str):
    if sort == "description":
        return lambda row: natural_key(row["description"] or row["number"])
    if sort == "colour":
        return lambda row: (natural_key(row["colourName"] or ""), row["colour"])
    if sort == "count":
        return lambda row: row["count"]
    return lambda row: natural_key(row["number"])


def order(found_rows: list[dict], sort: str = "number", reverse: bool = False) -> list[dict]:
    found_rows.sort(key=lambda row: (natural_key(row["number"]), row["part"].lower(), row["colour"]))
    if sort != "number" or reverse:
        found_rows.sort(key=_primary(sort), reverse=reverse)
    found_rows.sort(key=lambda row: 0 if row["missing"] else 1)
    return found_rows


def rows(model: Model, found: dict[tuple[str, int], Tally], labels, group: str = "part") -> list[dict]:
    merged: dict[tuple[str, int, bool], dict] = {}
    for (name, colour), entry in found.items():
        if entry.use is not None:
            sub = model.submodel(entry.use)
            shown = {"part": sub["name"], "number": sub["name"], "description": views.title_of(sub), "movedFrom": [], "missing": False, "printed": False}
        else:
            known = labels.part(name)
            target = known["movedTo"]
            shown = {
                "part": target + ".dat" if target else name,
                "number": target or known["number"],
                "description": known["description"],
                "movedFrom": [known["number"]] if target else [],
                "missing": known["missing"],
                "printed": known["printed"],
            }
        slot = (shown["number"].lower(), colour, entry.use is not None)
        row = merged.get(slot)
        if row is None:
            row = merged[slot] = {
                "key": "%s|%d|%s" % (shown["number"].lower(), colour, "use" if entry.use is not None else "part"),
                **shown,
                "submodel": entry.use is not None,
                "colour": colour,
                **labels.colour(colour),
                "count": 0,
                "ids": {},
            }
        else:
            row["movedFrom"] = sorted(set(row["movedFrom"]) | set(shown["movedFrom"]))
        row["count"] += entry.count
        row["ids"].update(entry.holders)
    out = list(merged.values())
    for row in out:
        row["ids"] = list(row["ids"])
    return order(out, GROUP_SORT[group])


def safe(cell) -> str:
    text = str(cell)
    return "'" + text if text.startswith(RISKY) else text


def table_text(found_rows: list[dict], separator: str = "comma", bom: bool = True) -> str:
    out = io.StringIO()
    writer = csv.writer(out, delimiter=SEPARATORS[separator], quotechar='"', doublequote=True, quoting=csv.QUOTE_MINIMAL, lineterminator="\r\n")
    writer.writerow(HEADER)
    for row in found_rows:
        description = row["description"] or (MISSING if row["missing"] else "")
        writer.writerow((safe(row["number"]), safe(description), row["colour"], safe(row["colourName"]), row["count"]))
    return (BOM if bom else "") + out.getvalue()
