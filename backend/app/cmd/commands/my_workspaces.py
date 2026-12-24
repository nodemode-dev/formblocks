import json
import secrets

from app.cmd.registry import CommandError, Param, command, precheck, resolve
from app.core import my_panels, settings
from app.core.panel_layout import Wrong
from app.doc import files

FORMAT = "formblocks.workspaces"
VERSION = 1
LARGEST = 1024 * 1024
PATH = 4096
PLACES = ("left", "right", "bottom")


def _json_path(path: str):
    target = files.resolve(path)
    if target.suffix.lower() != ".json":
        raise CommandError("path must end in .json, not %s." % (target.suffix or "no extension"))
    return target


def _groups(space: dict | None) -> list[dict]:
    if not space:
        return []
    return [g for side in PLACES for g in space[side]["groups"]] + space["floats"]


def _wanted(saved: list[dict]) -> set[str]:
    tabs = {t for w in saved for g in _groups(w["space"]) for t in g["tabs"] if t not in w["space"]["hidden"]}
    return {t[3:] for t in tabs if t.startswith("my.")}


@command(
    "workspace.export",
    "Export Workspaces",
    "Write the person's saved workspaces and their own panels to one JSON file, to keep as a backup or to import on another computer."
    " With name, only that saved workspace and the panels of the person's own that it shows.",
    params=(
        Param("path", "string", "The full path to write, ending in .json.", True, PATH),
        Param("name", "string", "One saved workspace by its name; left out, all of them.", False, my_panels.NAME_MOST),
    ),
    kind="file",
)
def export(doc, path: str, name: str | None = None) -> dict:
    target = _json_path(path)
    values = settings.store().get()
    saved, panels = values["my_workspaces"]["saved"], values["my_panels"]
    if name:
        saved = [w for w in saved if w["name"].lower() == name.strip().lower()]
        if not saved:
            raise CommandError("There is no saved workspace called %s." % name)
        wanted = _wanted(saved)
        panels = [p for p in panels if p["id"] in wanted]
    if not saved and not panels:
        raise CommandError("There is nothing to export yet: save a workspace or make a panel first.")
    data = (json.dumps({"format": FORMAT, "version": VERSION, "workspaces": saved, "panels": panels}, indent=2, ensure_ascii=False) + "\n").encode("utf-8")
    files.write(target, data)
    return {"written": str(target), "workspaces": len(saved), "panels": len(panels), "bytes": len(data)}


@precheck("workspace.export")
def export_first(doc, path: str, name: str | None = None) -> None:
    _json_path(path)


def _read(path: str) -> dict:
    target = _json_path(path)
    try:
        if target.stat().st_size > LARGEST:
            raise CommandError("%s is larger than 1 MB, more than a workspaces file holds, so it was not read." % target)
        raw = json.loads(target.read_text(encoding="utf-8-sig"))
    except FileNotFoundError:
        raise CommandError("path names no file: %s." % target) from None
    except IsADirectoryError:
        raise CommandError("path names a folder, not a file: %s." % target) from None
    except PermissionError:
        raise CommandError("path cannot be read: permission was refused for %s." % target) from None
    except (OSError, ValueError, RecursionError) as err:
        raise CommandError("%s is not a JSON file FormBlocks can read: %s." % (target.name, err)) from None
    if not isinstance(raw, dict) or raw.get("format") != FORMAT:
        raise CommandError("%s holds no workspaces: it is not a file that Export Workspaces wrote." % target.name)
    if raw.get("version") != VERSION:
        raise CommandError("%s was written by a newer FormBlocks, so it was not read." % target.name)
    return raw


def _rows(raw: dict, key: str) -> list:
    return raw[key] if isinstance(raw.get(key), list) else []


def _fresh(name: str, taken: set[str]) -> str:
    chosen, n = name, 2
    while chosen.lower() in taken:
        tail = " %d" % n
        chosen, n = name[:my_panels.NAME_MOST - len(tail)].rstrip() + tail, n + 1
    taken.add(chosen.lower())
    return chosen


def _fresh_id(taken: set[str]) -> str:
    while True:
        made = secrets.token_hex(5)
        if made not in taken:
            taken.add(made)
            return made


class Sieve:
    """What the window can do is known from the list it left; with no list yet nothing is taken out."""

    def __init__(self, mine: set[str]) -> None:
        self.window = {c["id"] for c in settings.first_keys()}
        self.mine = mine
        self.lost: set[str] = set()

    def runs(self, run: str) -> bool:
        side, _, name = run.partition(":")
        if side == "engine":
            fine = resolve(name) is not None
        elif name.startswith("panel.my."):
            fine = name[9:] in self.mine
        else:
            fine = not self.window or name in self.window
        if not fine:
            self.lost.add(run)
        return fine

    def panel(self, name: str) -> bool:
        if name.startswith("my."):
            fine = name[3:] in self.mine
        else:
            fine = not self.window or "panel." + name in self.window
        if not fine:
            self.lost.add("panel:" + name)
        return fine

    def buttons(self, given: list[dict]) -> list[dict]:
        return [b for b in given if b["run"] == my_panels.DIVIDER or self.runs(b["run"])]


def _renamed(value, ids: dict[str, str]):
    if isinstance(value, dict):
        return {k: _renamed(v, ids) for k, v in value.items()}
    if isinstance(value, list):
        return [_renamed(v, ids) for v in value]
    if isinstance(value, str):
        for head in ("my.", "window:panel.my."):
            if value.startswith(head) and value[len(head):] in ids:
                return head + ids[value[len(head):]]
    return value


def _placed(space: dict | None, sieve: Sieve) -> dict | None:
    if space is None:
        return None

    def keep(groups: list[dict]) -> list[dict]:
        kept = []
        for g in groups:
            tabs = [t for t in g["tabs"] if sieve.panel(t)]
            if tabs:
                kept.append({**g, "tabs": tabs, "on": g["on"] if g["on"] in tabs else ""})
        return kept

    return {
        **{side: {"groups": keep(space[side]["groups"]), "icons": space[side]["icons"]} for side in PLACES},
        "floats": keep(space["floats"]),
        "hidden": [h for h in space["hidden"] if not h.startswith("my.") or h[3:] in sieve.mine],
    }


def _same(a: dict, b: dict) -> bool:
    return {k: v for k, v in a.items() if k != "id"} == {k: v for k, v in b.items() if k != "id"}


@command(
    "workspace.import",
    "Import Workspaces",
    "Read a file that workspace.export wrote and add its workspaces and panels to the person's own. Nothing they have is changed or removed: one with a name already taken gets a number after it, and one already there exactly as it is in the file is left out."
    " A command or panel this FormBlocks does not have is left out and counted in skipped.",
    params=(Param("path", "string", "The full path of the .json file to read.", True, PATH),),
    kind="setting",
)
def bring(doc, path: str) -> dict:
    raw = _read(path)
    held = settings.store()
    values = held.get()
    mine, saved = values["my_panels"], values["my_workspaces"]["saved"]
    broken = already = 0

    ids = {p["id"] for p in mine}
    names = {p["name"].lower() for p in mine}
    moved: dict[str, str] = {}
    panels = []
    for given in _rows(raw, "panels"):
        try:
            p = my_panels.panels("panel", [given])[0]
        except Wrong:
            broken += 1
            continue
        if p["id"] in moved:
            broken += 1
            continue
        twin = next((x for x in mine if _same(x, p)), None)
        if twin:
            moved[p["id"]] = twin["id"]
            already += 1
            continue
        moved[p["id"]] = _fresh_id(ids) if p["id"] in ids else p["id"]
        ids.add(moved[p["id"]])
        panels.append({**p, "id": moved[p["id"]], "name": _fresh(p["name"], names)})
    sieve = Sieve(ids)
    panels = [{**_renamed(p, moved), "buttons": sieve.buttons(_renamed(p["buttons"], moved))} for p in panels]

    taken = {w["id"] for w in saved}
    called = {w["name"].lower() for w in saved}
    spaces = []
    for given in _rows(raw, "workspaces"):
        try:
            w = my_panels.workspace("workspace", given, set())
        except Wrong:
            broken += 1
            continue
        w = {**w, "space": _placed(_renamed(w["space"], moved), sieve), "rail": _renamed(w["rail"], moved)}
        if w["rail"]:
            w["rail"] = {**w["rail"], "tools": sieve.buttons(w["rail"]["tools"]), "off": [t for t in w["rail"]["off"] if sieve.runs(t)]}
        if any(_same(x, w) for x in saved):
            already += 1
            continue
        spaces.append({**w, "id": _fresh_id(taken), "name": _fresh(w["name"], called)})

    try:
        held.update({"my_panels": mine + panels, "my_workspaces": {**values["my_workspaces"], "saved": saved + spaces}})
    except settings.SettingsError as exc:
        raise CommandError("The workspaces were not imported: %s" % exc) from None
    return {"read": str(_json_path(path)), "workspaces": len(spaces), "panels": len(panels), "already": already, "skipped": len(sieve.lost) + broken}


@precheck("workspace.import")
def bring_first(doc, path: str) -> None:
    _json_path(path)
