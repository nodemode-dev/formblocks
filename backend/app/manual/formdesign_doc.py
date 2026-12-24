"""A laid-out manual made into an editable FormDesign document, command by command, by FormDesign's own layout core."""
from __future__ import annotations

import hashlib
import io
import json
import os
import re
import time
import zipfile
from pathlib import Path

from app.core import config
from app.services import formdesign_link as link

MIME = "application/vnd.formdesign+zip"
MADE = "formdesign-made.json"
MADE_MAX = 2000
SWATCHES = {"ink": "Ink", "paper": "Paper Color", "accent": "Accent", "accent2": "Accent 2", "muted": "Muted", "tint": "Tint", "dark": "Dark", "light": "Light"}
LAYERS = ("Background", "Pictures", "Parts", "Details", "Text")
BACK, PICTURES, PARTS, DETAILS, TEXT = range(5)
PAGE_NUMBER = "\ue000"
COVER = {"title": "Cover Title", "sub": "Cover Subtitle", "folio": "Cover Credit"}
ROLES = {"title": "Page Title", "sub": "Page Subtitle", "number": "Step Number", "callout": "Parts Text", "folio": "Page Footer", "note": "Note", "label": "Detail Label", "count": "Parts Count"}
LINES = ("line", "leader", "arrow", "guide", "connector")
ROUNDS = ("ellipse", "ring", "circle")
DETAIL_KINDS = ("ring", "leader", "arrow", "guide", "connector", "circle", "note")
HAIR = 0.001
RIM = 1.7
SHRINK = (0.94, 0.88, 0.82, 0.76, 0.7, 0.62, 0.55)


def _pair(value) -> list | None:
    return [float(value[0]), float(value[1])] if isinstance(value, (list, tuple)) and len(value) >= 2 else None


def _round(item: dict) -> bool:
    return bool(item.get("round")) or item.get("clip") == "round" or item.get("shape") in ("round", "circle", "ellipse")


def plain(item: dict) -> list[dict]:
    """One item of a laid-out page as the shapes FormDesign knows; a kind this version has not met gives what can be read from it."""
    kind = str(item.get("kind") or "none")
    if kind in ("none", "padding") or item.get("fd_only"):
        return []
    if isinstance(item.get("items"), list):
        return [p for x in item["items"] if isinstance(x, dict) for p in plain(x)]
    detail = kind in DETAIL_KINDS or item.get("role") in ("detail", "note", "leader", "label")
    ends = [_pair(item.get("from")), _pair(item.get("to"))]
    points = [p for p in (_pair(v) for v in item.get("points") or []) if p]
    if len(points) < 2 and all(ends):
        points = ends
    if len(points) >= 2:
        out = []
        weight = float(item.get("weight") or 1.0)
        halo = item.get("halo")
        for n, (a, b) in enumerate(zip(points, points[1:])):
            last = n == len(points) - 2
            head = "triangle" if last and (kind == "arrow" or item.get("arrow") or item.get("head")) else None
            line = {"kind": "line", "from": a, "to": b, "stroke": item.get("stroke") or item.get("color") or "ink", "weight": weight, "dash": item.get("dash") or kind == "guide", "head": head, "detail": detail or bool(head)}
            if isinstance(halo, str):
                out.append(line | {"stroke": halo, "weight": weight + 2 * float(item.get("halo_width") or 1.5), "dash": None, "head": None})
                if head:
                    out.append(line | {"stroke": halo, "weight": weight * RIM, "dash": None})
            out.append(line)
        return out
    rect = item.get("rect")
    if not (isinstance(rect, (list, tuple)) and len(rect) == 4):
        return []
    rect = [float(v) for v in rect]
    if rect[2] <= 0 or rect[3] <= 0:
        return []
    base = {"rect": rect, "detail": detail, "rotate": item.get("rotate"), "opacity": item.get("opacity")}
    fill = item.get("hex") or item.get("fill")
    box = {"kind": "ellipse" if kind in ROUNDS or _round(item) else "rect", "fill": fill, "stroke": item.get("stroke"), "weight": float(item.get("weight") or 1.0), "corner": float(item.get("corner") or 0)} | base
    out = []
    if item.get("src") or kind == "image":
        if item.get("src"):
            out.append({"kind": "image", "src": str(item["src"]), "round": _round(item), "slot": item.get("slot"), "corner": box["corner"],
                        "fit": "fill" if item.get("fit") in ("fill", "cover") else "fit", "stroke": item.get("stroke"), "weight": box["weight"]} | base)
        return out
    if isinstance(item.get("text"), str) and item["text"]:
        if fill or (item.get("stroke") and kind != "text"):
            out.append(box)
        pad = float(item.get("padding") or 0)
        x, y, w, h = rect
        room = [x + pad, y + pad, max(1.0, w - 2 * pad), max(1.0, h - 2 * pad)]
        role = str(item.get("role") or ("note" if kind == "note" else "text"))
        out.append({"kind": "text", "text": item["text"], "role": role, "size": float(item.get("size") or 10), "color": item.get("color") or "ink", "font": item.get("font") or "text",
                    "bold": bool(item.get("bold")), "align": item.get("align") or "left", "caps": bool(item.get("caps")), "wrap": bool(item.get("wrap")) or kind == "note" or role == "note",
                    "valign": item.get("valign")} | base | {"rect": room})
        return out
    if fill or item.get("stroke"):
        out.append(box)
    return out


def _known(item: dict) -> bool:
    return bool(plain(item)) or bool(item.get("fd_only")) or str(item.get("kind") or "none") in ("none", "padding", "image", "text", "rect", "ellipse")


def _box(p: dict) -> tuple:
    if p["kind"] == "line":
        (a, b), (c, d) = p["from"], p["to"]
        m = p["weight"] / 2
        return min(a, c) - m, min(b, d) - m, max(a, c) + m, max(b, d) + m
    x, y, w, h = p["rect"]
    return x, y, x + w, y + h


def _inside(a: tuple, b: tuple) -> bool:
    return a[0] >= b[0] - 1 and a[1] >= b[1] - 1 and a[2] <= b[2] + 1 and a[3] <= b[3] + 1


def _meet(a: tuple, b: tuple) -> bool:
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]


def _small(p: dict) -> bool:
    return p["kind"] == "image" and "/parts/" in "/" + p["src"].replace("\\", "/")


def _layer(p: dict) -> int:
    if p.get("detail"):
        return DETAILS
    if p["kind"] == "text":
        return PARTS if p["role"] in ("callout", "count") else TEXT
    if p["kind"] == "image":
        return PARTS if _small(p) else PICTURES
    return PARTS if p["kind"] in ("rect", "ellipse") and (p.get("fill") or p.get("stroke")) else BACK


def _gather(shapes: list[dict], area: float) -> list[tuple[int, ...]]:
    """The boxes a person moves as one: a panel and everything drawn in it after it."""
    groups, taken = [], set()
    boxes = [_box(p) for p in shapes]
    for i, p in enumerate(shapes):
        if p["kind"] != "rect" or i in taken:
            continue
        x0, y0, x1, y1 = boxes[i]
        if (x1 - x0) * (y1 - y0) > area * 0.5:
            continue
        held = [j for j in range(i + 1, len(shapes)) if j not in taken and _inside(boxes[j], boxes[i])]
        if not held or (len(held) > 1 and any(shapes[j]["kind"] == "text" and shapes[j]["role"] in ("title", "folio") for j in held)):
            continue
        groups.append((i, *held))
        taken.update((i, *held))
    return groups


def _place(shapes: list[dict], groups: list[tuple[int, ...]]) -> list[int]:
    """A layer for each shape, raised where a lower layer would hide a shape that is drawn over another."""
    layers = [_layer(p) for p in shapes]
    for g in groups:
        top = TEXT if any(shapes[i]["kind"] == "text" and shapes[i]["role"] == "number" for i in g) else DETAILS if all(shapes[i].get("detail") for i in g) else PARTS
        for i in g:
            layers[i] = top
    boxes = [_box(p) for p in shapes]
    home = {i: g for g in groups for i in g}
    for j in range(len(shapes)):
        low = max((layers[i] for i in range(j) if layers[i] > layers[j] and _meet(boxes[i], boxes[j])), default=None)
        if low is not None:
            for i in home.get(j, (j,)):
                layers[i] = max(layers[i], low)
    return layers


def _title_of(p: dict) -> str:
    stem = Path(p["src"]).stem
    found = re.match(r"^(\d+)-(.+)$", stem)
    if _small(p):
        return "Part %s" % re.sub(r"-\d+$", "", stem)
    if not found:
        return stem.replace("-", " ").capitalize()
    number, what = int(found[1]), found[2]
    if what == "cover":
        return "Cover picture"
    if what.startswith("final"):
        return "Finished model, %s" % what[6:].replace("-", " ")
    return {"step": "Step %d picture", "sub": "Step %d sub-assembly", "inset": "Step %d sub-assembly"}.get(what, "Step %%d %s" % what.replace("-", " ").replace("%", "")) % number


class Paper:
    """The document's named swatches and paragraph styles, made as they are first used."""

    def __init__(self, core: link.Core, style: dict) -> None:
        self.core, self.style = core, style
        self.families = {str(f).lower() for f in core.call("fonts.families")[0]}
        self.colours: dict[str, str] = {}
        self.names: dict[tuple, str] = {}
        self.per_role: dict[str, int] = {}
        self.missing: list[str] = []
        self.lost: set[str] = set()
        self.faces: dict[tuple, str] = {}
        for role, name in SWATCHES.items():
            if role in style["palette"]:
                core.run("swatch.create", {"name": name, "color": style["palette"][role]})
                self.colours[role] = name
        for base, face in (("Manual Text", "text"), ("Manual Heading", "display")):
            core.run("style.paragraph.create", {"name": base, "para": {"align": "left", "hyphenate": False},
                                                "chars": {"fontFamily": style[face][0], "fontStyle": self.weight(face, False), "size": 10, "leading": {"kind": "points", "value": 12}, "fill": self.colour("ink")}})

    def colour(self, value: str | None) -> str:
        if not value or value in ("none", "transparent"):
            return "[None]"
        if value in self.colours:
            return self.colours[value]
        text = value.lower()
        if not re.match(r"^#[0-9a-f]{6}$", text):
            return self.colours.get("ink", "Black")
        same = next((self.colours[r] for r in SWATCHES if r in self.colours and self.style["palette"][r].lower() == text), None)
        name = same or ("Highlight" if text == str(self.style.get("highlight", "")).lower() else "Colour %s" % text[1:].upper())
        if same is None:
            self.core.run("swatch.create", {"name": name, "color": text})
        self.colours[value] = name
        return name

    def weight(self, face: str, bold: bool) -> str:
        family = self.style[face][0]
        if (face, bold) not in self.faces:
            styles = []
            if family.lower() in self.families:
                styles = [str(s) for s in self.core.call("fonts.styles", {"family": family})[0]]
            elif family not in self.missing:
                self.missing.append(family)
            wanted = ("Bold", "SemiBold", "Semibold", "Black", "Medium") if bold else ("Regular", "Book", "Roman")
            self.faces[(face, bold)] = next((w for w in wanted if w in styles), "Bold" if bold and not styles else "Regular")
        return self.faces[(face, bold)]

    def paragraph(self, p: dict) -> str:
        face = "display" if p["font"] == "display" else "text"
        label = "Page Number" if p["text"] == PAGE_NUMBER else (COVER if p.get("cover") else ROLES).get(p["role"]) or ROLES.get(p["role"], "Manual %s" % p["role"].capitalize() if p["role"] != "text" else "Body")
        key = (label, round(p["size"], 1), p["color"], face, p["bold"], p["align"], p["caps"])
        if key not in self.names:
            self.per_role[label] = self.per_role.get(label, 0) + 1
            name = label if self.per_role[label] == 1 else "%s %d" % (label, self.per_role[label])
            size = round(p["size"], 2)
            chars = {"size": size, "leading": {"kind": "points", "value": round(size * 1.2, 2)}, "fill": self.colour(p["color"]), "fontStyle": self.weight(face, p["bold"])}
            if p["caps"]:
                chars |= {"capitalization": "allCaps", "tracking": 60}
            self.core.run("style.paragraph.create", {"name": name, "basedOn": "Manual Heading" if face == "display" else "Manual Text", "para": {"align": p["align"]}, "chars": chars})
            self.names[key] = name
        return self.names[key]


class Page:
    def __init__(self, paper: Paper, layers: list[int], folder: Path, home) -> None:
        self.paper, self.layers, self.folder, self.home = paper, layers, folder, home
        self.commands: list[dict] = []
        self.on = -1

    def add(self, command: str, params: dict) -> str:
        self.commands.append({"command": command, "params": params})
        return "$%d.id" % (len(self.commands) - 1)

    def layer(self, n: int) -> None:
        if n != self.on:
            self.add("layer.activate", {"id": self.layers[n]})
            self.on = n

    def outline(self, p: dict, ids: list) -> None:
        if p.get("stroke") and p.get("weight"):
            self.add("object.stroke", {"swatch": self.paper.colour(p["stroke"]), "weight": p["weight"], "align": "inside", "ids": ids})
        else:
            self.add("object.stroke", {"swatch": "[None]", "ids": ids})

    def shape(self, p: dict, title: str) -> str | None:
        if p["kind"] == "line":
            (ax, ay), (bx, by) = p["from"], p["to"]
            if isinstance(self.home, dict):
                bx, by = bx + (HAIR if ax == bx else 0), by + (HAIR if ay == by else 0)
            made = self.add("line.create", {"spread": self.home, "a": [ax, ay], "b": [bx, by], "weight": p["weight"]})
            look = {"swatch": self.paper.colour(p["stroke"]), "weight": p["weight"], "ids": [made]}
            if p.get("dash"):
                w = max(p["weight"], 0.5)
                look["type"] = {"kind": "dashed", "pattern": [float(v) for v in p["dash"]] if isinstance(p["dash"], (list, tuple)) else [w * 3, w * 2]}
            if p.get("head"):
                look["end"] = p["head"]
            self.add("object.stroke", look)
            return made
        x, y, w, h = p["rect"]
        rect = [round(x, 3), round(y, 3), round(x + w, 3), round(y + h, 3)]
        ids: list = []
        if p["kind"] == "image":
            path = (self.folder / p["src"]).resolve()
            if not path.is_file():
                self.paper.lost.add(p["src"])
                return None
            made = self.add("frame.create", {"spread": self.home, "rect": rect, "content": "graphic", **({"shape": "ellipse"} if p["round"] else {})})
            ids = [made]
            mode = "fillProportionally" if p["fit"] == "fill" else "fitProportionally"
            self.add("object.fittingOptions", {"autoFit": True, "fitting": mode, "align": 4, "ids": ids})
            self.add("file.place", {"path": str(path), "frame": made})
            self.add("object.fit", {"mode": mode, "ids": ids})
            name = _title_of(p)
            self.add("object.rename", {"id": made, "name": name})
            self.add("object.altText", {"text": "%s, %s" % (name, title), "ids": ids})
            if p.get("slot"):
                self.add("object.label", {"label": "slot:%s" % p["slot"], "ids": ids})
            if p.get("stroke"):
                self.outline(p, ids)
        elif p["kind"] == "text":
            name = self.paper.paragraph(p)
            made = self.add("frame.create", {"spread": self.home, "rect": rect, "content": "text", "text": p["text"]})
            ids = [made]
            self.add("style.paragraph.apply", {"name": name})
            if p.get("valign"):
                self.add("object.textFrameOptions", {"verticalJustification": {"middle": "center"}.get(p["valign"], p["valign"]), "ids": ids})
        else:
            made = self.add("frame.create", {"spread": self.home, "rect": rect, "content": "unassigned", "shape": "ellipse" if p["kind"] == "ellipse" else "rectangle"})
            ids = [made]
            if p.get("fill"):
                self.add("object.fill", {"swatch": self.paper.colour(p["fill"]), "ids": ids})
            self.outline(p, ids)
        if p.get("corner") and p["kind"] != "text" and not p.get("round"):
            self.add("object.cornerOptions", {"shape": "rounded", "size": min(p["corner"], w / 2, h / 2), "ids": ids})
        if p.get("opacity") not in (None, 1, 1.0):
            self.add("object.opacity", {"opacity": float(p["opacity"]), "ids": ids})
        if p.get("rotate"):
            self.add("transform.rotate", {"angle": float(p["rotate"]), "ids": ids})
        return made

    def draw(self, shapes: list[dict], area: float, title: str, flat: bool = False) -> None:
        groups = [] if flat else _gather(shapes, area)
        layers = [BACK if p["kind"] != "text" else TEXT for p in shapes] if flat else _place(shapes, groups)
        made: dict[int, str] = {}
        ends = {max(g): g for g in groups}
        for i, p in enumerate(shapes):
            self.layer(layers[i])
            got = self.shape(p, title)
            if got:
                made[i] = got
            group = ends.get(i)
            if group and len([j for j in group if j in made]) > 1:
                whole = self.add("object.group", {"ids": [made[j] for j in group if j in made]})
                self.add("object.rename", {"id": whole, "name": self.group_name([shapes[j] for j in group])})

    @staticmethod
    def group_name(shapes: list[dict]) -> str:
        picture = next((p for p in shapes if p["kind"] == "image" and not _small(p)), None)
        if picture is not None:
            return _title_of(picture)
        if any(p["kind"] == "text" and p["role"] == "number" for p in shapes):
            return "Step number"
        return "Note" if any(p["kind"] == "text" and p["role"] == "note" for p in shapes) else "Parts box"


def _numbered(shapes: list[dict], number: int) -> list[dict]:
    return [p | {"text": PAGE_NUMBER} if p["kind"] == "text" and p["role"] == "folio" and p["text"].strip() == str(number) else p for p in shapes]


def _repeated(pages: list[list[dict]]) -> list[dict]:
    if len(pages) < 3:
        return []
    keys = [{json.dumps(p, sort_keys=True) for p in shapes} for shapes in pages[1:]]
    common = set.intersection(*keys)
    return [p for p in pages[1] if p["kind"] != "image" and json.dumps(p, sort_keys=True) in common]


def _shrink(core: link.Core, seen: list[dict]) -> list[dict]:
    """Text a frame cannot hold is set smaller until it fits, as FormDesign's own layout does."""
    left = []
    for issue in seen:
        frame = issue.get("item")
        try:
            info = core.run("story.get", {"frame": frame}) or {}
            pick = {"command": "text.select", "params": {"story": info["id"], "anchor": 0, "focus": int(info["length"])}}
            core.batch([pick])
            size = float((core.run("type.selectionAttrs") or {})["chars"]["size"])
        except (link.LinkProblem, KeyError, TypeError, ValueError):
            left.append(issue)
            continue
        for k in SHRINK:
            core.batch([pick, {"command": "type.char", "params": {"attrs": {"size": round(size * k, 2), "leading": {"kind": "points", "value": round(size * k * 1.2, 2)}}}},
                        {"command": "edit.deselectAll", "params": {}}])
            if not (core.run("story.get", {"frame": frame}) or {}).get("overset"):
                break
        else:
            left.append(issue)
    return left


def _issues(core: link.Core) -> list[dict]:
    seen = core.call("preflight", {})[0]
    return seen if isinstance(seen, list) else list((seen or {}).get("issues") or [])


def build(core: link.Core, book: dict, style: dict, title: str, folder: Path) -> list[str]:
    """Lays book out in core's open document. Pictures are read from folder. Answers what the person should know."""
    width, height = (float(v) for v in book["size"])
    margin = float(book.get("margin") or 0)
    raw = [page.get("items") or [] for page in book["pages"]]
    pages = [_numbered([p for item in items for p in plain(item)], n) for n, items in enumerate(raw, 1)]
    unknown = sorted({str(i.get("kind")) for items in raw for i in items if not _known(i)})
    core.run("file.new", {"width": width, "height": height, "pages": len(pages), "facingPages": False, "margins": {"top": margin, "bottom": margin, "inside": margin, "outside": margin},
                          "columns": 1, "gutter": 12, "bleed": 0, "title": title})
    if height < width and abs(width / height - 16 / 9) < 0.02:
        core.run("layout.documentSetup", {"intent": "web"})
    paper = Paper(core, style)
    layers = [core.run("document.inspect")["layers"][0]["id"]]
    core.run("layer.set", {"id": layers[0], "name": LAYERS[0]})
    for name in LAYERS[1:]:
        layers.append(core.run("layer.new", {"name": name})["id"])
    core.run("layout.parents.options", {"parent": "A", "name": "Manual page"})
    core.run("layout.parents.new", {"prefix": "B", "name": "Cover"})
    background = [] if style["palette"]["paper"].lower() == "#ffffff" else [{"kind": "rect", "rect": [0.0, 0.0, width, height], "fill": "paper", "stroke": None, "weight": 0, "corner": 0}]
    shared = _repeated(pages)
    keys = {json.dumps(p, sort_keys=True) for p in shared}
    for index, shapes in ((0, background + shared), (1, background)):
        parent = Page(paper, layers, folder, {"kind": "parent", "index": index})
        parent.draw(shapes, width * height, title, flat=True)
        if parent.commands:
            core.batch(parent.commands)
    core.run("layout.pages.applyParent", {"pages": [0], "parent": "B"})
    for n, shapes in enumerate(pages):
        page = Page(paper, layers, folder, n)
        page.draw([p | {"cover": True} for p in shapes] if n == 0 else [p for p in shapes if json.dumps(p, sort_keys=True) not in keys], width * height, title)
        if page.commands:
            core.batch(page.commands)
    core.run("edit.deselectAll")
    warnings = []
    tight = _shrink(core, [i for i in _issues(core) if i.get("kind") == "overset"])
    if tight:
        warnings.append("Some text is too long for its box (%s). Make those boxes larger in FormDesign." % ", ".join(sorted({"page %d" % (int(i["page"]) + 1) for i in tight if i.get("page") is not None})))
    if paper.lost:
        warnings.append("Left out, because the file could not be found: %s." % ", ".join(sorted(paper.lost)[:5]))
    if paper.missing:
        warnings.append("The font %s is not on this computer, so the PDF shows another in its place." % " and ".join(paper.missing))
    if unknown:
        warnings.append("Left out, because this version cannot send them to FormDesign: %s." % ", ".join(unknown))
    return warnings


def _packed(core: link.Core, title: str, version: str) -> bytes:
    _head, inner = core.call("serialize")
    now = time.time()
    about = {"format": "formdesign", "version": 1, "app": version, "title": title, "template": None, "brand": None, "brief": "", "pack": None, "slots": {},
             "created": now, "modified": now, "motion": {}, "workflow": {}}
    _size, face = core.call("page.png", {"page": 0, "maxSide": 512})
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as z:
        z.writestr(zipfile.ZipInfo("mimetype"), MIME, compress_type=zipfile.ZIP_STORED)
        z.writestr("formdesign.json", json.dumps(about, indent=2), compress_type=zipfile.ZIP_DEFLATED)
        z.writestr("document.fdoc", inner, compress_type=zipfile.ZIP_STORED)
        z.writestr("thumbs/page-1.png", face, compress_type=zipfile.ZIP_STORED)
    return out.getvalue()


def _sum(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _made() -> dict:
    try:
        data = json.loads((config.data_dir() / MADE).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def _remember(paths: list[Path]) -> None:
    kept = _made()
    for path in paths:
        kept.pop(str(path.resolve()), None)
        kept[str(path.resolve())] = _sum(path)
    kept = dict(list(kept.items())[-MADE_MAX:])
    target = config.data_dir() / MADE
    spare = target.with_name(MADE + ".tmp")
    spare.write_text(json.dumps(kept, indent=1), encoding="utf-8")
    os.replace(spare, target)


def last_made() -> Path | None:
    return next((Path(p) for p in reversed(list(_made())) if p.endswith(".fdes") and Path(p).is_file()), None)


def newest(folder: Path) -> Path | None:
    found = [p for p in folder.glob("manual*.fdes") if re.fullmatch(r"manual(-\d+)?\.fdes", p.name)]
    return max(found, key=lambda p: p.stat().st_mtime_ns, default=None)


def free_names(folder: Path, endings: list[str], stem: str = "manual") -> tuple[list[Path], Path | None]:
    """The files to write: manual, or manual-2 and on when a file there is not exactly the one FormBlocks last wrote."""
    made, kept = _made(), None
    for n in range(1, 1000):
        paths = [folder / ("%s%s%s" % (stem, "" if n == 1 else "-%d" % n, e)) for e in endings]
        changed = next((p for p in paths if p.exists() and made.get(str(p.resolve())) != _sum(p)), None)
        if changed is None:
            return paths, kept
        kept = kept or changed
    raise link.LinkProblem("%s holds too many manuals. Choose another folder." % folder)


def write(found: link.Found, book: dict, style: dict, title: str, folder: Path, endings: list[str]) -> dict:
    version = link.version_of(link.core_of(found))
    paths, kept = free_names(folder, endings)
    with link.Core(found) as core:
        warnings = build(core, book, style, title, folder)
        for path in paths:
            spare = path.with_name(".%s.part%s" % (path.stem, path.suffix))
            try:
                if path.suffix == ".pdf":
                    core.run("file.exportPdf", {"path": str(spare.resolve()), "title": title})
                else:
                    spare.write_bytes(_packed(core, title, version))
                os.replace(spare, path)
            except OSError as err:
                raise link.LinkProblem("%s could not be written: %s. If it is open in another program, close it there." % (path, err.strerror or err)) from None
            finally:
                spare.unlink(missing_ok=True)
    _remember(paths)
    if kept is not None:
        warnings.insert(0, "%s was changed after FormBlocks made it, so it was left alone and the new manual is %s." % (kept.name, " and ".join(p.name for p in paths)))
    return {"saved": [str(p) for p in paths], "kept": str(kept) if kept else None, "warnings": warnings, "version": version, "pages": len(book["pages"])}
