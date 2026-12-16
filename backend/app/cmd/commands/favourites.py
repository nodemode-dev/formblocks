import json
import secrets

from app.cmd.registry import CommandError, Param, command, precheck
from app.core import settings
from app.doc import files

FORMAT = "formblocks.favourites"
VERSION = 1
LARGEST = 1024 * 1024
PATH = 4096


def _json_path(path: str):
    target = files.resolve(path)
    if target.suffix.lower() != ".json":
        raise CommandError("path must end in .json, not %s." % (target.suffix or "no extension"))
    return target


def tree(values: dict) -> tuple[list[str], list[dict]]:
    starred = {p.lower() for p in values["favourite_parts"]}
    folders = []
    placed: set[str] = set()
    for folder in values["favourite_folders"]:
        parts = [p for p in folder["parts"] if p.lower() in starred and p.lower() not in placed]
        placed.update(p.lower() for p in parts)
        folders.append({"id": folder["id"], "name": folder["name"], "open": folder["open"], "parts": parts})
    root = [p for p in values["favourite_parts"] if p.lower() not in placed]
    return root, folders


def document(values: dict) -> dict:
    root, folders = tree(values)
    return {"format": FORMAT, "version": VERSION, "parts": root, "folders": [{"name": f["name"], "open": f["open"], "parts": f["parts"]} for f in folders]}


def _names(given) -> list[str]:
    if not isinstance(given, list):
        return []
    return [" ".join(n.split()) for n in given if isinstance(n, str) and n.strip() and len(n.strip()) <= settings.TEXT_LIMIT]


def read_document(raw) -> tuple[list[str], list[tuple[str, bool, list[str]]]]:
    if isinstance(raw, list):
        return _names(raw), []
    if not isinstance(raw, dict):
        raise CommandError("The file holds no favourites: it is neither a list of part numbers nor a favourites file FormBlocks wrote.")
    if "favourite_parts" in raw:
        folders = raw.get("favourite_folders") if isinstance(raw.get("favourite_folders"), list) else []
        inside = {p.lower() for f in folders if isinstance(f, dict) for p in _names(f.get("parts"))}
        root = [p for p in _names(raw["favourite_parts"]) if p.lower() not in inside]
    elif "parts" in raw or "folders" in raw:
        folders = raw.get("folders") if isinstance(raw.get("folders"), list) else []
        root = _names(raw.get("parts"))
    else:
        raise CommandError("The file holds no favourites: a favourites file has parts and folders.")
    kept = []
    for folder in folders:
        if not isinstance(folder, dict):
            continue
        try:
            name = settings.folder_name("folder", folder.get("name"))
        except settings.SettingsError:
            continue
        kept.append((name, folder.get("open") is not False, _names(folder.get("parts"))))
    return root, kept


def merge(values: dict, root: list[str], folders: list[tuple[str, bool, list[str]]]) -> tuple[dict, dict]:
    parts = list(values["favourite_parts"])
    have = {p.lower() for p in parts}
    held = [dict(f, parts=list(f["parts"])) for f in tree(values)[1]]
    ids = {f["id"] for f in held}
    counts = {"added": 0, "already": 0, "folders_added": 0}

    def take(name: str, into: list[str] | None) -> None:
        if name.lower() in have:
            counts["already"] += 1
            return
        have.add(name.lower())
        parts.append(name)
        if into is not None:
            into.append(name)
        counts["added"] += 1

    for name, is_open, items in folders:
        target = next((f for f in held if f["name"].lower() == name.lower()), None)
        if target is None:
            fid = "f" + secrets.token_hex(4)
            while fid in ids:
                fid = "f" + secrets.token_hex(4)
            ids.add(fid)
            target = {"id": fid, "name": name, "open": is_open, "parts": []}
            held.append(target)
            counts["folders_added"] += 1
        for item in items:
            take(item, target["parts"])
    for item in root:
        take(item, None)
    return {"favourite_parts": parts, "favourite_folders": held}, counts


@command(
    "parts.favourites_export",
    "Export Favourites",
    "Write the person's favourite parts to a small JSON file to keep as a backup or to import on another computer:"
    " the parts outside any folder in their order, then each folder with its name and its parts in order.",
    params=(Param("path", "string", "The full path to write, ending in .json.", True, PATH),),
    kind="file",
)
def favourites_export(doc, path: str) -> dict:
    target = _json_path(path)
    shown = document(settings.store().get())
    data = (json.dumps(shown, indent=2, ensure_ascii=False) + "\n").encode("utf-8")
    files.write(target, data)
    count = len(shown["parts"]) + sum(len(f["parts"]) for f in shown["folders"])
    return {"written": str(target), "parts": count, "folders": len(shown["folders"]), "bytes": len(data)}


@precheck("parts.favourites_export")
def favourites_export_first(doc, path: str) -> None:
    _json_path(path)


@command(
    "parts.favourites_import",
    "Import Favourites",
    "Read a favourites file that parts.favourites_export wrote, a plain JSON list of part numbers, or a FormBlocks settings.json, and add its parts to the person's favourites:"
    " a folder joins the folder of the same name or is made, a part that is already a favourite stays where it is, and nothing is removed.",
    params=(Param("path", "string", "The full path of the .json file to read.", True, PATH),),
    kind="setting",
)
def favourites_import(doc, path: str) -> dict:
    target = _json_path(path)
    try:
        if target.stat().st_size > LARGEST:
            raise CommandError("%s is larger than 1 MB, more than a favourites file holds, so it was not read." % target)
        raw = json.loads(target.read_text(encoding="utf-8-sig"))
    except FileNotFoundError:
        raise CommandError("path names no file: %s." % target) from None
    except IsADirectoryError:
        raise CommandError("path names a folder, not a file: %s." % target) from None
    except PermissionError:
        raise CommandError("path cannot be read: permission was refused for %s." % target) from None
    except (OSError, ValueError) as err:
        raise CommandError("%s is not a JSON file FormBlocks can read: %s." % (target.name, err)) from None
    root, folders = read_document(raw)
    held = settings.store()
    changes, counts = merge(held.get(), root, folders)
    try:
        now = held.update(changes)
    except settings.SettingsError as exc:
        raise CommandError("The favourites were not imported: %s" % exc) from None
    root_now, folders_now = tree(now)
    return {"read": str(target), **counts, "parts": len(now["favourite_parts"]), "folders": len(folders_now), "outside_folders": len(root_now)}


@precheck("parts.favourites_import")
def favourites_import_first(doc, path: str) -> None:
    _json_path(path)
