from __future__ import annotations

import json
import os
import time
from pathlib import Path

NAME = "recent.json"
LIMIT = 10


def _file(folder: Path) -> Path:
    return folder / NAME


def read(folder: Path) -> list[dict]:
    try:
        data = json.loads(_file(folder).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    rows = data.get("files") if isinstance(data, dict) else None
    if not isinstance(rows, list):
        return []
    return [r for r in rows if isinstance(r, dict) and isinstance(r.get("path"), str)][:LIMIT]


def remember(folder: Path, path: str, kind: str | None) -> None:
    rows = [r for r in read(folder) if r["path"] != path]
    rows.insert(0, {"path": path, "kind": kind, "time": int(time.time())})
    target = _file(folder)
    part = target.with_name(target.name + ".part-%d" % os.getpid())
    try:
        folder.mkdir(parents=True, exist_ok=True)
        part.write_text(json.dumps({"files": rows[:LIMIT]}, ensure_ascii=False) + "\n", encoding="utf-8")
        os.replace(part, target)
    except OSError:
        pass


def listing(folder: Path) -> list[dict]:
    return [r | {"exists": Path(r["path"]).is_file()} for r in read(folder)]
