from __future__ import annotations

import json

from app.ldraw.formblocks import BinPart, PlanLine

from .model import META

PLAN_FIELDS = ("title", "goal", "builder", "footprint", "height", "colours", "sections", "submodels", "steps", "notes", "agreed")
TEXT_MAX = 2000
LIST_MAX = 200
BIN_MAX = 2000
COUNT_MAX = 100000


class PlanProblem(ValueError):
    pass


def _text(value, field: str, limit: int = TEXT_MAX) -> str:
    text = " ".join(str(value).split())
    if len(text) > limit:
        raise PlanProblem("%s is at most %d characters." % (field, limit))
    return text


def _texts(value, field: str) -> list[str]:
    if not isinstance(value, list) or len(value) > LIST_MAX:
        raise PlanProblem("%s is a list of at most %d lines." % (field, LIST_MAX))
    return [t for t in (_text(v, field, 400) for v in value) if t]


def clean_plan(given: dict) -> dict:
    out: dict = {}
    for key, value in given.items():
        if value is None:
            continue
        if key not in PLAN_FIELDS:
            raise PlanProblem("There is no plan field called %s; the fields are %s." % (key, ", ".join(PLAN_FIELDS)))
        if key in ("title", "goal", "builder", "notes"):
            out[key] = _text(value, key)
        elif key in ("sections", "submodels", "steps"):
            out[key] = _texts(value, key)
        elif key == "footprint":
            if not isinstance(value, list) or len(value) != 2 or not all(isinstance(v, int) and not isinstance(v, bool) and 1 <= v <= 1000 for v in value):
                raise PlanProblem("footprint is two whole numbers of studs, across and deep, each 1 to 1000.")
            out[key] = list(value)
        elif key == "height":
            if isinstance(value, bool) or not isinstance(value, (int, float)) or not 0 < value <= 1000:
                raise PlanProblem("height is a number of bricks above 0, at most 1000.")
            out[key] = value
        elif key == "colours":
            if not isinstance(value, list) or not all(isinstance(v, int) and not isinstance(v, bool) for v in value) or len(value) > LIST_MAX:
                raise PlanProblem("colours is a list of LDraw colour codes.")
            out[key] = list(dict.fromkeys(value))
        elif key == "agreed":
            if not isinstance(value, bool):
                raise PlanProblem("agreed is true or false.")
            out[key] = value
    return out


def plan_of(model) -> dict | None:
    found = (model.meta.get("project") or {}).get("plan")
    return dict(found) if isinstance(found, dict) else None


def set_plan(model, plan: dict | None) -> None:
    meta = model.writable(META)
    meta["project"] = dict(meta.get("project") or {}) | {"plan": plan}


def plan_from_text(text: str) -> dict | None:
    try:
        raw = json.loads(text)
        return clean_plan(raw) if isinstance(raw, dict) else None
    except (ValueError, PlanProblem):
        return None


def plan_record(model) -> PlanLine | None:
    plan = plan_of(model)
    return PlanLine(text=json.dumps(plan, ensure_ascii=False, separators=(",", ":"))) if plan else None


def bin_of(model) -> list[dict]:
    found = (model.meta.get("project") or {}).get("bin")
    return [dict(r) for r in found] if isinstance(found, list) else []


def set_bin(model, rows: list[dict]) -> None:
    meta = model.writable(META)
    meta["project"] = dict(meta.get("project") or {}) | {"bin": rows}


def bin_from_records(records) -> list[dict]:
    rows: dict[tuple[str, int], dict] = {}
    for r in records:
        key = (r.part.lower(), r.colour)
        if key in rows:
            rows[key]["count"] = min(COUNT_MAX, rows[key]["count"] + r.count)
        elif len(rows) < BIN_MAX:
            rows[key] = {"part": r.part, "colour": r.colour, "count": min(COUNT_MAX, r.count)}
    return list(rows.values())


def bin_records(model) -> list[BinPart]:
    return [BinPart(part=r["part"], colour=r["colour"], count=r["count"]) for r in bin_of(model)]
