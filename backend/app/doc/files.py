from __future__ import annotations

import os
from pathlib import Path

from app.ldraw import new_model_file, parse_text, part_model_file, read_header, read_model_file

from . import convert
from .model import Model

KINDS = {".fblk": "fblk", ".ldr": "ldr", ".mpd": "mpd", ".dat": "dat"}
LARGEST = 64 * 1024 * 1024
LIBRARY_FOLDERS = ("parts", "p")


class FileProblem(ValueError):
    pass


def resolve(given: str, field: str = "path") -> Path:
    text = given.strip()
    if not text:
        raise FileProblem("%s is empty; give the file's full path." % field)
    path = Path(os.path.expanduser(text))
    if not path.is_absolute():
        raise FileProblem("%s must be a full path (from / or a drive, or ~), not %s." % (field, text))
    return path


def kind_of(path: Path, field: str = "path", allowed=("fblk", "ldr", "mpd", "dat")) -> str:
    kind = KINDS.get(path.suffix.lower())
    if kind not in allowed:
        raise FileProblem("%s must end in %s, not %s." % (field, ", ".join("." + k for k in allowed), path.suffix or "no extension"))
    return kind


def library_name(path: Path) -> str | None:
    parts = path.parts
    for index in range(len(parts) - 2, -1, -1):
        if parts[index].lower() in LIBRARY_FOLDERS and (Path(*parts[:index]) / "LDConfig.ldr").is_file():
            return "\\".join(parts[index + 1 :])
    return None


def _read_bytes(path: Path, field: str) -> bytes:
    try:
        if path.stat().st_size > LARGEST:
            raise FileProblem("%s is larger than %d MB, which is more than a model file holds." % (field, LARGEST // (1024 * 1024)))
        return path.read_bytes()
    except FileNotFoundError:
        raise FileProblem("%s names no file: %s." % (field, path))
    except IsADirectoryError:
        raise FileProblem("%s names a folder, not a file: %s." % (field, path))
    except PermissionError:
        raise FileProblem("%s cannot be read: permission was refused for %s." % (field, path))
    except OSError as err:
        raise FileProblem("%s could not be read: %s." % (field, err.strerror or err))


def read(path: Path, field: str = "path") -> tuple[Model, dict]:
    kind = kind_of(path, field)
    data = _read_bytes(path, field)
    if kind == "dat":
        header = read_header(parse_text(data))
        inside = library_name(path)
        if header.is_part or inside is not None:
            source = part_model_file(inside or path.name, header.description)
            model, info = convert.from_model_file(source, path.stem + ".ldr")
            info["part"] = inside or path.name
            return model, info
    model, info = convert.from_model_file(read_model_file(data), path.stem + ".ldr" if kind == "fblk" else path.name)
    if model.meta["main"] is None:
        raise FileProblem("%s holds no model: there is no LDraw model in %s." % (field, path.name))
    return model, info


def blank() -> Model:
    model, _ = convert.from_model_file(new_model_file())
    return model


def write(path: Path, data: bytes, field: str = "path") -> None:
    part = path.with_name(".%s.part-%d" % (path.name, os.getpid()))
    try:
        if not path.parent.is_dir():
            raise FileProblem("%s is in a folder that does not exist: %s." % (field, path.parent))
        part.write_bytes(data)
        os.replace(part, path)
    except FileProblem:
        raise
    except OSError as err:
        try:
            part.unlink()
        except OSError:
            pass
        raise FileProblem("%s could not be written, so the file was not changed: %s." % (field, err.strerror or err))
