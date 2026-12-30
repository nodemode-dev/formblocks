from __future__ import annotations

import io
import zipfile
import zlib
from pathlib import PurePosixPath

MODELS = (".ldr", ".mpd")
FIRST_NAMES = ("model.ldr", "model.mpd")
ENTRIES_MOST = 5000
LOCKED = 0x1


class ArchiveProblem(ValueError):
    pass


def _order(entry: zipfile.ZipInfo) -> tuple:
    path = PurePosixPath(entry.filename.replace("\\", "/"))
    return path.name.lower() not in FIRST_NAMES, len(path.parts), path.suffix.lower() != ".mpd", -entry.file_size, entry.filename


def model_in(data: bytes, name: str, largest: int) -> tuple[str, bytes, list[str]]:
    """The LDraw model an archive holds: its name inside, its bytes, and what to tell the person. A file named model.ldr
    is taken first, then the one nearest the top, then the largest."""
    try:
        box = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile:
        raise ArchiveProblem("%s is not an archive FormBlocks can read, so it was not opened: its contents are damaged or of another kind." % name) from None
    with box:
        entries = [e for e in box.infolist() if not e.is_dir()]
        if len(entries) > ENTRIES_MOST:
            raise ArchiveProblem("%s holds more than %d files, which is more than a model's archive has, so it was not opened." % (name, ENTRIES_MOST))
        models = sorted((e for e in entries if e.filename.lower().endswith(MODELS)), key=_order)
        if not models:
            raise ArchiveProblem("%s holds no LDraw model: there is no .ldr or .mpd file in it." % name)
        chosen = models[0]
        if chosen.flag_bits & LOCKED:
            raise ArchiveProblem("%s is locked with a password, so the model in it cannot be read. In the program that made it, export the model as LDraw (.ldr or .mpd) and open that file." % name)
        if chosen.file_size > largest:
            raise ArchiveProblem("The model in %s is larger than %d MB, which is more than a model file holds, so it was not opened." % (name, largest // (1024 * 1024)))
        try:
            with box.open(chosen) as inside:
                model = inside.read(largest + 1)
        except (zipfile.BadZipFile, zlib.error, NotImplementedError, EOFError, RuntimeError, OSError):
            raise ArchiveProblem("The model in %s could not be unpacked, so it was not opened: the archive is damaged or packed in a way FormBlocks does not read." % name) from None
        if len(model) > largest:
            raise ArchiveProblem("The model in %s is larger than %d MB, which is more than a model file holds, so it was not opened." % (name, largest // (1024 * 1024)))
        notes = ["Read %s from the archive; Save asks where to keep it as a FormBlocks project." % PurePosixPath(chosen.filename.replace("\\", "/")).name]
        own = sum(e.filename.lower().endswith(".dat") for e in entries)
        if own:
            notes.append("The archive also holds part files of its own (%d). When parts show as marked boxes, unpack it and add them in Preferences, Library, Add Parts." % own)
        return chosen.filename, model, notes
