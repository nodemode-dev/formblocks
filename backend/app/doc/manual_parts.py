"""What a person changed by hand on the picture of a manual step: parts moved, outlined or left out, and arrows of their own."""

from __future__ import annotations

import math
import re

FIELDS = ("moved", "arrows", "marked", "hidden")
WHERE = ("picture", "sub")
REACH_MAX = 4000.0
SPOT_MAX = 1e6
ROWS_MAX = 200
ARROWS_MAX = 24
HEX = re.compile(r"^#[0-9a-fA-F]{6}$")


def empty() -> dict:
    return {"moved": [], "arrows": [], "auto_arrows": True, "marked": [], "hidden": []}


def spot(value, most: float = SPOT_MAX) -> list | None:
    if not isinstance(value, (list, tuple)) or len(value) != 3:
        return None
    if any(isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) or abs(v) > most for v in value):
        return None
    return [round(float(v), 3) + 0.0 for v in value]


def _rows(value) -> list:
    return [x for x in value if isinstance(x, dict)][:ROWS_MAX] if isinstance(value, list) else []


def _alive(parts, alive) -> list:
    return [p for p in dict.fromkeys(parts if isinstance(parts, list) else []) if isinstance(p, str) and p in alive]


def clean(step: dict, alive: set) -> None:
    """Leaves in a step only what still stands: placements that are there, each moved and outlined once."""
    moved, seen = [], set()
    for x in _rows(step.get("moved")):
        where = x.get("where") if x.get("where") in WHERE else "picture"
        parts = [p for p in _alive(x.get("parts"), alive) if (where, p) not in seen]
        by = spot(x.get("by"), REACH_MAX)
        if parts and by and any(by):
            seen.update((where, p) for p in parts)
            moved.append({"parts": parts, "by": by, "arrow": x.get("arrow") is not False, "where": where})
    marked, held = [], set()
    for x in _rows(step.get("marked")):
        parts = [p for p in _alive(x.get("parts"), alive) if p not in held]
        if parts:
            held.update(parts)
            marked.append({"parts": parts, "colour": x["colour"].lower() if isinstance(x.get("colour"), str) and HEX.match(x["colour"]) else None})
    arrows = []
    for x in _rows(step.get("arrows"))[:ARROWS_MAX]:
        a, b = spot(x.get("from")), spot(x.get("to"))
        if a and b and a != b:
            arrows.append({"from": a, "to": b})
    step.update(moved=moved, marked=marked, arrows=arrows, hidden=_alive(step.get("hidden"), alive), auto_arrows=step.get("auto_arrows") is not False)


def line(step: dict, order: dict) -> dict:
    """What of it is written to the model file, a placement by its place in the submodel."""
    at = lambda parts: [order[p] for p in parts if p in order]
    out: dict = {}
    moved = [{"parts": at(x["parts"]), "by": x["by"]} | ({} if x["arrow"] else {"arrow": False}) | ({"where": x["where"]} if x["where"] != "picture" else {}) for x in step.get("moved") or []]
    marked = [{"parts": at(x["parts"])} | ({"colour": x["colour"]} if x["colour"] else {}) for x in step.get("marked") or []]
    for name, rows in (("moved", moved), ("marked", marked)):
        rows = [r for r in rows if r["parts"]]
        if rows:
            out[name] = rows
    if step.get("arrows"):
        out["arrows"] = [dict(a) for a in step["arrows"]]
    if step.get("auto_arrows") is False:
        out["auto_arrows"] = False
    if at(step.get("hidden") or []):
        out["hidden"] = at(step["hidden"])
    return out


def read(raw: dict, pid) -> dict:
    """The other way round; pid turns a number from the file into a placement, or None."""
    ids = lambda value: [p for p in (pid(n) for n in (value if isinstance(value, list) else [])) if p]
    return {
        "moved": [dict(x, parts=ids(x.get("parts"))) for x in _rows(raw.get("moved"))],
        "marked": [dict(x, parts=ids(x.get("parts"))) for x in _rows(raw.get("marked"))],
        "arrows": _rows(raw.get("arrows")), "auto_arrows": raw.get("auto_arrows") is not False, "hidden": ids(raw.get("hidden")),
    }


def copied(step: dict, ids: dict) -> None:
    for x in [*(step.get("moved") or []), *(step.get("marked") or [])]:
        x["parts"] = [ids[p] for p in x.get("parts") or [] if p in ids]
    step["hidden"] = [ids[p] for p in step.get("hidden") or [] if p in ids]


def without(rows: list, parts: set, where: str | None = None) -> list:
    """The rows with some placements taken out of them."""
    out = []
    for x in rows:
        kept = x["parts"] if where is not None and x.get("where") != where else [p for p in x["parts"] if p not in parts]
        if kept:
            out.append(x | {"parts": kept})
    return out
