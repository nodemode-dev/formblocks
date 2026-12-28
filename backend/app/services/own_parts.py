import io
import os
import shutil
import threading
import zipfile
import zlib
from pathlib import Path, PurePosixPath

from app.core import config
from app.library.headers import decode, parse_header
from app.library.locate import own_folder

MAX_FILE = 16 * 1024 * 1024
MAX_FILES = 20_000
MAX_TOTAL = 512 * 1024 * 1024
ENDINGS = (".dat", ".ldr")
_LOCK = threading.Lock()


class ImportError_(ValueError):
    pass


def folder() -> Path:
    return own_folder(config.library_dir())


def _safe_name(name: str) -> str:
    base = PurePosixPath(name.replace("\\", "/")).name.strip()
    if not base or base.startswith(".") or not base.lower().endswith(ENDINGS):
        raise ImportError_(f"{name or 'A file'} is not an LDraw part: FormBlocks takes .dat and .ldr files, or a .zip of them.")
    return base.lower()[:-4] + ".dat" if base.lower().endswith(".ldr") else base.lower()


def _place(name: str, data: bytes, given: str = "") -> PurePosixPath:
    header = parse_header(decode(data[:65536]))
    org = header.org_type.lower().removeprefix("unofficial_")
    named = (header.name or "").replace("\\", "/").strip().lower()
    inside = given.replace("\\", "/").lower().split("/")
    if org == "subpart" or named.startswith("s/") or (len(inside) >= 2 and inside[-2] == "s" and "parts" in inside):
        return PurePosixPath("parts", "s", name)
    if org.endswith("primitive") or "p" in inside[:-1]:
        if org == "8_primitive" or named.startswith("8/") or (len(inside) >= 2 and inside[-2] == "8"):
            return PurePosixPath("p", "8", name)
        if org == "48_primitive" or named.startswith("48/") or (len(inside) >= 2 and inside[-2] == "48"):
            return PurePosixPath("p", "48", name)
        return PurePosixPath("p", name)
    return PurePosixPath("parts", name)


def _write(where: PurePosixPath, data: bytes) -> None:
    target = folder().joinpath(*where.parts)
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.with_suffix(target.suffix + ".part")
    tmp.write_bytes(data)
    os.replace(tmp, target)


def _from_zip(data: bytes) -> list[tuple[str, str, bytes]]:
    try:
        archive = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile as exc:
        raise ImportError_(f"The zip cannot be read: {exc}.") from exc
    found: list[tuple[str, str, bytes]] = []
    total = 0
    with archive:
        for info in archive.infolist():
            if info.is_dir() or not info.filename.lower().endswith(ENDINGS):
                continue
            if info.file_size > MAX_FILE:
                continue
            total += info.file_size
            if total > MAX_TOTAL or len(found) >= MAX_FILES:
                raise ImportError_("The zip holds more parts than FormBlocks takes at once (20,000 files or 512 MB).")
            try:
                content = archive.read(info)
            except (zipfile.BadZipFile, zlib.error, RuntimeError, NotImplementedError, EOFError) as exc:
                raise ImportError_(f"{info.filename} in the zip cannot be read (the zip is damaged or has a password), so no part was added.") from exc
            found.append((info.filename, PurePosixPath(info.filename.replace("\\", "/")).name, content))
    return found


def add(files: list[tuple[str, bytes]]) -> dict:
    """Files the person picked: .dat and .ldr parts, or .zip archives of them, kept in the my-parts folder beside the
    library, each in parts, parts/s, p, p/8 or p/48 as its header or its place in the zip says."""
    _not_moving()
    items: list[tuple[str, str, bytes]] = []
    for name, data in files:
        if name.lower().endswith(".zip"):
            items.extend(_from_zip(data))
        else:
            if len(data) > MAX_FILE:
                raise ImportError_(f"{name} is larger than 16 MB, which is not a part.")
            items.append((name, name, data))
    if not items:
        raise ImportError_("No .dat or .ldr part was found in what you picked.")
    placed: list[str] = []
    with _LOCK:
        for given, name, data in items:
            where = _place(_safe_name(name), data, given)
            _write(where, data)
            placed.append(str(where))
    _forget()
    return {"added": len(placed), "files": placed, **status()}


def status() -> dict:
    root = folder()
    counts = {"parts": 0, "subparts": 0, "primitives": 0}
    for key, sub in (("parts", ("parts",)), ("subparts", ("parts", "s")), ("primitives", ("p",))):
        here = root.joinpath(*sub)
        try:
            counts[key] = sum(1 for e in os.scandir(here) if e.is_file() and e.name.lower().endswith(".dat"))
        except OSError:
            counts[key] = 0
    return {"folder": str(root), **counts}


def _not_moving() -> None:
    from app.services import library_place

    if library_place.busy():
        raise ImportError_("The library is being copied to its new place; add or remove parts when that is done.")


def remove() -> dict:
    _not_moving()
    with _LOCK:
        shutil.rmtree(folder(), ignore_errors=True)
    _forget()
    return status()


def _forget() -> None:
    from app.services import library_host

    library_host.service().own_changed()
