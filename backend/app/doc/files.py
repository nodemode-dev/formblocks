from __future__ import annotations

import os
import re
from pathlib import Path

from app.ldraw import ModelFile, Submodel, new_model_file, normalise_name, parse_text, part_model_file, read_header, read_model_file
from app.library.resolve import DirectoryCache, is_absolute, split_reference

from . import archive, convert
from .model import Model

KINDS = {".fblk": "fblk", ".ldr": "ldr", ".mpd": "mpd", ".dat": "dat", ".io": "archive", ".zip": "archive"}
WRITTEN = {kind: ending for ending, kind in KINDS.items()} | {"archive": ".io, .zip"}
READ = ("fblk", "ldr", "mpd", "dat", "archive")
LARGEST = 64 * 1024 * 1024
MOST_PLACEMENTS = 25000
PART_LINE = re.compile(rb"^[ \t]*1[ \t]", re.M)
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


def kind_of(path: Path, field: str = "path", allowed=READ) -> str:
    kind = KINDS.get(path.suffix.lower())
    if kind not in allowed:
        raise FileProblem("%s must end in %s, not %s." % (field, ", ".join(WRITTEN[k] for k in allowed), path.suffix or "no extension"))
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
            raise FileProblem("%s is larger than %d MB, which is more than a model file holds, so it was not opened: open a smaller model." % (field, LARGEST // (1024 * 1024)))
        return path.read_bytes()
    except FileNotFoundError:
        raise FileProblem("%s names no file: %s. It may have been moved or deleted; choose it again where it is now." % (field, path))
    except IsADirectoryError:
        raise FileProblem("%s names a folder, not a file: %s." % (field, path))
    except PermissionError:
        raise FileProblem("%s cannot be read: permission was refused for %s. Copy it somewhere you can read, or ask its owner to let you read it." % (field, path))
    except OSError as err:
        raise FileProblem("%s could not be read: %s." % (field, err.strerror or err))


def _not_too_many(count: int, name: str, field: str) -> None:
    if count > MOST_PLACEMENTS:
        raise FileProblem("%s holds %s part lines, more than the %s that open quickly (%s): opening it may take minutes and much of this computer's memory, and the view may be slow. It was not opened yet; open it again with large true to open it anyway." % (field, f"{count:,}", f"{MOST_PLACEMENTS:,}", name))


def read(path: Path, field: str = "path", large: bool = True) -> tuple[Model, dict]:
    kind = kind_of(path, field)
    data = _read_bytes(path, field)
    unpacked: list[str] = []
    if kind == "archive":
        try:
            _, data, unpacked = archive.model_in(data, path.name, LARGEST)
        except archive.ArchiveProblem as err:
            raise FileProblem(str(err)) from None
    if not large:
        _not_too_many(len(PART_LINE.findall(data)), path.name, field)
    if kind == "dat":
        header = read_header(parse_text(data))
        inside = library_name(path)
        if header.is_part or inside is not None:
            source = part_model_file(inside or path.name, header.description)
            model, info = convert.from_model_file(source, path.stem + ".ldr")
            info["part"] = inside or path.name
            return model, info
    source = read_model_file(data)
    brought, unread = _bring_in(source, path, data, field, large) if kind in ("ldr", "mpd") else ([], [])
    model, info = convert.from_model_file(source, path.stem + ".ldr" if kind in ("fblk", "archive") else path.name)
    if model.meta["main"] is None:
        raise FileProblem("%s holds no model: there is no LDraw model in %s." % (field, path.name))
    info["issues"] += unpacked
    if brought:
        info["issues"].insert(0, "Brought in from beside the model: %s." % ", ".join(brought))
    info["issues"] += unread
    return model, info


def _bring_in(source: ModelFile, path: Path, data: bytes, field: str, large: bool) -> tuple[list[str], list[str]]:
    main = source.main
    if main is None:
        return [], []
    folder = path.parent.resolve()
    cache = DirectoryCache()
    seen = {normalise_name(p.name) for p in source.parts if p.name is not None} | {normalise_name(path.name)}
    waiting = list(source.submodels)
    total, lines = len(data), len(PART_LINE.findall(data))
    brought: list[str] = []
    unread: list[str] = []
    while waiting:
        for _, _, ref in waiting.pop(0).block.placements():
            key = normalise_name(ref.name)
            if key in seen or not key.endswith((".ldr", ".mpd")):
                continue
            seen.add(key)
            names = split_reference(ref.name)
            if is_absolute(ref.name) or ".." in names:
                continue
            found = cache.find(folder, names)
            # A link must not lead the read out of the model's folder.
            if found is None or not found.resolve().is_relative_to(folder):
                continue
            try:
                extra = _read_bytes(found, ref.name)
            except FileProblem as err:
                unread.append(str(err))
                continue
            total += len(extra)
            lines += len(PART_LINE.findall(extra))
            if total > LARGEST:
                raise FileProblem("%s and the files it uses are larger than %d MB together, which is more than a model holds, so it was not opened." % (field, LARGEST // (1024 * 1024)))
            other = read_model_file(extra)
            if other.main is None:
                continue
            if source.main.name is None:
                source.main.name = path.name
            other.main.name = ref.name
            added = [other.main]
            for part in other.parts:
                if part is not other.main and part.name is not None and normalise_name(part.name) not in seen:
                    seen.add(normalise_name(part.name))
                    added.append(part)
            source.parts += added
            source.issues += other.issues
            source.was_mpd = True
            waiting += [p for p in added if isinstance(p, Submodel)]
            brought.append(ref.name)
    if not large:
        _not_too_many(lines, "%s with the files it uses" % path.name, field)
    return brought, unread


def blank() -> Model:
    model, _ = convert.from_model_file(new_model_file())
    return model


def write(path: Path, data: bytes, field: str = "path") -> None:
    part = path.with_name(".%s.part-%d" % (path.name, os.getpid()))
    try:
        if not path.parent.is_dir():
            raise FileProblem("%s is in a folder that does not exist: %s. Nothing was written; use Save As to choose a folder that exists." % (field, path.parent))
        part.write_bytes(data)
        os.replace(part, path)
    except FileProblem:
        raise
    except OSError as err:
        try:
            part.unlink()
        except OSError:
            pass
        raise FileProblem("%s could not be written, so the file was not changed: %s. The model is still open with its changes; use Save As to choose a folder you can write to." % (field, err.strerror or err))
