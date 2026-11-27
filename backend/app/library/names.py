from __future__ import annotations

import re

_SEPARATORS = re.compile(r"[\\/]+")
_DRIVE = re.compile(r"^[A-Za-z]:[\\/]")


def _clean(reference: str) -> str:
    return reference.strip().strip('"').strip()


def is_absolute(reference: str) -> bool:
    text = _clean(reference)
    return text.startswith(("/", "\\")) or bool(_DRIVE.match(text))


def normalise_reference(reference: str) -> str:
    text = _SEPARATORS.sub("/", _clean(reference)).lower()
    return text if is_absolute(reference) else text.lstrip("/")


def split_reference(reference: str) -> list[str]:
    return [part for part in normalise_reference(reference).split("/") if part and part != "."]


def part_number(file_name: str) -> str:
    parts = split_reference(file_name)
    name = parts[-1] if parts else ""
    return name[:-4] if name.endswith(".dat") else name


def file_name_of(number: str) -> str:
    number = number.strip().lower()
    return number if number.endswith((".dat", ".ldr", ".mpd")) else number + ".dat"
