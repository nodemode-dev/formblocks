from app.cmd.registry import CommandError, Param, command
from app.doc import files, partslist
from app.services import model_info


@command(
    "model.info",
    "Model Information",
    "Read the model's name, author, file and library update, its counts (parts through every use, different parts, part and colour pairs, submodels, steps), its size in LDU, studs, bricks and millimetres, and its parts list.",
    kind="read",
)
def info(doc) -> dict:
    return model_info.info(doc)


def _choice(value: str | None, allowed: tuple[str, ...], field: str, default: str) -> str:
    chosen = (value or default).strip().lower()
    if chosen not in allowed:
        raise CommandError("%s is one of %s." % (field, ", ".join(allowed)))
    return chosen


SCOPE = Param("scope", "string", "model for the whole model, submodel for the submodel being edited, step for it up to the step shown; model when left out.", False, 10)
GROUP = Param("group", "string", "part to sort by part number, colour to sort by colour; part when left out.", False, 10)


@command(
    "parts.list",
    "Parts List",
    "Read the parts a model needs, one row per part and colour with its description, colour name and count, a submodel's parts counted once for each use; parts missing from the library first.",
    params=(SCOPE, GROUP),
    kind="read",
)
def parts_list(doc, scope=None, group=None) -> dict:
    chosen = _choice(scope, partslist.SCOPES, "scope", "model")
    rows = model_info.parts_rows(doc, chosen, _choice(group, model_info.GROUPS, "group", "part"))
    return {"scope": chosen, "rows": rows, "count": sum(r["count"] for r in rows), "pairs": len(rows)}


ENDINGS = {".csv": "comma", ".tsv": "tab", ".txt": "comma"}


@command(
    "parts.list_save",
    "Save Parts List",
    "Write the parts list to a file as CSV: a header row, then one row per part and colour with part number, description, colour number, colour name and count; comma separated, or tab separated for a .tsv path or separator tab.",
    params=(
        Param("path", "string", "The full path to write, ending in .csv, .tsv or .txt.", True, 4096),
        Param("separator", "string", "comma or tab; from the path's ending when left out.", False, 10),
        SCOPE,
        GROUP,
    ),
    kind="file",
)
def parts_list_save(doc, path: str, separator=None, scope=None, group=None) -> dict:
    target = files.resolve(path)
    ending = target.suffix.lower()
    if ending not in ENDINGS:
        raise CommandError("path must end in .csv, .tsv or .txt, not %s." % (target.suffix or "no extension"))
    split = _choice(separator, tuple(model_info.SEPARATORS), "separator", ENDINGS[ending])
    chosen = _choice(scope, partslist.SCOPES, "scope", "model")
    rows = model_info.parts_rows(doc, chosen, _choice(group, model_info.GROUPS, "group", "part"))
    data = model_info.parts_csv(rows, split).encode("utf-8")
    files.write(target, data)
    return {"written": str(target), "separator": split, "scope": chosen, "rows": len(rows), "count": sum(r["count"] for r in rows), "bytes": len(data)}
