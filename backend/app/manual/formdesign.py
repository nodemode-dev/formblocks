from __future__ import annotations

import json
import re
from pathlib import Path

from app.manual import formdesign_doc
from app.services import formdesign_link

KIT_BASE = 12.0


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


def _words(text: str) -> str:
    """Text as a FormDesign template takes it: no markers of its own, no long dash and no emoji, which its check refuses."""
    text = text.replace("{", "(").replace("}", ")").replace("<", "(").replace(">", ")").replace("\u2014", "-")
    return re.sub("[\U0001f000-\U0001faff\u2600-\u27bf\ufe0f]", "", text)


def _shapes(item: dict, styles: Styles) -> list[dict]:
    item = {k: v for k, v in item.items() if k != "fd_only"}
    if item.get("kind") == "image":
        item["src"] = item.get("src") or item.get("slot")
    out = []
    for p in formdesign_doc.plain(item):
        if p["kind"] == "image":
            if item.get("slot"):
                out.append({"kind": "image", "rect": p["rect"], "slot": item["slot"], "fit": p["fit"], **({"shape": "ellipse"} if p["round"] else {})})
        elif p["kind"] == "text":
            out.append({"kind": "text", "rect": p["rect"], "style": styles.name(p), "text": _words(p["text"])})
        elif p["kind"] == "line":
            out.append({"kind": "line", "from": p["from"], "to": p["to"], "stroke": {"color": p["stroke"], "weight": p["weight"], **({"type": "dashed"} if p["dash"] else {})}})
        else:
            shape = {"kind": p["kind"], "rect": p["rect"]}
            if p.get("fill"):
                shape["fill"] = p["fill"]
            if p.get("stroke"):
                shape["stroke"] = {"color": p["stroke"], "weight": p["weight"]}
            if p.get("corner"):
                shape["corner"] = p["corner"]
            out.append(shape)
    return out


def template(book: dict, style: dict, title: str) -> dict:
    styles = Styles()
    pages = [{"parent": None, "items": [x for i in page["items"] for x in _shapes(i, styles)]} for page in book["pages"]]
    title = _words(title)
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
    found = formdesign_link.find(setting)
    return found.path if found and (found.core or found.image) else None


def why_not() -> str:
    return formdesign_link.status()["problem"] or formdesign_link.MISSING


def data_dir() -> Path:
    return formdesign_link.data_dir()


def install(tpl: dict) -> Path:
    folder = data_dir() / "Templates" / "FormBlocks"
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / ("%s.json" % tpl["id"])
    target.write_text(json.dumps(tpl, indent=1), encoding="utf-8")
    return target


def make(book: dict, style: dict, title: str, folder: Path, endings: list[str]) -> dict:
    """Writes the laid-out book as manual.fdes, manual.pdf or both in folder, where its pictures are read from."""
    found = formdesign_link.find()
    if found is None:
        raise formdesign_link.LinkProblem(formdesign_link.MISSING)
    return formdesign_doc.write(found, book, style, title, folder, endings)
