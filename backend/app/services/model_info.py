from __future__ import annotations

from app.doc import views
from app.library import NoLibrary
from app.library.names import part_number
from app.services import library_host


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
        return {
            "number": part_number(name),
            "description": entry.description if entry is not None else "",
            "missing": None if self.index is None else entry is None,
            "printed": bool(entry is not None and entry.printed),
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
