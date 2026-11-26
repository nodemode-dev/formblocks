from __future__ import annotations

from app.cmd.registry import CommandError, Param
from app.doc import transform
from app.doc.model import key_of

ID_MAX = 100000
NAME_MAX = 255
BAD_NAME = "&#|?\r\n"


def ids_param(summary: str = "Placement ids such as p12; the selection when left out.", required: bool = False) -> Param:
    return Param("ids", "array", summary, required, ID_MAX, items="string", min_items=0)


def vector_param(name: str, summary: str, required: bool = True) -> Param:
    return Param(name, "array", summary, required, 3, items="number", min_items=3)


def rotation_param(required: bool = False) -> Param:
    return Param("rotation", "array", "The 3 by 3 rotation as the nine numbers of an LDraw type 1 line, row by row; the identity when left out.", required, 9, items="number", min_items=9)


def colour_param(required: bool = True) -> Param:
    return Param("colour", "integer", "An LDraw colour code, such as 4 for red or 16 for the colour of the use it sits in.", required)


def submodel_param() -> Param:
    return Param("submodel", "string", "The submodel to act in, by name; the one being edited when left out.", False, NAME_MAX)


def placement(doc, pid: str, field: str = "id") -> dict:
    found = doc.model.placement(pid)
    if found is None:
        raise CommandError("%s: there is no placement %s in the open model." % (field, pid))
    return found


def ids(doc, given: list | None, field: str = "ids") -> list[str]:
    chosen = list(given) if given else doc.selection()
    if not chosen:
        raise CommandError("%s: give placement ids, or select parts first." % field)
    out: list[str] = []
    for pid in chosen:
        placement(doc, pid, field)
        if pid not in out:
            out.append(pid)
    return out


def one_submodel(doc, chosen: list[str], field: str = "ids") -> str:
    keys = {doc.model.where(pid)[0] for pid in chosen}
    if len(keys) != 1:
        raise CommandError("%s: the placements are in %d submodels; give placements of one submodel." % (field, len(keys)))
    return keys.pop()


def colour(value: int, field: str = "colour") -> int:
    if value < 0:
        raise CommandError("%s must be a colour code from 0, not %d." % (field, value))
    return value


def position(value: list, field: str = "position") -> list[float]:
    if not transform.inside(value):
        raise CommandError("%s must stay within %d LDU of the origin on each axis." % (field, int(transform.LIMIT)))
    return transform.vec(value)


def rotation(value: list | None, field: str = "rotation") -> list[float]:
    if value is None:
        return list(transform.IDENTITY)
    if abs(transform.det(value)) < transform.SINGULAR:
        raise CommandError("%s is flat (its determinant is zero), so it cannot turn a part." % field)
    return transform.vec(value)


def submodel(doc, name: str | None, field: str = "submodel") -> str:
    if name is None or not name.strip():
        return doc.editing
    key = doc.model.find(name.strip())
    if key is None and "." not in name.strip():
        key = doc.model.find(name.strip() + ".ldr")
    if key is None:
        raise CommandError("%s: there is no submodel %s in the open model." % (field, name.strip()))
    return key


def part_name(doc, given: str, field: str = "part") -> str:
    name = given.strip()
    if not name or any(c in name for c in "\r\n"):
        raise CommandError("%s must be a part file name such as 3001.dat, or a submodel's name." % field)
    bare = "." not in name.replace("\\", "/").rsplit("/", 1)[-1]
    for candidate in (name, name + ".ldr") if bare else (name,):
        key = doc.model.find(candidate)
        if key is not None:
            return doc.model.name_of(key)
    return name + ".dat" if bare else name


def submodel_name(doc, given: str, field: str = "name") -> str:
    name = given.strip()
    if not name or any(c in name for c in BAD_NAME):
        raise CommandError("%s must be a name without & # | ? or a line break." % field)
    if "." not in name:
        name += ".ldr"
    if doc.model.find(name) is not None or any(key_of(b.get("data", "")) == key_of(name) for b in doc.model.meta["blocks"]):
        raise CommandError("%s: the model already has a block named %s." % (field, name))
    return name


def step_number(doc, key: str, value: int, field: str = "step", new: bool = False) -> int:
    count = doc.model.step_count(key)
    top = count + 1 if new else count
    if not 1 <= value <= top:
        raise CommandError("%s must be from 1 to %d in %s." % (field, top, doc.model.name_of(key)))
    return value


def count(n: int, word: str = "part") -> str:
    return "%d %s%s" % (n, word, "" if n == 1 else "s")


def taken(doc, block: str) -> bool:
    return doc.model.find(block) is not None or any(key_of(b.get("data", "")) == key_of(block) for b in doc.model.meta["blocks"])


def free_name(doc, block: str) -> str:
    stem, dot, ext = block.rpartition(".")
    stem, ext = (stem, "." + ext) if dot else (block, ".ldr")
    n = 2
    while taken(doc, "%s %d%s" % (stem, n, ext)):
        n += 1
    return "%s %d%s" % (stem, n, ext)
