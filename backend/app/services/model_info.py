from __future__ import annotations

import csv
import io

from app.connect import Pose, placed_box
from app.doc import partslist, views
from app.library import NoLibrary
from app.library.names import part_number
from app.services import connect_host, library_host

LDU_MM = 0.4
STUD = 20.0
BRICK = 24.0
PLATE = 8.0
GROUPS = ("part", "colour")
SEPARATORS = {"comma": ",", "tab": "\t"}
CSV_HEADER = ("Part", "Description", "Colour", "Colour name", "Count")


class Labels:
    def __init__(self) -> None:
        held = library_host.service()
        self.index = None
        self.colours = None
        try:
            if held.library() is not None:
                self.index = held.index_if_ready()
                self.colours = held.colours()
                if self.index is None:
                    library_host.warm()
        except (NoLibrary, OSError):
            pass

    def part(self, name: str) -> dict:
        entry = None if self.index is None else self.index.get(name)
        target = None if self.index is None else self.index.follow(name)
        shown = target if target is not None else entry
        return {
            "number": part_number(name),
            "description": " ".join(shown.description.split()) if shown is not None else "",
            "movedTo": target.number if target is not None and entry is not None and target is not entry else None,
            "missing": None if self.index is None else entry is None,
            "printed": bool(shown is not None and shown.printed),
        }

    def colour(self, code: int) -> dict:
        if self.colours is None:
            return {"colourName": "", "colourValue": None}
        found = self.colours.describe(code)
        return {"colourName": found.label, "colourValue": found.value}


def _row(model, labels: Labels, pid: str, step: int) -> dict:
    p = model.placement(pid)
    use = model.find(p["part"])
    row = {"id": pid, "part": p["part"], "colour": p["colour"], "step": step, "hidden": p["hidden"], "open": p["open"]}
    if use is not None:
        sub = model.submodel(use)
        row |= {"use": sub["name"], "number": sub["name"], "description": views.title_of(sub), "missing": False, "printed": False}
    else:
        row |= {"use": None} | labels.part(p["part"])
    return row | labels.colour(p["colour"])


def tree(doc) -> dict:
    m = doc.model
    labels = Labels()
    counts = views.use_counts(m)
    submodels = {}
    for key in m.keys():
        sub = m.submodel(key)
        steps = []
        for number, step in enumerate(sub["steps"], 1):
            rows = [_row(m, labels, item, number) for item in step["items"] if isinstance(item, str)]
            steps.append({"number": number, "name": step["name"], "rows": rows})
        submodels[sub["name"]] = {
            "name": sub["name"],
            "title": views.title_of(sub),
            "main": key == m.main,
            "uses": counts.get(key, 0),
            "unused": key != m.main and not counts.get(key),
            "steps": steps,
        }
    return {
        "root": m.name_of(doc.editing),
        "main": m.name_of(m.main),
        "order": [m.name_of(k) for k in m.keys()],
        "editing": [m.name_of(k) for k in doc.view["editing"]],
        "step": doc.step,
        "selection": doc.selection(),
        "libraryReady": labels.index is not None,
        "submodels": submodels,
        "revision": doc.revision,
    }


def parts_rows(doc, scope: str = "model", group: str = "part") -> list[dict]:
    key, through = partslist.scope_key(doc, scope)
    return rows_for(doc.model, key, through, group)


def rows_for(model, key: str, through: int | None = None, group: str = "part") -> list[dict]:
    labels = Labels()
    rows = []
    for (part, colour), count in partslist.counts(model, key, through).items():
        rows.append({"part": part, **labels.part(part), "colour": colour, **labels.colour(colour), "count": count})

    def order(row: dict):
        part = (row["number"].lower(), row["part"])
        return (0 if row["missing"] else 1, *((part, row["colour"]) if group == "part" else (row["colour"], part)))

    rows.sort(key=order)
    return rows


def parts_csv(rows: list[dict], separator: str = "comma") -> str:
    out = io.StringIO()
    writer = csv.writer(out, delimiter=SEPARATORS[separator], quoting=csv.QUOTE_MINIMAL, lineterminator="\r\n")
    writer.writerow(CSV_HEADER)
    for row in rows:
        writer.writerow((row["number"], row["description"], row["colour"], row["colourName"], row["count"]))
    return out.getvalue()


def _header_line(sub: dict, word: str) -> str:
    mark = "0 %s" % word
    for line in sub["header"]:
        if isinstance(line, str) and line.lower().startswith(mark.lower()):
            return line[len(mark) :].strip()
    return ""


def size(doc) -> dict | None:
    low = [float("inf")] * 3
    high = [float("-inf")] * 3
    try:
        held = connect_host.service()
        for placed in partslist.walk(doc.model, doc.model.main):
            box = placed_box(Pose.from_ldraw(placed.position, placed.rotation), held.info(placed.part).shape.bounds)
            if box is None:
                continue
            for i in range(3):
                low[i] = min(low[i], box[0][i])
                high[i] = max(high[i], box[1][i])
    except NoLibrary:
        return None
    if low[0] == float("inf"):
        return None
    across, tall, deep = (high[i] - low[i] for i in range(3))
    return {
        "ldu": {"across": across, "deep": deep, "high": tall},
        "studs": {"across": round(across / STUD, 2), "deep": round(deep / STUD, 2)},
        "bricks": round(tall / BRICK, 2),
        "plates": round(tall / PLATE, 2),
        "mm": {"across": round(across * LDU_MM, 1), "deep": round(deep * LDU_MM, 1), "high": round(tall * LDU_MM, 1)},
        "box": {"min": low, "max": high},
    }


def info(doc) -> dict:
    m = doc.model
    main = m.submodel(m.main)
    rows = parts_rows(doc)
    project = m.meta.get("project") or {}
    status = library_host.service().status()
    ready = Labels().index
    if status["update"] == "unknown" and ready is not None and ready.release:
        status["update"] = ready.release
    return {
        "name": main["name"],
        "title": views.title_of(main),
        "author": _header_line(main, "Author:"),
        "licence": _header_line(main, "!LICENSE").removeprefix("Licensed under ").strip(),
        "path": doc.file,
        "kind": doc.file_kind,
        "builtWith": project.get("library"),
        "library": status["update"] if status["installed"] else None,
        "counts": {
            "parts": sum(r["count"] for r in rows),
            "differentParts": len({r["part"] for r in rows}),
            "pairs": len(rows),
            "missing": sum(r["count"] for r in rows if r["missing"]),
            "submodels": len(m.keys()) - 1,
            "steps": m.step_count(m.main),
            "placements": len(m.all_ids()),
        },
        "size": size(doc),
        "partsList": rows,
        "csv": parts_csv(rows),
        "revision": doc.revision,
    }
