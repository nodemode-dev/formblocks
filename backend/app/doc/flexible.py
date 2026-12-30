from __future__ import annotations

import json

from app.core import config
from app.flex.recipe import FlexProblem, clean, is_links
from app.flex.store import Store, block, is_name, text_of
from app.ldraw.formblocks import FlexLine

from .model import PLACE, SUB, Model, key_of

NOT_READ = "%s: its flexible shape could not be read: %s"


def store() -> Store:
    return Store(config.library_dir())


def used(model: Model) -> list[str]:
    """The shapes this model holds that FormBlocks made, each once."""
    out: dict[str, None] = {}
    for pid in model.all_ids():
        part = model.placement(pid)["part"]
        if is_name(part):
            out[part.lower()] = None
    return list(out)


def records(model: Model) -> list[FlexLine]:
    held = store()
    out = [FlexLine(name=name, text=text_of(recipe)) for name in used(model) if (recipe := held.recipe(name)) is not None]
    out += [FlexLine(name=model.name_of(key), text=text_of(model.submodel(key)["flex"])) for key in model.keys() if model.submodel(key).get("flex")]
    return out


def from_lines(model: Model, lines: list[FlexLine]) -> list[str]:
    """Shapes are made from their recipes again; a recipe that this version writes another way gets its new name in the model."""
    held = store()
    said, names = [], {}
    for line in lines:
        try:
            recipe = clean(json.loads(line.text))
        except (FlexProblem, ValueError, TypeError) as err:
            said.append(NOT_READ % (line.name, err))
            continue
        if is_links(recipe):
            key = key_of(line.name)
            if model.submodel(key) is not None:
                model.items[SUB + key]["flex"] = recipe
        else:
            names[line.name.lower()] = held.note(recipe)
    for pid in model.all_ids():
        p = model.items[PLACE + pid]
        made = names.get(p["part"].lower())
        if made is not None:
            p["part"] = made
    return said


def blocks(model: Model) -> list[str]:
    """Those shapes as part files, for a file that other programs open."""
    held = store()
    return ["0 FILE %s\r\n%s" % (name, block(recipe)) for name in used(model) if (recipe := held.recipe(name)) is not None]
