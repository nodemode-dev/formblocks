from __future__ import annotations

from collections import Counter
from collections.abc import Iterator
from dataclasses import dataclass

from . import transform
from .model import Model

MAIN_COLOUR = 16
SCOPES = ("model", "submodel", "step")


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


def scope_key(doc, scope: str) -> tuple[str, int | None]:
    if scope == "submodel":
        return doc.editing, None
    if scope == "step":
        return doc.editing, doc.step
    return doc.model.main, None


def counts(model: Model, key: str, through: int | None = None) -> Counter:
    return Counter((p.part.lower(), p.colour) for p in walk(model, key, through))
