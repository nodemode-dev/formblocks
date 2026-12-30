import json

from app.cmd.registry import CommandError, Param, command, precheck
from app.core import settings
from app.doc import files
from app.services import model_info

FORMAT = "formblocks.colours"
VERSION = 1
LARGEST = 1024 * 1024
PATH = 4096


def _json_path(path: str):
    target = files.resolve(path)
    if target.suffix.lower() != ".json":
        raise CommandError("path must end in .json, not %s." % (target.suffix or "no extension"))
    return target


def _codes(raw) -> list[int]:
    if isinstance(raw, dict):
        raw = raw.get("colours", raw.get("favourite_colours"))
    if not isinstance(raw, list):
        raise CommandError("The file holds no colours: it is neither a list of colour numbers nor a colour favourites file FormBlocks wrote.")
    found: list[int] = []
    for entry in raw:
        code = entry.get("code") if isinstance(entry, dict) else entry
        if isinstance(code, bool) or not isinstance(code, int) or code < 0 or code in settings.NOT_SWATCHES or code in found:
            continue
        found.append(code)
    if not found:
        raise CommandError("The file holds no colour number, so nothing was added.")
    return found


@command(
    "colours.favourites_export",
    "Export Favourite Colours",
    "Write the person's favourite colours to a small JSON file, in their order, to keep as a backup or to import on another computer. Each colour's name is written beside its number for whoever reads the file.",
    params=(Param("path", "string", "The full path to write, ending in .json.", True, PATH),),
    kind="file",
)
def favourites_export(doc, path: str) -> dict:
    target = _json_path(path)
    labels = model_info.Labels()
    shown = [{"code": code, "name": labels.colour(code)["colourName"]} for code in settings.store().get()["favourite_colours"]]
    data = (json.dumps({"format": FORMAT, "version": VERSION, "colours": shown}, indent=2, ensure_ascii=False) + "\n").encode("utf-8")
    files.write(target, data)
    return {"written": str(target), "colours": len(shown), "bytes": len(data)}


@precheck("colours.favourites_export")
def favourites_export_first(doc, path: str) -> None:
    _json_path(path)


@command(
    "colours.favourites_import",
    "Import Favourite Colours",
    "Read a file that colours.favourites_export wrote, or a plain JSON list of colour numbers, and add its colours after the person's favourite colours. A colour that is already there stays where it is, and nothing is removed.",
    params=(Param("path", "string", "The full path of the .json file to read.", True, PATH),),
    kind="setting",
)
def favourites_import(doc, path: str) -> dict:
    target = _json_path(path)
    try:
        if target.stat().st_size > LARGEST:
            raise CommandError("%s is larger than 1 MB, more than a colour favourites file holds, so it was not read." % target)
        raw = json.loads(target.read_text(encoding="utf-8-sig"))
    except FileNotFoundError:
        raise CommandError("path names no file: %s." % target) from None
    except (OSError, ValueError, RecursionError):
        raise CommandError("%s could not be read as JSON, so nothing was added." % target.name) from None
    held = settings.store()
    kept = held.get()["favourite_colours"]
    new = [code for code in _codes(raw) if code not in kept]
    already = len(_codes(raw)) - len(new)
    try:
        now = held.update({"favourite_colours": [*kept, *new]})
    except settings.SettingsError as err:
        raise CommandError(str(err)) from None
    return {"added": len(new), "already": already, "favourite_colours": now["favourite_colours"]}


@precheck("colours.favourites_import")
def favourites_import_first(doc, path: str) -> None:
    _json_path(path)
