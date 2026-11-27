from __future__ import annotations

import os
import re
import shutil
from pathlib import Path

BATCH = (".cmd", ".bat")
NEVER = frozenset('"%^!\r\n\x00')
SPACED_ONLY = frozenset("&|<>()")
SCRIPT_ENDINGS = (".js", ".cjs", ".mjs")
PROGRAM_ENDINGS = (".exe", ".com")
TARGET = re.compile(r'"(%~?dp0%?[^"]*)"')


def is_batch(path: str) -> bool:
    return str(path).lower().endswith(BATCH)


def shim_target(path: str) -> Path | None:
    try:
        text = Path(path).read_text(encoding="utf-8", errors="replace")
    except OSError:
        return None
    found = None
    for line in text.splitlines():
        if "%*" in line:
            hits = TARGET.findall(line.split("%*", 1)[0])
            if hits:
                found = hits[-1]
    if not found:
        return None
    rest = re.sub(r"^%~?dp0%?", "", found).lstrip("\\/")
    target = Path(os.path.normpath(Path(path).parent / rest.replace("\\", os.sep)))
    if not target.is_file() or not target.name.lower().endswith(SCRIPT_ENDINGS + PROGRAM_ENDINGS):
        return None
    return target


def needs_interpreter(path: str) -> bool:
    return is_batch(path) and shim_target(path) is None


def interpreter_safe(word: str) -> bool:
    if NEVER & set(word):
        return False
    return " " in word or "\t" in word or not (SPACED_ONLY & set(word))


def argv(path: str, words: list[str], env: dict | None = None) -> list[str]:
    if not is_batch(path):
        return [path, *words]
    target = shim_target(path)
    if target is not None and target.name.lower().endswith(PROGRAM_ENDINGS):
        return [str(target), *words]
    if target is not None:
        beside = Path(path).parent / "node.exe"
        node = str(beside) if beside.is_file() else shutil.which("node", path=(env or os.environ).get("PATH"))
        if node:
            return [node, str(target), *words]
    bad = next((w for w in words if not interpreter_safe(w)), None)
    if bad is not None:
        raise ValueError(f"{Path(path).name} is a batch file the Windows command interpreter must run, and it would act on a character in one of the words for it, so it was not started.")
    return [(env or os.environ).get("COMSPEC") or "cmd.exe", "/d", "/v:off", "/c", "call", path, *words]
