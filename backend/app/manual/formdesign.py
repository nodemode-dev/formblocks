from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
from pathlib import Path

KIT_BASE = 12.0
TIMEOUT_SECONDS = 600
ENV = "FORMBLOCKS_FORMDESIGN"


def _slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:40] or "model"


def template_id(style: dict, title: str) -> str:
    return "formblocks-manual-%s-%s" % (style["id"], _slug(title))


class Styles:
    def __init__(self) -> None:
        self.names: dict[tuple, str] = {}
        self.paragraph: dict[str, dict] = {}

    def name(self, item: dict) -> str:
        key = (item["role"], item["size"], item["color"], item["font"], item["bold"], item["align"], bool(item.get("caps")))
        found = self.names.get(key)
        if found is None:
            found = "FormBlocks %s %d" % (item["role"].title(), len(self.names) + 1)
            self.names[key] = found
            self.paragraph[found] = {
                "basedOn": "Body No Indent",
                "font": item["font"],
                "fontStyle": "bold" if item["bold"] else "regular",
                "size": round(item["size"] / KIT_BASE, 4),
                "leading": 1.2,
                "color": item["color"],
                "align": item["align"],
                "caps": bool(item.get("caps")),
                "spaceBefore": 0,
                "spaceAfter": 0,
                "firstLineIndent": 0,
                "hyphenate": False,
            }
        return found


def _item(item: dict, styles: Styles) -> dict | None:
    kind = item["kind"]
    if item.get("html_only"):
        return None
    if kind in ("rect", "ellipse"):
        out = {"kind": kind, "rect": item["rect"]}
        fill = item.get("hex") or item.get("fill")
        if fill:
            out["fill"] = fill
        if item.get("stroke"):
            out["stroke"] = {"color": item["stroke"], "weight": item.get("weight", 1.0)}
        if item.get("corner"):
            out["corner"] = item["corner"]
        return out
    if kind == "line":
        return {"kind": "line", "from": item["from"], "to": item["to"], "stroke": {"color": item["stroke"], "weight": item["weight"]}}
    if kind == "image":
        if not item.get("slot"):
            return None
        return {"kind": "image", "rect": item["rect"], "slot": item["slot"], "fit": "fit"}
    if kind == "text":
        return {"kind": "text", "rect": item["rect"], "style": styles.name(item), "text": item["text"].replace("{", "(").replace("}", ")").replace("<", "(").replace(">", ")")}
    return None


def template(book: dict, style: dict, title: str) -> dict:
    styles = Styles()
    pages = [{"parent": None, "items": [x for x in (_item(i, styles) for i in page["items"]) if x is not None]} for page in book["pages"]]
    return {
        "id": template_id(style, title),
        "name": "%s, %s building manual" % (title, style["name"]),
        "category": "book",
        "kinds": ["book"],
        "tags": ["formblocks", "instructions", "manual", style["id"]],
        "tone": style["tone"],
        "description": "Step by step building instructions for %s in the FormBlocks %s style, made by FormBlocks." % (title, style["name"]),
        "medium": "print",
        "theme": style["theme"],
        "kit": "display",
        "scale": 1.0,
        "palette": dict(style["palette"]),
        "fonts": {"display": [style["display"][0], "Bold"], "text": [style["text"][0], "Regular"]},
        "styles": {"paragraph": styles.paragraph, "character": {}},
        "page": {"size": list(book["size"]), "unit": "pt", "facing": False, "margins": book["margin"], "columns": 1, "gutter": 12, "bleed": 0},
        "pages": pages,
    }


def launcher(setting: str | None) -> Path | None:
    for given in (setting, os.environ.get(ENV)):
        if given:
            path = Path(given).expanduser()
            if path.is_dir():
                path = path / ("formdesign.bat" if os.name == "nt" else "formdesign")
            if path.is_file():
                return path
    found = shutil.which("formdesign")
    return Path(found) if found else None


def data_dir() -> Path:
    raw = os.environ.get("FORMDESIGN_DATA_DIR", "").strip()
    return Path(raw).expanduser() if raw else Path.home() / "FormDesign"


def install(tpl: dict) -> Path:
    folder = data_dir() / "Templates" / "FormBlocks"
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / ("%s.json" % tpl["id"])
    target.write_text(json.dumps(tpl, indent=1), encoding="utf-8")
    return target


def make(tool: Path, tpl: dict, pictures: list[Path], title: str, outs: list[Path]) -> dict:
    command = [str(tool), "make", *[str(p) for p in pictures], "--template", tpl["id"], "--title", title, "--no-placeholders", "--json"]
    for out in outs:
        command += ["--out", str(out)]
    done = subprocess.run(command, capture_output=True, text=True, timeout=TIMEOUT_SECONDS, cwd=str(tool.parent))
    text = done.stdout.strip()
    start = text.find("{")
    try:
        answer = json.loads(text[start:]) if start >= 0 else {}
    except ValueError:
        answer = {}
    if done.returncode != 0 or not answer.get("saved"):
        last = (done.stderr.strip() or text or "no answer").splitlines()[-1][:400]
        raise RuntimeError("FormDesign did not lay the manual out: %s" % last)
    return answer
