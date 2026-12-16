from __future__ import annotations

import math
from dataclasses import dataclass, field

CHAR_W = 0.6
LINE = 1.55
GAP = 10.0
PAD = 8.0
GRID_PITCH = 36.0


@dataclass
class Row:
    count: int
    part: str
    number: str
    description: str
    colour: str
    hex: str
    thumb: str | None = None
    code: int = 16


@dataclass
class Step:
    number: int
    picture: str
    rows: list[Row] = field(default_factory=list)
    sub: str | None = None
    group: str | None = None
    brk: bool = False
    per_page: int | None = None


@dataclass
class Manual:
    title: str
    subtitle: str
    cover: str
    steps: list[Step]
    bom: list[Row]
    parts: int
    credit: str
    finals: list[str] = field(default_factory=list)


def fit_text(text: str, width: float, size: float) -> str:
    most = max(3, int(width / (CHAR_W * size)))
    return text if len(text) <= most else text[: most - 3].rstrip() + "..."


def _rect(x, y, w, h, fill=None, stroke=None, weight=1.0, corner=0.0, hex_fill=None) -> dict:
    return {"kind": "rect", "rect": [round(x, 2), round(y, 2), round(w, 2), round(h, 2)], "fill": fill, "stroke": stroke, "weight": weight, "corner": corner, "hex": hex_fill}


def _ellipse(x, y, w, h, fill) -> dict:
    return {"kind": "ellipse", "rect": [round(x, 2), round(y, 2), round(w, 2), round(h, 2)], "fill": fill}


def _line(x1, y1, x2, y2, stroke, weight=0.75) -> dict:
    return {"kind": "line", "from": [round(x1, 2), round(y1, 2)], "to": [round(x2, 2), round(y2, 2)], "stroke": stroke, "weight": weight}


def _text(x, y, w, h, text, size, *, role="text", color="ink", font="text", bold=False, align="left", caps=False) -> dict:
    h = max(h, size * LINE)
    return {"kind": "text", "rect": [round(x, 2), round(y, 2), round(w, 2), round(h, 2)], "text": text, "size": round(size, 2), "role": role, "color": color,
            "font": font, "bold": bold, "align": align, "caps": caps}


def _image(x, y, w, h, src, slot=None, html_only=False) -> dict:
    return {"kind": "image", "rect": [round(x, 2), round(y, 2), round(w, 2), round(h, 2)], "src": src, "slot": slot, "html_only": html_only}


class Pager:
    def __init__(self, style: dict) -> None:
        self.s = style
        self.w, self.h = style["page"]
        self.m = style["margin"]
        self.k = float(style["scale"])
        self.folio_h = 14.0 * max(0.8, self.k)

    def content(self) -> tuple[float, float, float, float]:
        return self.m, self.m, self.w - 2 * self.m, self.h - 2 * self.m - self.folio_h

    def cells(self, per: int | None = None) -> list[tuple[float, float, float, float]]:
        x, y, w, h = self.content()
        n, cols = int(self.s["per_page"]), int(self.s["columns"])
        if per and per != n:
            n = per
            cols = (min(n, 3) if n <= 3 else math.ceil(n / 2)) if w > h else (1 if n <= 2 else 2)
        rows = math.ceil(n / cols)
        cw = (w - GAP * 2 * (cols - 1)) / cols
        ch = (h - GAP * 2 * (rows - 1)) / rows
        return [(x + (i % cols) * (cw + GAP * 2), y + (i // cols) * (ch + GAP * 2), cw, ch) for i in range(n)]

    def number_size(self, ch: float) -> float:
        kind = self.s["number"]
        if kind in ("big", "serif"):
            return max(26.0, min(64.0, ch * 0.085)) * self.k
        return 12.0 * self.k

    def header_h(self, ch: float) -> float:
        kind = self.s["number"]
        if kind in ("big", "serif"):
            return self.number_size(ch) * 1.25
        if kind in ("circle", "badge"):
            return 30.0 * self.k
        return 20.0 * self.k

    def parts(self, ch: float) -> tuple[float, float]:
        size = 9.5 * self.k
        return size, size * 1.9

    def areas(self, cell) -> dict:
        x, y, w, h = cell
        hh = self.header_h(h)
        cy = y + hh + GAP * 0.6
        chh = h - hh - GAP * 0.6
        kind = self.s["callout"]
        if kind in ("right", "left"):
            cw = max(150.0 * self.k, w * 0.3)
            if kind == "right":
                return {"image": (x, cy, w - cw - GAP, chh), "callout": (x + w - cw, cy, cw, chh), "header": (x, y, w, hh)}
            return {"image": (x + cw + GAP, cy, w - cw - GAP, chh), "callout": (x, cy, cw, chh), "header": (x, y, w, hh)}
        if kind == "bottom":
            bh = max(46.0 * self.k, chh * 0.24)
            return {"image": (x, cy, w, chh - bh - GAP * 0.6), "callout": (x, cy + chh - bh, w, bh), "header": (x, y, w, hh)}
        cw = max(150.0 * self.k, w * 0.36)
        return {"image": (x, cy, w, chh), "callout": (x, cy, min(cw, w), chh * 0.45), "header": (x, y, w, hh), "overlay": True}

    def aspect(self) -> float:
        a = self.areas(self.cells()[0])["image"]
        return a[2] / max(a[3], 1.0)

    def decorate(self, items: list) -> None:
        if self.s["grid"]:
            x = GRID_PITCH
            while x < self.w:
                items.append(_line(x, 0, x, self.h, "tint", 0.5))
                x += GRID_PITCH
            y = GRID_PITCH
            while y < self.h:
                items.append(_line(0, y, self.w, y, "tint", 0.5))
                y += GRID_PITCH

    def folio(self, items: list, title: str, n: int) -> None:
        size = 8.0 * max(0.85, self.k)
        y = self.h - self.m - self.folio_h + 4
        if self.s["rules"]:
            items.append(_line(self.m, y, self.w - self.m, y, "muted", 0.5))
        items.append(_text(self.m, y + 3, (self.w - 2 * self.m) * 0.7, self.folio_h, fit_text(title, (self.w - 2 * self.m) * 0.7, size), size, role="folio", color="muted"))
        items.append(_text(self.w - self.m - 60, y + 3, 60, self.folio_h, str(n), size, role="folio", color="muted", align="right"))

    def number(self, items: list, header, n: int) -> None:
        x, y, w, h = header
        kind = self.s["number"]
        if kind in ("big", "serif"):
            size = h / 1.25
            items.append(_text(x, y, w * 0.5, h, str(n), size, role="number", color="accent" if kind == "serif" else "ink", font="display", bold=True))
        elif kind == "circle":
            d = h
            items.append(_ellipse(x, y, d, d, "accent"))
            items.append(_text(x, y + d * 0.2, d, d * 0.7, str(n), d * 0.46, role="number", color="light", font="display", bold=True, align="center"))
        elif kind == "badge":
            bw = max(h * 1.3, h * 0.62 * len(str(n)) + h * 0.6)
            items.append(_rect(x, y, bw, h, fill="accent", corner=self.s["corner"]))
            items.append(_text(x, y + h * 0.18, bw, h * 0.8, str(n), h * 0.52, role="number", color="light", font="display", bold=True, align="center"))
        elif kind == "label":
            size = h * 0.62
            items.append(_text(x, y + h * 0.1, w, h, "STEP %02d" % n, size, role="number", color="accent", font="display", bold=True, caps=True))
        else:
            items.append(_text(x, y + h * 0.15, w, h, str(n), h * 0.62, role="number", color="muted", font="display"))
        if self.s["rules"]:
            items.append(_line(x, y + h + 2, x + w, y + h + 2, "muted", 0.5))

    def callout(self, items: list, box, rows: list[Row], overlay: bool, columns: int = 1) -> None:
        x, y, w, h = box
        size, rh = self.parts(h)
        lines = [r for r in rows]
        if not lines:
            return
        per_col = max(1, int((h - 2 * PAD) // rh))
        shown_cap = per_col * columns
        more = max(0, len(lines) - shown_cap)
        if more:
            lines = lines[: shown_cap - 1]
        count = len(lines) + (1 if more else 0)
        if overlay:
            h = min(h, 2 * PAD + math.ceil(count / columns) * rh)
        fill = "tint" if self.s["palette"]["tint"].lower() != self.s["palette"]["paper"].lower() else None
        items.append(_rect(x, y, w, h, fill=fill, stroke="ink" if self.s["frame"] or fill is None else None, weight=2.5 if self.s["id"] == "contrast" else 0.75, corner=self.s["corner"]))
        col_w = (w - 2 * PAD) / columns
        sw = rh * 0.62
        for i, r in enumerate(lines):
            cx = x + PAD + (i // per_col) * col_w
            cy = y + PAD + (i % per_col) * rh
            items.append(_image(cx, cy, rh * 0.86, rh * 0.86, r.thumb, html_only=True) if r.thumb else _rect(cx, cy + (rh - sw) / 2, sw, sw, hex_fill=r.hex, stroke="ink", weight=0.5, corner=1.5))
            items.append(_rect(cx, cy + (rh - sw) / 2, sw, sw, hex_fill=r.hex, stroke="ink", weight=0.5, corner=1.5) | {"fd_only": True} if r.thumb else {"kind": "none"})
            label = "%dx  %s" % (r.count, r.description or r.part)
            if self.s["part_numbers"]:
                label = "%dx  %s  %s" % (r.count, r.number, r.description)
            label = "%s  %s" % (label, r.colour) if r.colour else label
            tx = cx + rh + 2
            items.append(_text(tx, cy + (rh - size * 1.3) / 2, col_w - rh - 4, size * 1.35, fit_text(label, col_w - rh - 4, size), size, role="callout", color="ink"))
        if more:
            i = len(lines)
            cx = x + PAD + (i // per_col) * col_w
            cy = y + PAD + (i % per_col) * rh
            items.append(_text(cx, cy + (rh - size * 1.3) / 2, col_w, size * 1.35, "and %d more kinds of part" % (more + 1), size, role="callout", color="muted"))

    def tiles(self, items: list, box, rows: list[Row], room: float) -> None:
        x, y, w, h = box
        if not rows:
            return
        size = 8.5 * self.k
        label = size * 1.5
        gap = 4.0 * self.k
        t = 64.0 * self.k
        least = 22.0 * self.k
        shown = list(rows)
        more = 0
        while True:
            cols = max(1, min(len(shown), int((w - 2 * PAD + gap) // (t + gap))))
            lines = math.ceil(len(shown) / cols)
            bw = 2 * PAD + cols * t + (cols - 1) * gap
            bh = 2 * PAD + lines * (t + label) + (lines - 1) * gap
            if (bw * bh <= room and bh <= h) or (t <= least and len(shown) <= 1):
                break
            if t > least:
                t = max(least, t * 0.86)
                continue
            more += 1
            shown = rows[: len(rows) - more]
        fill = "tint" if self.s["palette"]["tint"].lower() != self.s["palette"]["paper"].lower() else None
        items.append(_rect(x, y, bw, bh, fill=fill, stroke="ink" if self.s["frame"] or fill is None else None, weight=2.5 if self.s["id"] == "contrast" else 0.75, corner=self.s["corner"]))
        for i, r in enumerate(shown):
            cx = x + PAD + (i % cols) * (t + gap)
            cy = y + PAD + (i // cols) * (t + label + gap)
            sw = t * 0.6
            if r.thumb:
                items.append(_image(cx, cy, t, t, r.thumb, html_only=True))
                items.append(_rect(cx + (t - sw) / 2, cy + (t - sw) / 2, sw, sw, hex_fill=r.hex, stroke="ink", weight=0.5, corner=1.5) | {"fd_only": True})
            else:
                items.append(_rect(cx + (t - sw) / 2, cy + (t - sw) / 2, sw, sw, hex_fill=r.hex, stroke="ink", weight=0.5, corner=1.5))
            items.append(_text(cx, cy + t, t, label, "%dx" % r.count, size, role="callout", color="ink", bold=True, align="center"))
        if more:
            items.append(_text(x, y + bh, bw, label, "and %d more" % more, size, role="callout", color="muted"))

    def sub_callout(self, items: list, image, picture: str, slot: str) -> None:
        ix, iy, iw, ih = image
        w, h = iw * 0.34, ih * 0.4
        x, y = ix + iw - w, iy
        items.append(_rect(x, y, w, h, fill="light", stroke="ink", weight=1.0, corner=self.s["corner"]))
        items.append(_image(x + PAD, y + PAD, w - 2 * PAD, h - 2 * PAD, picture, slot=slot))

    def step_page(self, steps: list[Step], title: str, page_no: int, first_slot: int, sub_slots: dict | None = None, first_index: int = 0, per: int | None = None) -> dict:
        items: list = []
        self.decorate(items)
        for n, (cell, step) in enumerate(zip(self.cells(per), steps)):
            a = self.areas(cell)
            if self.s["frame"]:
                items.append(_rect(cell[0] - 4, cell[1] - 4, cell[2] + 8, cell[3] + 8, stroke="ink", weight=2.5 if self.s["id"] == "contrast" else 1.0, corner=self.s["corner"]))
            ix, iy, iw, ih = a["image"]
            items.append(_image(ix, iy, iw, ih, step.picture, slot="image%d" % (first_slot + n)))
            if step.sub and sub_slots and first_index + n in sub_slots:
                self.sub_callout(items, a["image"], step.sub, sub_slots[first_index + n])
            self.number(items, a["header"], step.number)
            if step.group:
                hx, hy, hw, hh = a["header"]
                size = 10.0 * self.k
                items.append(_text(hx + hw * 0.4, hy + (hh - size * LINE) / 2, hw * 0.6, size * LINE, fit_text(step.group, hw * 0.6, size), size, role="sub", color="accent", bold=True, align="right"))
            if self.s.get("callout_look", "list") == "pictures":
                cx, cy, cw, chh = a["callout"]
                wide = cw if not a.get("overlay") else iw * 0.6
                self.tiles(items, (cx, cy, wide, chh if not a.get("overlay") else ih * 0.6), step.rows, iw * ih * 0.25 if a.get("overlay") else cw * chh)
            else:
                columns = 3 if self.s["callout"] == "bottom" and cell[2] > 400 else (2 if self.s["callout"] == "bottom" else 1)
                self.callout(items, a["callout"], step.rows, bool(a.get("overlay")), columns)
        self.folio(items, title, page_no)
        return {"items": [i for i in items if i.get("kind") != "none"]}

    def final_page(self, m: Manual, page_no: int, slots: list[str]) -> dict:
        items: list = []
        self.decorate(items)
        x, y, w, h = self.content()
        head = 18.0 * self.k
        items.append(_text(x, y, w, head * 1.3, "The finished model", head, role="title", color="ink", font="display", bold=True))
        top = y + head * 1.8
        room = h - (top - y)
        big = w * 0.66 if len(m.finals) > 1 else w
        items.append(_image(x, top, big, room, m.finals[0], slot=slots[0]))
        rest = m.finals[1:]
        for i, pic in enumerate(rest):
            sh = (room - GAP * (len(rest) - 1)) / len(rest)
            sx = x + big + GAP
            sy = top + i * (sh + GAP)
            items.append(_rect(sx, sy, w - big - GAP, sh, stroke="muted", weight=0.5, corner=self.s["corner"]))
            items.append(_image(sx + 4, sy + 4, w - big - GAP - 8, sh - 8, pic, slot=slots[i + 1]))
        self.folio(items, m.title, page_no)
        return {"items": items}

    def cover_page(self, m: Manual) -> dict:
        items: list = []
        self.decorate(items)
        x, y, w, h = self.m, self.m, self.w - 2 * self.m, self.h - 2 * self.m
        t = 30.0 * self.k if self.w < 400 else 40.0 * self.k
        sub = 11.0 * self.k
        kind = self.s["cover"]
        if kind == "band":
            items.append(_rect(0, 0, self.w, y + t * 2.6, fill="accent"))
            items.append(_text(x, y + t * 0.3, w, t * 1.3, fit_text(m.title, w, t), t, role="title", color="light", font="display", bold=True))
            items.append(_text(x, y + t * 1.6, w, sub * 1.5, fit_text(m.subtitle, w, sub), sub, role="sub", color="light"))
            top = y + t * 2.6 + GAP
        elif kind == "minimal":
            items.append(_text(x, y, w, t * 1.3, fit_text(m.title, w, t), t, role="title", color="ink", font="display", bold=True))
            items.append(_text(x, y + t * 1.4, w, sub * 1.5, fit_text(m.subtitle, w, sub), sub, role="sub", color="muted"))
            top = y + t * 1.4 + sub * 2.4
        else:
            if kind == "framed":
                items.append(_rect(x - 8, y - 8, w + 16, h + 16, stroke="ink", weight=1.5))
            align = "center" if kind == "framed" else "left"
            items.append(_text(x, y + 6, w, t * 1.3, fit_text(m.title, w, t), t, role="title", color="ink", font="display", bold=True, align=align))
            items.append(_rect(x if align == "left" else x + w / 2 - 30, y + t * 1.45, 60, 4, fill="accent"))
            items.append(_text(x, y + t * 1.45 + 12, w, sub * 1.5, fit_text(m.subtitle, w, sub), sub, role="sub", color="muted", align=align))
            top = y + t * 1.45 + 12 + sub * 2.4
        foot = 12.0 * self.k
        room_h = y + h - foot * 2 - top
        aspect = self.aspect()
        iw = min(w, room_h * aspect)
        ih = iw / aspect
        items.append(_image(x + (w - iw) / 2, top + (room_h - ih) / 2, iw, ih, m.cover, slot="hero"))
        items.append(_text(x, y + h - foot * 1.4, w, foot * 1.4, fit_text(m.credit, w, foot * 0.8), foot * 0.8, role="folio", color="muted", align="center" if kind == "framed" else "left"))
        return {"items": items}

    def bom_pages(self, m: Manual, start: int) -> list[dict]:
        x, y, w, h = self.content()
        size, rh = 9.5 * self.k, 9.5 * self.k * 2.0
        head = 22.0 * self.k
        cols = 3 if w > 600 else (2 if w > 260 else 1)
        col_w = (w - GAP * (cols - 1)) / cols
        per_col = max(1, int((h - head * 1.8) // rh))
        per_page = per_col * cols
        pages = []
        for p in range(0, max(1, len(m.bom)), per_page):
            items: list = []
            self.decorate(items)
            items.append(_text(x, y, w, head * 1.3, "Parts list" + (" (continued)" if p else ""), head, role="title", color="ink", font="display", bold=True))
            if not p:
                items.append(_text(x + w * 0.5, y + head * 0.35, w * 0.5, head, "%d parts in %d kinds" % (m.parts, len(m.bom)), 9.0 * self.k, role="sub", color="muted", align="right"))
            for i, r in enumerate(m.bom[p:p + per_page]):
                cx = x + (i // per_col) * (col_w + GAP)
                cy = y + head * 1.8 + (i % per_col) * rh
                sw = rh * 0.62
                if r.thumb:
                    items.append(_image(cx, cy, rh * 0.9, rh * 0.9, r.thumb, html_only=True))
                    items.append(_rect(cx, cy + (rh - sw) / 2, sw, sw, hex_fill=r.hex, stroke="ink", weight=0.5, corner=1.5) | {"fd_only": True})
                else:
                    items.append(_rect(cx, cy + (rh - sw) / 2, sw, sw, hex_fill=r.hex, stroke="ink", weight=0.5, corner=1.5))
                label = "%dx  %s  %s  %s" % (r.count, r.number, r.description, r.colour)
                items.append(_text(cx + rh + 2, cy + (rh - size * 1.3) / 2, col_w - rh - 4, size * 1.35, fit_text(label, col_w - rh - 4, size), size, role="callout", color="ink"))
            self.folio(items, m.title, start + len(pages))
            pages.append({"items": items})
        return pages


def chunks(steps: list[Step], per: int) -> list[tuple[int, list[Step], int]]:
    out: list[tuple[int, list[Step], int]] = []
    running: dict = {}
    current: list[Step] = []
    start, size = 0, per
    for i, s in enumerate(steps):
        if s.per_page:
            running[s.group] = s.per_page
        want = running.get(s.group, per)
        if current and (len(current) >= size or s.brk or s.per_page or s.group != current[-1].group):
            out.append((start, current, size))
            current = []
        if not current:
            start, size = i, want
        current.append(s)
    if current:
        out.append((start, current, size))
    return out


def paginate(m: Manual, style: dict) -> dict:
    pager = Pager(style)
    pages = [pager.cover_page(m)]
    per = int(style["per_page"])
    extra = len(m.steps) + 1
    sub_slots = {}
    for i, s in enumerate(m.steps):
        if s.sub:
            sub_slots[i] = "image%d" % extra
            extra += 1
    slot = 1
    for first, chunk, size in chunks(m.steps, per):
        pages.append(pager.step_page(chunk, m.title, len(pages) + 1, slot, sub_slots, first, size))
        slot += len(chunk)
    if m.finals and style.get("final_views", True):
        pages.append(pager.final_page(m, len(pages) + 1, ["image%d" % (extra + i) for i in range(len(m.finals))]))
    pages.extend(pager.bom_pages(m, len(pages) + 1))
    return {"size": [pager.w, pager.h], "margin": pager.m, "aspect": pager.aspect(), "pages": pages}
