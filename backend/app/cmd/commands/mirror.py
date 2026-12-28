from __future__ import annotations

import re
import threading

from app.cmd import args
from app.cmd.commands.part import centre_of, kept_pivot
from app.cmd.registry import CommandError, Param, command
from app.doc import transform, views
from app.services import connect_host, library_host

SIDES = re.compile(r"\b(left|right)\b", re.IGNORECASE)
ACROSS = ("x", "z")
_PAIRS: dict = {"index": None, "pairs": {}}
_LOCK = threading.Lock()


def _flip(word: str) -> str:
    other = "right" if word.lower() == "left" else "left"
    return other.capitalize() if word[0].isupper() else other


def _plain(text: str) -> str:
    return " ".join(text.lower().split())


def counterparts() -> dict[str, str]:
    index = library_host.service().index_if_ready()
    if index is None:
        return {}
    with _LOCK:
        if _PAIRS["index"] is index:
            return _PAIRS["pairs"]
        by_text: dict[str, str] = {}
        for entry in index.entries():
            if entry.kind == "part" and entry.description and SIDES.search(entry.description):
                by_text.setdefault(_plain(entry.description), entry.file)
        pairs: dict[str, str] = {}
        for text, name in by_text.items():
            other = by_text.get(_plain(SIDES.sub(lambda m: _flip(m.group(1)), text)))
            if other and other != name:
                pairs[name.lower()] = other
        _PAIRS["index"], _PAIRS["pairs"] = index, pairs
        return pairs


def _description(name: str) -> str:
    index = library_host.service().index_if_ready()
    entry = index.get(name) if index is not None else None
    return entry.description if entry is not None else ""


def _handed(name: str) -> bool:
    if SIDES.search(_description(name)):
        return True
    shape = connect_host.service().info(name).shape
    box = shape.bounds
    return box is not None and abs(box[0][0] + box[1][0]) > 0.5


OWN_X = (-1.0, 1.0, 1.0)


def _reflect(matrix: list, sign: tuple) -> list:
    return [sign[i] * matrix[3 * i + k] * OWN_X[k] for i in range(3) for k in range(3)]


@command(
    "part.mirror",
    "Mirror Copy",
    "Copy placements mirrored left to right across a plane through the last one's pivot: across X (the default), so a left wing becomes the right wing beside it, or across Z. A part with a mirror image in the library, a part whose description is the same but for Left and Right, is swapped for it; every other part is copied turned, as its own mirror image across its own X axis, which a brick, a plate or a round part is. Parts that look handed but have no counterpart, and uses of submodels, are copied turned and listed as not_mirrored. The copies keep colours and kept pivots, go into the step shown and become the selection. One undo step. No mirror data is read from any other program.",
    params=(args.ids_param(), Param("across", "string", "x (the default) or z: the axis the copy is mirrored along.", False, 2)),
)
def mirror(doc, ids: list | None = None, across: str | None = None) -> dict:
    chosen = args.ids(doc, ids)
    axis = (across or "x").strip().lower()
    if axis not in ACROSS:
        raise CommandError("across is x or z.")
    sign = (-1.0, 1.0, 1.0) if axis == "x" else (1.0, 1.0, -1.0)
    centre = kept_pivot(doc, chosen[-1]) or centre_of(doc, chosen[-1:])
    pairs = counterparts()
    made: list[str] = []
    swapped: list[dict] = []
    kept_turned: list[str] = []
    for pid in chosen:
        record = args.placement(doc, pid)
        key = doc.model.where(pid)[0]
        copy = dict(record)
        copy["position"] = args.position([centre[i] + sign[i] * (record["position"][i] - centre[i]) for i in range(3)], "ids")
        copy["rotation"] = transform.vec(_reflect(record["rotation"], sign))
        copy["hidden"] = False
        copy.pop("frozen", None)
        if record.get("pivot"):
            copy["pivot"] = transform.vec([OWN_X[i] * record["pivot"][i] for i in range(3)])
        is_use = doc.model.find(record["part"]) is not None
        other = None if is_use else pairs.get(record["part"].lower())
        if other:
            copy["part"] = other
            swapped.append({"from": record["part"], "to": other})
        elif is_use or _handed(record["part"]):
            kept_turned.append(record["part"])
        made.append(doc.model.insert(key, doc.target_step(key), copy))
    keys = {doc.model.where(pid)[0] for pid in made}
    if doc.editing in keys:
        doc.view["selection"] = [pid for pid in made if doc.model.where(pid)[0] == doc.editing]
    doc.label = "Mirror Copy %s" % args.count(len(chosen))
    return {
        "placements": [views.placement_json(doc.model, pid) for pid in made],
        "from": chosen,
        "across": axis,
        "plane": centre,
        "swapped": swapped,
        "not_mirrored": [{"part": name, "why": "not mirrored, no counterpart found" if not doc.model.find(name) else "a use of a submodel is copied turned"} for name in sorted(set(kept_turned))],
    }
