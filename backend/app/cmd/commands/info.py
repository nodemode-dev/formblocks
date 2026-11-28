from app.cmd import registry
from app.cmd.registry import CommandError, Param, command, precheck
from app.doc import files, partslist
from app.services import model_info


def _missing(rows: list[dict]) -> list[dict]:
    found: dict[str, dict] = {}
    for r in rows:
        if r["missing"]:
            entry = found.setdefault(r["number"].lower(), {"part": r["number"], "file": r["part"], "count": 0})
            entry["count"] += r["count"]
    return sorted(found.values(), key=lambda e: e["part"].lower())


def _overlaps(doc) -> int | None:
    try:
        return registry.resolve("overlap.check").run(doc)["count"]
    except CommandError:
        return None


@command(
    "model.info",
    "Model Information",
    "Read the model's name, description (its title line), author, file, format and the library update it was saved with and the one in use;"
    " its counts (placements, parts through every use, different parts, colours, part and colour pairs, submodels, steps, missing parts, and overlapping pairs as overlap.check counts them);"
    " the parts the library lacks by number; its size in LDU, studs, bricks and millimetres; the licences model.set_info accepts; and its parts list unless table is false.",
    params=(Param("table", "boolean", "Leave the parts list and its CSV text out of the answer when false; true when left out.", False),),
    kind="read",
)
def info(doc, table=True) -> dict:
    answer = model_info.info(doc)
    rows = answer["partsList"]
    answer["counts"]["colours"] = len({r["colour"] for r in rows})
    answer["counts"]["overlaps"] = _overlaps(doc)
    answer["missingParts"] = _missing(rows)
    answer["licences"] = list(LICENCES)
    if not table:
        del answer["partsList"], answer["csv"]
    return answer


LICENCES = ("CC BY 4.0", "CC BY-SA 4.0", "CC BY-NC 4.0", "CC BY-NC-SA 4.0", "CC BY-ND 4.0", "CC BY-NC-ND 4.0", "CC0 1.0")
TEXT_MAX = 200


def _line(header: list, mark: str, text: str | None, after: str) -> None:
    found = next((i for i, line in enumerate(header) if isinstance(line, str) and line.lower().startswith(mark.lower())), None)
    if text is None:
        if found is not None:
            del header[found]
        return
    if found is not None:
        header[found] = "%s %s" % (mark, text)
        return
    anchor = next((i for i, line in enumerate(header) if isinstance(line, str) and line.lower().startswith(after.lower())), None)
    header.insert(len(header) if anchor is None else anchor + 1, "%s %s" % (mark, text))


@command(
    "model.set_info",
    "Set Model Information",
    "Change the main model's title, author or licence, as written in its header: the licence is empty or one of the Creative Commons licences listed in its parameter.",
    params=(
        Param("title", "string", "The model's title, the first line of its file.", False, TEXT_MAX),
        Param("author", "string", "The author's name; empty clears it.", False, TEXT_MAX),
        Param("licence", "string", "Empty for none, or one of: %s." % ", ".join(LICENCES), False, 40),
    ),
)
def set_info(doc, title=None, author=None, licence=None) -> dict:
    if title is None and author is None and licence is None:
        raise CommandError("title, author or licence: give at least one of them.")
    m = doc.model
    sub = m.edit_submodel(m.main)
    header = sub["header"]
    if title is not None:
        clean = " ".join(title.split())
        if not clean:
            raise CommandError("title is empty; a model keeps a title, its file's first line.")
        at = next((i for i, line in enumerate(header) if isinstance(line, dict)), None)
        if at is None:
            header.insert(0, {"title": clean})
        else:
            header[at] = {"title": clean}
    if author is not None:
        _line(header, "0 Author:", " ".join(author.split()), "0 Name:")
    if licence is not None:
        chosen = " ".join(licence.split())
        known = {name.lower(): name for name in LICENCES}
        if chosen and chosen.lower() not in known:
            raise CommandError("licence is empty or one of %s." % ", ".join(LICENCES))
        _line(header, "0 !LICENSE", "Licensed under %s" % known[chosen.lower()] if chosen else None, "0 Author:")
    doc.label = "Change model information"
    info_now = model_info.info(doc)
    return {k: info_now[k] for k in ("name", "title", "author", "licence")}


def _choice(value: str | None, allowed: tuple[str, ...], field: str, default: str) -> str:
    chosen = (value or default).strip().lower()
    if chosen not in allowed:
        raise CommandError("%s is one of %s." % (field, ", ".join(allowed)))
    return chosen


SCOPE = Param("scope", "string", "model for the whole model, submodel for the submodel being edited, step for it up to the step shown, this_step for the step shown alone; model when left out.", False, 10)
GROUP = Param("group", "string", "part to sort by part number, colour to sort by colour name; part when left out, and sort decides when given.", False, 10)
SORT = Param("sort", "string", "The column the rows are in order of, as the Parts tab sorts them: number, description, colour (by name) or count; from group when left out.", False, 12)
REVERSE = Param("reverse", "boolean", "Turn the order of the sort column round; rows that tie stay by number and colour, and parts missing from the library stay first.", False)
SUBMODELS = Param("submodels", "string", "expand to count a submodel's parts once for each use, row to count each use of a submodel as one row of its own; expand when left out.", False, 10)
TEXT = Param("text", "boolean", "Also answer the list as tab separated text with a header row, ready to paste into a spreadsheet.", False)


def _table(doc, scope, group, submodels, sort=None, reverse=False) -> dict:
    chosen = _choice(scope, partslist.SCOPES, "scope", "model")
    expand = _choice(submodels, partslist.EXPAND, "submodels", "expand")
    grouped = _choice(group, partslist.GROUPS, "group", "part")
    column = _choice(sort, partslist.SORTS, "sort", partslist.GROUP_SORT[grouped])
    key, first, last = partslist.span(doc, chosen)
    labels = model_info.Labels()
    found = partslist.tally(doc.model, key, first, last, expand == "expand")
    rows = partslist.order(partslist.rows(doc.model, found, labels, grouped), column, bool(reverse))
    return {
        "sort": column,
        "reverse": bool(reverse),
        "scope": chosen,
        "submodels": expand,
        "submodel": doc.model.name_of(key),
        "step": doc.step if chosen in ("step", "this_step") else None,
        "selectable": key == doc.editing,
        "libraryReady": labels.index is not None,
        "rows": rows,
        "count": sum(r["count"] for r in rows),
        "pairs": len(rows),
        "missing": sum(r["count"] for r in rows if r["missing"]),
        "revision": doc.revision,
    }


@command(
    "parts.list",
    "Parts List",
    "Read the parts a model needs, one row per part and colour with its description, colour name, count"
    " and the placements of the submodel being edited that hold it; a submodel's parts counted once for each use"
    " unless submodels is row, a moved part counted under the number it moved to, parts missing from the library"
    " first and marked. With text true the answer also holds the list as tab separated text.",
    params=(SCOPE, GROUP, SORT, REVERSE, SUBMODELS, TEXT),
    kind="read",
)
def parts_list(doc, scope=None, group=None, submodels=None, text=False, sort=None, reverse=False) -> dict:
    answer = _table(doc, scope, group, submodels, sort, reverse)
    if text:
        answer["text"] = partslist.table_text(answer["rows"], "tab", bom=False)
    return answer


ENDINGS = {".csv": "comma", ".tsv": "tab", ".txt": "comma"}


@command(
    "parts.list_save",
    "Save Parts List",
    "Write the parts list to a file as CSV in UTF-8 with a byte order mark and CR LF line ends: a header row,"
    " then one row per part and colour with LDraw part number, description, LDraw colour number, colour name and count;"
    " comma separated, or tab separated for a .tsv path or separator tab."
    " A cell starting with =, +, - or @ is written after an apostrophe so a spreadsheet reads it as text.",
    params=(
        Param("path", "string", "The full path to write, ending in .csv, .tsv or .txt.", True, 4096),
        Param("separator", "string", "comma or tab; from the path's ending when left out.", False, 10),
        SCOPE,
        GROUP,
        SORT,
        REVERSE,
        SUBMODELS,
    ),
    kind="file",
)
def parts_list_save(doc, path: str, separator=None, scope=None, group=None, submodels=None, sort=None, reverse=False) -> dict:
    target = files.resolve(path)
    ending = target.suffix.lower()
    if ending not in ENDINGS:
        raise CommandError("path must end in .csv, .tsv or .txt, not %s." % (target.suffix or "no extension"))
    split = _choice(separator, tuple(partslist.SEPARATORS), "separator", ENDINGS[ending])
    answer = _table(doc, scope, group, submodels, sort, reverse)
    data = partslist.table_text(answer["rows"], split).encode("utf-8")
    files.write(target, data)
    return {"written": str(target), "separator": split, "scope": answer["scope"], "submodels": answer["submodels"], "rows": answer["pairs"], "count": answer["count"], "bytes": len(data)}


@precheck("parts.list_save")
def parts_list_save_first(doc, path: str, separator=None, scope=None, group=None, submodels=None, sort=None, reverse=False) -> None:
    ending = files.resolve(path).suffix.lower()
    if ending not in ENDINGS:
        raise CommandError("path must end in .csv, .tsv or .txt, not %s." % (ending or "no extension"))
    _choice(separator, tuple(partslist.SEPARATORS), "separator", ENDINGS[ending])
    _choice(scope, partslist.SCOPES, "scope", "model")
    _choice(group, partslist.GROUPS, "group", "part")
    _choice(sort, partslist.SORTS, "sort", "number")
    _choice(submodels, partslist.EXPAND, "submodels", "expand")
