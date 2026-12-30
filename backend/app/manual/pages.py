from __future__ import annotations

import math
from contextlib import contextmanager
from functools import lru_cache

from . import arrange, fitting, measure
from .book import Manual, Row, Step, chunks

GRID_PITCH = 36.0
LINE = 1.2
BLEED = 5.0
DIGIT_TOP = 0.2
DIGIT_HEIGHT = 0.78
REFERENCE = 52.0
SPREAD_MAX = 3.2
AUTO_SMALL = 30.0
AUTO_MOST = 12
DETAIL_SCALES = 0.62
AUTO_SCALES = 0.86
SAMPLE = (120.0, 84.0)


def _r(v: float) -> float:
    return round(float(v), 2) + 0.0


def _rect(rect, fill=None, stroke=None, weight=1.0, corner=0.0, hex_fill=None, **more) -> dict:
    return {"kind": "rect", "rect": [_r(v) for v in rect], "fill": fill, "stroke": stroke, "weight": weight, "corner": corner, "hex": hex_fill} | more


def _ellipse(rect, fill=None, stroke=None, weight=1.0, **more) -> dict:
    return {"kind": "ellipse", "rect": [_r(v) for v in rect], "fill": fill, "stroke": stroke, "weight": weight} | more


def _line(x1, y1, x2, y2, stroke, weight=0.75, **more) -> dict:
    return {"kind": "line", "from": [_r(x1), _r(y1)], "to": [_r(x2), _r(y2)], "stroke": stroke, "weight": weight} | more


def _shift(items: list[dict], dx: float, dy: float) -> list[dict]:
    out = []
    for item in items:
        moved = dict(item)
        if "rect" in moved:
            x, y, w, h = moved["rect"]
            moved["rect"] = [_r(x + dx), _r(y + dy), w, h]
        if "from" in moved:
            moved["from"] = [_r(moved["from"][0] + dx), _r(moved["from"][1] + dy)]
            moved["to"] = [_r(moved["to"][0] + dx), _r(moved["to"][1] + dy)]
        out.append(moved)
    return out


@lru_cache(maxsize=4096)
def _flow(tile: tuple, label: float, wide: float, high: float, gap: float, columns: int, shape: float = 1.5) -> list | None:
    best, score = None, 1e18
    most = len(tile)
    for cols in ([min(columns, most)] if columns else range(1, most + 1)):
        lines = [list(range(i, min(i + cols, most))) for i in range(0, most, cols)]
        widths = [max(tile[line[c]][0] for line in lines if c < len(line)) for c in range(cols)]
        w = sum(widths) + gap * (cols - 1)
        h = sum(max(tile[i][1] for i in line) + label for line in lines) + gap * 0.7 * (len(lines) - 1)
        if w > wide or h > high:
            continue
        empty = cols * len(lines) - most
        cost = abs(math.log(max(w, 1) / max(h, 1) / shape)) + 0.25 * empty + 0.0004 * w * h / 100
        if cost < score:
            best, score = lines, cost
    return best


class Box:
    def __init__(self, name: str, w: float, h: float, items: list[dict], gap: float = 10.0) -> None:
        self.name, self.w, self.h, self.items, self.gap = name, w, h, items, gap
        self.x = self.y = 0.0

    @property
    def rect(self) -> tuple[float, float, float, float]:
        return self.x, self.y, self.w, self.h

    def put(self, x: float, y: float) -> "Box":
        self.x, self.y = x, y
        return self

    def drawn(self) -> list[dict]:
        return _shift(self.items, self.x, self.y)


class Cell:
    def __init__(self, step: Step, rect, inner, region, boxes: list[Box]) -> None:
        self.step, self.rect, self.inner, self.region, self.boxes = step, rect, inner, region, boxes
        self.fit = None
        self.scale = 0.0

    def walls(self, gap: float) -> list:
        return [fitting.grown(b.rect, gap) for b in self.boxes]


class Pager:
    def __init__(self, style: dict, book: Manual) -> None:
        self.s, self.book = style, book
        self.lay = self.base = arrange.of(style)
        self.w, self.h = (float(v) for v in style["page"])
        self.m = float(style["margin"])
        self.k = float(style["scale"])
        self.heavy = bool(style.get("heavy")) or "contrast" in (style["id"], style.get("based_on"))
        self.corner = float(style["corner"])
        self.gap = float(self.lay["gap"])
        self.count = 0
        self.bands = self._bands()

    @contextmanager
    def of_step(self, step: Step):
        if step.layout:
            self.lay = arrange.settled(arrange.merged(self.base, step.layout), {})
        try:
            yield
        finally:
            self.lay = self.base

    def face(self, font: str):
        return self.s["display"] if font == "display" else self.s["text"]

    def text(self, x, y, text, size, *, w=None, role="text", color="ink", font="text", bold=False, align="left", caps=False, **more) -> dict:
        wide = measure.width(text, size, self.face(font), bold, caps) + 2
        w = wide if w is None else w
        return {"kind": "text", "rect": [_r(x), _r(y), _r(w), _r(size * LINE)], "text": text, "size": round(size, 2), "role": role, "color": color,
                "font": font, "bold": bold, "align": align, "caps": caps} | more

    def picture(self, rect, shot, plane, *, el="picture", slot=True, **more) -> dict:
        return {"kind": "image", "rect": [_r(v) for v in rect], "src": None, "slot": slot or None, "html_only": False, "el": el, "shot": shot, "plane": plane} | more

    def _bands(self) -> dict:
        out = {"top": 0.0, "bottom": 0.0}
        n, t = self.lay["page_number"], self.lay["title"]
        for part, on in ((n, n["look"] != "none"), (t, t["shown"])):
            if on:
                side = "top" if part["place"].startswith("top") else "bottom"
                out[side] = max(out[side], part["size"] * LINE + part["gap"] + 2 * part["padding"])
        return out

    def content(self) -> tuple[float, float, float, float]:
        ruled = 7.0 if self.s["rules"] else 0.0
        top, low = (v + ruled if v else 0.0 for v in (self.bands["top"], self.bands["bottom"]))
        return self.m, self.m + top, self.w - 2 * self.m, self.h - 2 * self.m - top - low

    def cells(self, per: int | None = None) -> list[tuple[float, float, float, float]]:
        x, y, w, h = self.content()
        n, cols = int(self.s["per_page"]), int(self.s["columns"])
        if per and per != n:
            n = per
            cols = (min(n, 3) if n <= 3 else math.ceil(n / 2)) if w > h else (1 if n <= 2 else 2)
        rows = math.ceil(n / cols)
        gap = max(self.gap, 28.0 * min(1.0, self.k) if self.s["rules"] and n > 1 else 16.0 * min(1.0, self.k))
        cw, ch = (w - gap * (cols - 1)) / cols, (h - gap * (rows - 1)) / rows
        return [(x + (i % cols) * (cw + gap), y + (i // cols) * (ch + gap), cw, ch) for i in range(n)]

    def decorate(self) -> list[dict]:
        items = []
        if self.s["grid"]:
            for n in range(1, math.ceil(self.w / GRID_PITCH)):
                items.append(_line(n * GRID_PITCH, 0, n * GRID_PITCH, self.h, "tint", 0.5, el="grid"))
            for n in range(1, math.ceil(self.h / GRID_PITCH)):
                items.append(_line(0, n * GRID_PITCH, self.w, n * GRID_PITCH, "tint", 0.5, el="grid"))
        return items

    def _side(self, place: str, wide: float) -> tuple[float, str]:
        if "right" in place:
            return self.w - self.m - wide, "right"
        if "left" in place:
            return self.m, "left"
        return (self.w - wide) / 2, "center"

    def folio(self, title: str, n: int, done: int | None = None) -> list[dict]:
        items = []
        num, name = self.lay["page_number"], self.lay["title"]
        x, y, w, h = self.content()
        line = lambda part: self.m if part["place"].startswith("top") else self.h - self.m - part["size"] * LINE - part["padding"]
        if self.s["rules"]:
            if self.bands["bottom"]:
                items.append(_line(self.m, y + h + 6, self.w - self.m, y + h + 6, "muted", 0.5, el="rule"))
            if self.bands["top"]:
                items.append(_line(self.m, y - 6, self.w - self.m, y - 6, "muted", 0.5, el="rule"))
        room = w
        if num["look"] == "number" or num["look"] == "progress" and done is None:
            size = num["size"]
            wide = measure.width("000", size, self.face("text")) + 6
            left, align = self._side(num["place"], wide)
            items.append(self.text(left, line(num), str(n), size, w=wide, role="folio", color="muted", align=align, el="page_number"))
            room -= wide + 12
        elif num["look"] == "progress":
            size, total = num["size"], self.count
            label = "%d / %d" % (done, total)
            wide = measure.width(label, size, self.face("text")) + 6
            bar = min(130.0, w * 0.3)
            left, _align = self._side(num["place"], bar + wide)
            mid = line(num) + size * LINE / 2
            deep = max(2.5, size * 0.3)
            items.append(_rect((left, mid - deep / 2, bar, deep), fill="tint", stroke="muted", weight=0.4, corner=deep / 2, el="page_number"))
            items.append(_rect((left, mid - deep / 2, max(deep, bar * done / max(total, 1)), deep), fill="accent", corner=deep / 2, el="page_number"))
            items.append(self.text(left + bar, line(num), label, size, w=wide, role="folio", color="muted", align="right", el="page_number"))
            room -= bar + wide + 12
        if name["shown"]:
            size = name["size"]
            told = measure.cut(title, room if room > 60 else w, size, self.face("text"))
            wide = measure.width(told, size, self.face("text")) + 2
            left, align = self._side(name["place"], wide)
            items.append(self.text(left, line(name), told, size, w=wide, role="folio", color="muted", align=align, el="title"))
        return items

    def panel(self, w: float, h: float, el: str, fill: str = "tint") -> dict:
        same = self.s["palette"][fill].lower() == self.s["palette"]["paper"].lower()
        edged = self.s["frame"] or same
        return _rect((0, 0, w, h), fill=None if same else fill, stroke="ink" if edged else None, weight=2.0 if self.heavy else 0.75, corner=self.corner, el=el)

    def number_box(self, step: Step, room: float) -> Box:
        lay, kind, n = self.lay["number"], self.s["number"], str(step.number)
        size, pad = lay["size"], lay["padding"]
        items: list[dict] = []
        if kind in ("big", "serif", "small"):
            size = size if kind != "small" else size * 0.62
            bold = kind != "small"
            wide = measure.width(n, size, self.face("display"), bold)
            color = {"big": "ink", "serif": "accent", "small": "muted"}[kind]
            items.append(self.text(pad, pad - size * DIGIT_TOP, n, size, w=wide + 2, role="number", color=color, font="display", bold=bold, el="number"))
            w, h = wide, size * DIGIT_HEIGHT
        elif kind == "label":
            size = size * 0.5
            told = "STEP %02d" % step.number
            wide = measure.width(told, size, self.face("display"), True, True)
            items.append(self.text(pad, pad, told, size, w=wide + 2, role="number", color="accent", font="display", bold=True, caps=True, el="number"))
            w, h = wide, size * LINE
        else:
            size = size * 0.56
            deep = size * 1.75
            wide = max(deep, measure.width(n, size, self.face("display"), True) + size * 0.95)
            if kind == "circle":
                items.append(_ellipse((pad, pad, wide, deep), fill="accent", el="number") if wide <= deep * 1.02 else _rect((pad, pad, wide, deep), fill="accent", corner=deep / 2, el="number"))
            else:
                items.append(_rect((pad, pad, wide, deep), fill="accent", corner=min(self.corner, deep / 2), el="number"))
            items.append(self.text(pad, pad + (deep - size * LINE) / 2, n, size, w=wide, role="number", color="light" if self.s["palette"]["light"].lower() != self.s["palette"]["accent"].lower() else "dark",
                                   font="display", bold=True, align="center", el="number"))
            w, h = wide, deep
        w, h = w + 2 * pad, h + 2 * pad
        if step.group:
            small = max(9.0, 11.0 * self.k) if min(self.w, self.h) > 400 else 8.0
            told = measure.cut(step.group, max(40.0, room - w - 8), small, self.face("text"), True)
            items.append(self.text(w + 8, h - pad - small * LINE, told, small, role="sub", color="accent", bold=True, el="group"))
            w += 8 + measure.width(told, small, self.face("text"), True)
        return Box("number", w, h, items, lay["gap"])

    def _sizes(self, rows: list[Row], most: float, spread: float = SPREAD_MAX) -> list[tuple[float, float]]:
        reach = [max(r.size[0] / 1.4, r.size[1]) for r in rows]
        top = max([REFERENCE, *reach])
        low = min(reach)
        out = []
        power = 1.0 if top / low <= spread else math.log(spread) / math.log(top / low)
        for r, d in zip(rows, reach):
            k = most * (d / top) ** power / d
            out.append((r.size[0] * k, r.size[1] * k))
        return out

    def part_picture(self, row: Row, rect, el="parts") -> list[dict]:
        if row.shot is not None:
            return [self.picture(rect, row.shot, None, el=el, html_only=True)]
        x, y, w, h = rect
        side = min(w, h, 26.0) * 0.8
        swatch = _rect((x + (w - side) / 2, y + (h - side) / 2, side, side), hex_fill=row.hex, stroke="ink", weight=0.5, corner=1.5, el=el)
        if not row.pictured:
            return [swatch]
        return [self.picture(rect, None, None, el=el, slot=None, html_only=True, part=[row.part, row.code]), swatch | {"fd_only": True}]

    def tiles(self, rows: list[Row], wide: float, high: float, shape: float = 1.5) -> Box | None:
        if not rows:
            return None
        lay = self.lay["parts"]
        pad, gap, label = lay["padding"], lay["gap"], lay["count"]
        face = self.face("text")
        shown, more = list(rows), 0
        while True:
            for k in (1.0, 0.92, 0.84, 0.76, 0.68, 0.6, 0.52, 0.45, 0.38, 0.32):
                sizes = self._sizes(shown, lay["picture"] * k)
                count = label if k > 0.6 else max(9.0 if min(self.w, self.h) > 400 else 6.5, label * (0.4 + k))
                tile = [(max(w, measure.width("%dx" % r.count, count, face, True)), h) for (w, h), r in zip(sizes, shown)]
                found = _flow(tuple(tile), count * LINE + 2, wide - 2 * pad, high - 2 * pad, gap, lay["columns"], shape)
                if found:
                    break
            if found or len(shown) <= 1:
                break
            more += max(1, len(shown) // 12)
            shown = rows[: len(rows) - more]
        lines = found or [list(range(len(shown)))]
        col = lay["columns"]
        items: list[dict] = []
        y = pad
        full = 0.0
        columns = [max((tile[line[c]][0] for line in lines if c < len(line)), default=0.0) for c in range(max(len(line) for line in lines))] if col or len(lines) > 1 else None
        for line in lines:
            deep = max(tile[i][1] for i in line)
            x = pad
            for c, i in enumerate(line):
                w, h = sizes[i]
                room = columns[c] if columns else tile[i][0]
                items += self.part_picture(shown[i], (x + (room - w) / 2, y + deep - h, w, h))
                items.append(self.text(x - 2, y + deep + 2, "%dx" % shown[i].count, count, w=room + 4, role="callout", bold=True, align="center", el="parts"))
                x += room + gap
            full = max(full, x - gap + pad)
            y += deep + 2 + count * LINE + gap * 0.7
        height = y - gap * 0.7 + pad * 0.8
        if more:
            told = "and %d more" % more
            items.append(self.text(pad, height - pad * 0.4, told, count, role="callout", color="muted", el="parts"))
            height += count * LINE
            full = max(full, measure.width(told, count, face) + 2 * pad)
        return Box("parts", full, height, [self.panel(full, height, "parts"), *items], lay["gap"])

    def listing(self, rows: list[Row], wide: float, high: float, fill: bool) -> Box | None:
        if not rows:
            return None
        lay = self.lay["parts"]
        pad, gap = lay["padding"], lay["gap"]
        face = self.face("text")
        shown, more = list(rows), 0
        inner_w, inner_h = wide - 2 * pad, high - 2 * pad
        while True:
            done = False
            for k in (1.0, 0.92, 0.85, 0.78, 0.7, 0.62):
                size = max(8.0 if min(self.w, self.h) > 400 else 6.0, lay["count"] * 0.86 * k)
                small = size * 0.86
                pic = max(lay["picture"] * 0.62 * k, size * 2.2)
                deep = max(pic, size * LINE + small * LINE) + gap * 0.3
                need = max(max(measure.width(self._first(r), size, face, True), measure.width(self._second(r), small, face)) for r in shown) + pic * 1.35 + 9
                most = max(1, int((inner_w + gap) // (min(need, max(110.0 * k, inner_w * 0.3 if wide > 380 else inner_w)) + gap)))
                cols = lay["columns"] or min(most, max(1, math.ceil(len(shown) / max(1, int(inner_h // deep)))) if not fill else most, len(shown))
                cols = max(1, min(cols, len(shown)))
                lines = math.ceil(len(shown) / cols)
                if lines * deep <= inner_h + 0.1 and cols <= most:
                    done = True
                    break
            if done or len(shown) <= 1:
                break
            more += max(1, len(shown) // 12)
            shown = rows[: len(rows) - more]
        sizes = self._sizes(shown, pic)
        items: list[dict] = []
        slot = min(pic * 1.35, max(w for w, _h in sizes))
        col = min(max(need - pic * 1.35 + slot, 60.0), (inner_w - gap * (cols - 1)) / cols)
        for i, r in enumerate(shown):
            x, y = pad + (i // lines) * (col + gap), pad + (i % lines) * deep
            w, h = sizes[i]
            items += self.part_picture(r, (x + (slot - w) / 2, y + (deep - h) / 2, w, h))
            tx = x + slot + 7
            room = col - slot - 7
            top = y + (deep - size * LINE - small * LINE) / 2
            items.append(self.text(tx, top, measure.cut(self._first(r), room, size, face, True), size, w=room, role="callout", bold=True, el="parts"))
            items.append(self.text(tx, top + size * LINE, measure.cut(self._second(r), room, small, face), small, w=room, role="callout", color="muted" if not self.heavy else "ink", el="parts"))
        w, h = 2 * pad + cols * col + gap * (cols - 1), 2 * pad + lines * deep
        if more:
            told = "and %d more" % more
            items.append(self.text(pad, h - pad * 0.4, told, size, role="callout", color="muted", el="parts"))
            h += size * LINE
        return Box("parts", w, h, [self.panel(w, h, "parts"), *items], lay["gap"])

    def _first(self, r: Row) -> str:
        return "%dx  %s" % (r.count, r.description or r.part)

    def _second(self, r: Row) -> str:
        return "%s · %s" % (r.number, r.colour) if self.s["part_numbers"] and r.colour else r.colour or r.number

    def sub_box(self, step: Step, inner, wide: float | None = None) -> Box | None:
        if step.sub is None:
            return None
        lay = self.lay["sub"]
        pad = lay["padding"]
        most_w = (wide or inner[2] * lay["size"] / 100) - 2 * pad
        most_h = inner[3] * min(0.62, lay["size"] / 100 * 1.15) - 2 * pad
        w, h = step.sub.size
        k = min(most_w / w, most_h / h, 2.4)
        pw, ph = w * k, h * k
        items = [self.panel(pw + 2 * pad, ph + 2 * pad, "sub", "light"),
                 self.whole(step.sub, (pad, pad, pw, ph), k, el="sub", scaled=round(k, 4))]
        if step.sub_count > 1:
            size = self.lay["parts"]["count"]
            items.append(self.text(pad, ph + pad - size * 0.6, "%dx" % step.sub_count, size * 1.1, role="callout", bold=True, el="sub"))
        items[0]["stroke"], items[0]["weight"] = "ink", max(items[0]["weight"], 1.0)
        return Box("sub", pw + 2 * pad, ph + 2 * pad, items, lay["gap"])

    def whole(self, shot, rect, k: float, el="picture", **more) -> dict:
        x, y, w, h = rect
        x0, y0, x1, y1 = shot.bounds
        spare = min(BLEED, 4.0)
        plane = (x0 - spare / k, y0 - spare / k, x1 + spare / k, y1 + spare / k)
        return self.picture((x - spare, y - spare, w + 2 * spare, h + 2 * spare), shot, plane, el=el, **more)

    def cell(self, rect, step: Step) -> Cell:
        with self.of_step(step):
            return self._cell(rect, step)

    def _cell(self, rect, step: Step) -> Cell:
        pad = float(self.lay["padding"]) if self.s["frame"] else min(float(self.lay["padding"]), 2.0)
        inner = fitting.grown(rect, -pad)
        x, y, w, h = inner
        parts, sub = self.lay["parts"], self.lay["sub"]
        columns = {p: 0.0 for p in arrange.COLUMNS}
        if step.rows and parts["place"] in columns:
            columns[parts["place"]] = w * min(parts["size"], 45) / 100
        if step.sub is not None and sub["place"] in columns:
            columns[sub["place"]] = max(columns[sub["place"]], w * sub["size"] / 100)
        number = self.number_box(step, w * 0.6)
        stacks: dict[str, list[Box]] = {}
        stacks.setdefault(self.lay["number"]["place"], []).append(number)
        if step.rows:
            place = parts["place"]
            listed = self.s.get("callout_look", "list") == "list"
            if place in columns:
                wide, high = columns[place], h - (number.h + number.gap if self._shares(place) else 0)
                if step.sub is not None and sub["place"] == place:
                    high *= 0.6
                box = self.listing(step.rows, wide, high, False) if listed else self.tiles(step.rows, wide, high, 0.55)
                if box and listed:
                    self._widen(box, wide)
            else:
                share = parts["size"] / 100
                strip = place in ("bottom", "top")
                wide, high = w * (max(share, 0.96) if strip else share), h * (0.36 if strip else 0.56)
                box = (self.listing if listed else self.tiles)(step.rows, wide, high, *([strip] if listed else []))
                if len(step.rows) > 12 and not strip:
                    roomy = (self.listing if listed else self.tiles)(step.rows, w * max(share, 0.7), high, *([False] if listed else []))
                    if roomy and box and roomy.h * roomy.w * 0.75 > box.h * box.w:
                        box = roomy
            if box:
                stacks.setdefault(place, []).append(box)
        subbox = self.sub_box(step, inner, columns.get(sub["place"]) or None)
        if subbox:
            stacks.setdefault(sub["place"], []).append(subbox)
        self._stack(stacks, inner, columns)
        return Cell(step, rect, inner, inner, [b for s in stacks.values() for b in s])

    def _shares(self, place: str) -> bool:
        n = self.lay["number"]["place"]
        return "left" in n and place == "left-column" or "right" in n and place == "right-column"

    def _widen(self, box: Box, wide: float) -> None:
        if box.w < wide:
            box.items[0]["rect"][2] = _r(wide)
            box.w = wide

    def _stack(self, stacks: dict, inner, columns: dict) -> None:
        x, y, w, h = inner
        tops: dict[str, float] = {}
        order = sorted(stacks, key=lambda p: p in arrange.COLUMNS)
        for place in order:
            boxes = stacks[place]
            if isinstance(place, tuple):
                for b in boxes:
                    left, top, _w, _h = arrange.set_in(inner, b.w, b.h, place)
                    b.put(left, top)
                continue
            side = "left" if "left" in place else "right" if "right" in place else "mid"
            if place in arrange.COLUMNS:
                at = y + tops.get(side, 0.0)
                for b in boxes:
                    b.put(x if side == "left" else x + w - b.w, at)
                    at += b.h + b.gap
                continue
            beside = len(boxes) > 1 and boxes[0].name == "number" and h < 300 and side != "mid"
            tall = max(b.h for b in boxes[:2]) if beside else 0.0
            rest = boxes[2:] if beside else boxes
            total = tall + (boxes[0].gap if beside and rest else 0) + sum(b.h for b in rest) + sum(b.gap for b in rest[:-1])
            at = y if "top" in place else y + h - total if "bottom" in place else y + (h - total) / 2
            across = lambda b: x if side == "left" else x + w - b.w if side == "right" else x + (w - b.w) / 2
            if beside:
                a, b = boxes[0], boxes[1]
                if side == "left":
                    a.put(x, at)
                    b.put(x + a.w + a.gap, at)
                else:
                    a.put(x + w - a.w, at)
                    b.put(x + w - a.w - a.gap - b.w, at)
                at += tall + a.gap
            for b in rest:
                b.put(across(b), at)
                at += b.h + b.gap
            if "top" in place:
                tops[side] = max(tops.get(side, 0.0), at - y)

    def room(self, region) -> tuple:
        lay = self.lay["picture"]
        x, y, w, h = fitting.grown(region, -lay["padding"])
        fill = lay["size"] / 100
        if fill >= 1:
            return x, y, w, h
        spare_w, spare_h = w * (1 - fill) / 2, h * (1 - fill) / 2
        return x + spare_w, y + spare_h, w - 2 * spare_w, h - 2 * spare_h

    def side(self) -> str:
        place = self.lay["picture"]["place"]
        return place if isinstance(place, str) else "centre"

    def set_by_hand(self, cell: Cell, shot) -> fitting.Pose:
        x, y, w, h = cell.region
        across, down = self.lay["picture"]["place"]
        sw, sh = shot.size[0] * cell.scale, shot.size[1] * cell.scale
        hold = lambda v, low, size, own: min(max(low + v * size, low + own / 2), low + size - own / 2) if own <= size else low + size / 2
        return fitting.Pose(cell.scale, hold(across, x, w, sw), hold(down, y, h, sh))

    def fit(self, cell: Cell) -> float:
        with self.of_step(cell.step):
            return self._fit(cell)

    def _fit(self, cell: Cell) -> float:
        shot = cell.step.shot
        if shot is None:
            return 0.0
        room = self.room(cell.region)
        gap = float(self.lay["picture"]["gap"])
        walls = cell.walls(gap)
        key = (self.side(), *(round(v, 2) for r in [room, cell.region, *walls] for v in r))
        if key not in shot.fits:
            if len(shot.fits) > 32:
                shot.fits.clear()
            shot.fits[key] = fitting.largest(shot, room, walls, self.side()) or self._squeeze(cell, shot, gap)
        cell.fit = shot.fits[key]
        return cell.fit.scale

    def _squeeze(self, cell: Cell, shot, gap: float) -> fitting.Pose:
        free = fitting.carve(cell.region, cell.walls(gap))
        found = fitting.largest(shot, free, [], "centre")
        return found or fitting.Pose(0.2, free[0] + free[2] / 2, free[1] + free[3] / 2)

    def steps(self, runs: list) -> list[list[Cell]]:
        pages: list[list[Cell]] = []
        groups: list[tuple] = []
        for _first, chunk, size in runs:
            made = [self.cell(rect, step) for rect, step in zip(self.cells(size), chunk)]
            pages.append(made)
            for c in made:
                if not groups or groups[-1][0] != c.step.group:
                    groups.append((c.step.group, []))
                groups[-1][1].append(c)
        for _name, cells in groups:
            fits = [self.fit(c) for c in cells]
            for c, scale in zip(cells, fitting.scales(fits, self.lay["picture"]["zoom"])):
                c.scale = scale * (c.step.zoom or 1.0)
        return pages

    def callouts(self, cell: Cell, pose: fitting.Pose) -> tuple[fitting.Pose, list[dict]]:
        step, shot = cell.step, cell.step.shot
        wanted = [(d, "detail", n, False) for n, d in enumerate(step.details, 1)]
        if not step.details and self.s.get("auto_details"):
            found = self.small_part(cell, pose)
            if found:
                wanted.append((found, "detail", 0, True))
        wanted += [(d, "note", n, False) for n, d in enumerate(step.notes, 1)]
        boxes: list[tuple] = []
        for spec, kind, n, auto in wanted:
            box = self.detail_size(cell, spec) if kind == "detail" else self.note_box(spec)
            lay = self.lay["details" if kind == "detail" else "notes"]
            gap, place = float(lay["gap"]), spec.get("place") or lay["place"]
            walls = [b.rect for b in cell.boxes] + [b[1] for b in boxes]
            w, h = box[0], box[1]
            target = self.target(cell, spec, pose)
            got = None
            if not isinstance(place, str):
                boxes.append((spec, arrange.set_in(cell.inner, w, h, place), kind, n, auto))
                continue
            for k in (1.0, 0.86, 0.74):
                size = (w * k, h * k) if kind == "detail" else (w, h)
                got = fitting.free_spot(shot, pose, cell.region if place == "auto" else cell.inner, walls, *size, gap, target, place)
                if got or kind == "note":
                    break
            if got is None:
                got, moved = self._make_room(cell, shot, pose, walls, w, h, gap, place, target, AUTO_SCALES if auto else DETAIL_SCALES)
                if got is None and auto:
                    continue
                if got is None:
                    got = fitting.free_spot(shot, None, cell.inner, walls, w * 0.8 if kind == "detail" else w, h * 0.8 if kind == "detail" else h, 4.0, target, "auto") or fitting.anchor(cell.inner, w * 0.7, h * 0.7, "bottom-right")
                else:
                    pose = moved
            boxes.append((spec, got, kind, n, auto))
        items: list[dict] = []
        for spec, rect, kind, n, auto in boxes:
            items += self.detail(cell, spec, rect, pose, n, auto) if kind == "detail" else self.note(cell, spec, rect, pose, n)
        return pose, items

    def _make_room(self, cell, shot, pose, walls, w, h, gap, place, target, least) -> tuple:
        best, held = None, None
        if not isinstance(self.lay["picture"]["place"], str):
            return None, None
        places = arrange.EDGES if place == "auto" else (place,)
        spare = float(self.lay["picture"]["gap"])
        for p in places:
            rect = fitting.anchor(cell.region if place == "auto" else cell.inner, w, h, p)
            if any(fitting.meets(fitting.grown(rect, gap - 0.1), o) for o in walls):
                rect = fitting.free_spot(shot, None, cell.region if place == "auto" else cell.inner, walls, w, h, gap, None, p)
                if rect is None:
                    continue
            around = [fitting.grown(o, spare) for o in [*walls, rect]]
            got = fitting.place_at(shot, self.room(cell.region), around, pose.scale, self.side()) or fitting.largest(shot, self.room(cell.region), around, self.side(), pose.scale)
            if got is None or got.scale < pose.scale * least:
                continue
            away = math.hypot(rect[0] + w / 2 - target[0], rect[1] + h / 2 - target[1]) if target else 0.0
            rank = (round(got.scale / pose.scale, 1), -away)
            if best is None or rank > best:
                best, held = rank, (rect, got)
        return held or (None, None)

    def target(self, cell: Cell, spec: dict, pose: fitting.Pose) -> tuple | None:
        got = self.focus(cell, spec)
        return None if got is None else pose.page(cell.step.shot, got[0], got[1])

    def pointed(self, cell: Cell, spec: dict, pose: fitting.Pose, rect) -> tuple | None:
        shot = cell.step.shot
        if spec.get("scene") is not None or len(spec.get("parts") or []) < 2:
            return self.target(cell, spec, pose)
        spots = []
        for pid in spec["parts"]:
            box = shot.around([pid])
            if box:
                spots.append(pose.page(shot, (box[0] + box[2]) / 2, (box[1] + box[3]) / 2))
        cx, cy = rect[0] + rect[2] / 2, rect[1] + rect[3] / 2
        return min(spots, key=lambda p: math.hypot(p[0] - cx, p[1] - cy)) if spots else None

    def focus(self, cell: Cell, spec: dict) -> tuple | None:
        shot = cell.step.shot
        if spec.get("scene") is not None:
            x, y = shot.at(spec["scene"])
            return x, y, 0.0
        around = shot.around(spec.get("parts") or []) if spec.get("parts") else None
        if around is None:
            return None
        x0, y0, x1, y1 = around
        return (x0 + x1) / 2, (y0 + y1) / 2, max(x1 - x0, y1 - y0)

    def small_part(self, cell: Cell, pose: fitting.Pose) -> dict | None:
        shot = cell.step.shot
        if min(cell.region[2], cell.region[3]) < 230 or not shot.fresh_at or cell.step.zoom:
            return None
        if len(shot.fresh_at) > AUTO_MOST:
            return None
        sizes = {p: max(b[2] - b[0], b[3] - b[1]) for p, b in shot.fresh_at.items()}
        pid = min(sizes, key=lambda p: (round(sizes[p]), -shot.fresh_at[p][0]))
        seen = sizes[pid] * pose.scale
        if seen > AUTO_SMALL or sizes[pid] < 1:
            return None
        side = self.detail_size(cell, {})[0]
        zoom = min(4.0, 0.44 * side / seen)
        return {"parts": [pid], "zoom": round(zoom, 2)} if zoom >= 1.6 else None

    def detail_size(self, cell: Cell, spec: dict) -> tuple[float, float]:
        lay = self.lay["details"]
        side = min(cell.inner[2], cell.inner[3]) * (spec.get("size") or lay["size"]) / 100
        side = max(48.0 if min(self.w, self.h) > 400 else 34.0, side)
        return side, side + (lay["label"] * LINE + 3 if spec.get("label") else 0)

    def detail(self, cell: Cell, spec: dict, rect, pose: fitting.Pose, n: int, auto: bool) -> list[dict]:
        lay, shot = self.lay["details"], cell.step.shot
        round_ = (spec.get("shape") or lay["shape"]) == "round"
        focus = self.focus(cell, spec)
        if focus is None:
            return []
        x, y, w, h = rect
        side = min(w, h - (lay["label"] * LINE + 3) if spec.get("label") else h)
        zoom = float(spec.get("zoom") or 2.5)
        if focus[2] and focus[2] * pose.scale * zoom > side * 0.92 and not spec.get("spot"):
            zoom = max(1.15, side * 0.92 / (focus[2] * pose.scale))
        half = side / 2 / (zoom * pose.scale)
        px, py = pose.page(shot, focus[0], focus[1])
        ring = half * pose.scale
        tag = {"el": "detail", "detail": n, "auto": auto}
        color, weight = "accent" if not self.pale("accent") else "ink", 1.6 if self.heavy else 1.2
        box = (x + (w - side) / 2, y, side, side)
        corner = max(self.corner, 4.0)
        items = []
        if spec.get("line", True):
            bx, by = fitting.edge_of(box, px, py, round_)
            rx, ry = fitting.edge_of((px - ring, py - ring, 2 * ring, 2 * ring), bx, by, round_)
            if math.hypot(bx - rx, by - ry) > 3 and not fitting.meets(box, (px - 1, py - 1, 2, 2)):
                items += [_line(rx, ry, bx, by, "paper", weight + 2, **tag, halo=True), _line(rx, ry, bx, by, color, weight, leader=True, **tag)]
        small = (px - ring, py - ring, 2 * ring, 2 * ring)
        if round_:
            items += [_ellipse(small, stroke="paper", weight=weight + 2, **tag, halo=True), _ellipse(small, stroke=color, weight=weight, ring=True, **tag), _ellipse(box, fill="paper", **tag)]
        else:
            items += [_rect(small, stroke="paper", weight=weight + 2, corner=3.0, **tag, halo=True), _rect(small, stroke=color, weight=weight, corner=3.0, ring=True, **tag), _rect(box, fill="paper", corner=corner, **tag)]
        plane = (focus[0] - half, focus[1] - half, focus[0] + half, focus[1] + half)
        about = {"about": list(spec.get("parts") or [])} if auto else {}
        items.append(self.picture(box, shot, plane, **tag, **about, clip="round" if round_ else "rounded", corner=0.0 if round_ else corner, zoomed=round(zoom, 2)))
        items.append(_ellipse(box, stroke=color, weight=weight + 0.4, **tag) if round_ else _rect(box, stroke=color, weight=weight + 0.4, corner=corner, **tag))
        if spec.get("label"):
            told = measure.cut(spec["label"], max(w, side) * 1.2, lay["label"], self.face("text"), True)
            wide = measure.width(told, lay["label"], self.face("text"), True) + 4
            left = min(max(x + w / 2 - wide / 2, cell.inner[0]), cell.inner[0] + cell.inner[2] - wide)
            items.append(self.text(left, y + side + 3, told, lay["label"], w=wide, role="callout", bold=True, align="center", **tag))
        return items

    def pale(self, role: str) -> bool:
        a, b = self.s["palette"][role], self.s["palette"]["paper"]
        return sum(abs(int(a[i:i + 2], 16) - int(b[i:i + 2], 16)) for i in (1, 3, 5)) < 90

    def note_box(self, spec: dict) -> tuple[float, float, list[str]]:
        lay = self.lay["notes"]
        size, pad = lay["size"], lay["padding"]
        lines = measure.wrap(spec["text"], lay["width"] - 2 * pad, size, 0, self.face("text"))
        wide = max(measure.width(t, size, self.face("text")) for t in lines) + 2
        return wide + 2 * pad, len(lines) * size * 1.3 + 2 * pad, lines

    def note(self, cell: Cell, spec: dict, rect, pose: fitting.Pose, n: int) -> list[dict]:
        lay = self.lay["notes"]
        size, pad = lay["size"], lay["padding"]
        x, y, w, h = rect
        _w, _h, lines = self.note_box(spec)
        tag = {"el": "note", "note": n}
        color = "accent" if not self.pale("accent") else "ink"
        items = []
        target = self.pointed(cell, spec, pose, rect)
        if target and spec.get("arrow", True) and not fitting.meets(rect, (target[0] - 2, target[1] - 2, 4, 4)):
            bx, by = fitting.edge_of(rect, *target)
            items.append({"kind": "arrow", "from": [_r(bx), _r(by)], "to": [_r(target[0]), _r(target[1])], "stroke": color, "weight": 1.6 if self.heavy else 1.3, "head": 7.0, "halo": "paper"} | tag)
        items.append(_rect((x, y, w, h), fill="paper", stroke=color, weight=1.4 if self.heavy else 0.9, corner=min(max(self.corner, 2.0), 6.0), **tag))
        for i, line in enumerate(lines):
            items.append(self.text(x + pad, y + pad + i * size * 1.3, line, size, w=w - 2 * pad, role="note", **tag))
        return items

    def grips(self, cell: Cell, pose: fitting.Pose) -> list[dict]:
        """Where a person's own arrows lie, to take hold of; they are drawn with the picture and nothing of these is printed."""
        out = []
        for n, a in enumerate(cell.step.arrows, 1):
            ends = [pose.page(cell.step.shot, *cell.step.shot.at(a[k])) for k in ("from", "to")]
            (x0, y0), (x1, y1) = ends
            out.append(_rect((min(x0, x1) - 4, min(y0, y1) - 4, abs(x1 - x0) + 8, abs(y1 - y0) + 8), el="arrow", arrow=n, pick_only=True, ends=[[_r(x), _r(y)] for x, y in ends]))
        return out

    def close_up(self, cell: Cell) -> tuple[fitting.Pose, dict]:
        shot, gap = cell.step.shot, float(self.lay["picture"]["gap"])
        rect = fitting.carve(cell.region, cell.walls(gap))
        x0, y0, x1, y1 = shot.bounds
        focus = shot.around(shot.fresh) or shot.bounds
        half_w, half_h = rect[2] / 2 / cell.scale, rect[3] / 2 / cell.scale
        fx, fy = (focus[0] + focus[2]) / 2, (focus[1] + focus[3]) / 2
        fx = min(max(fx, x0 + half_w), x1 - half_w) if x1 - x0 > 2 * half_w else (x0 + x1) / 2
        fy = min(max(fy, y0 + half_h), y1 - half_h) if y1 - y0 > 2 * half_h else (y0 + y1) / 2
        cx, cy = rect[0] + rect[2] / 2, rect[1] + rect[3] / 2
        pose = fitting.Pose(cell.scale, cx - (fx - (x0 + x1) / 2) * cell.scale, cy + (fy - (y0 + y1) / 2) * cell.scale)
        return pose, self.picture(rect, shot, (fx - half_w, fy - half_h, fx + half_w, fy + half_h), main=True, clip="rounded", corner=max(self.corner, 2.0), scaled=round(pose.scale, 4))

    def step_page(self, cells: list[Cell], title: str, page_no: int, done: int) -> dict:
        items = self.decorate()
        for cell in cells:
            tag = {"step": cell.step.index or cell.step.number, "submodel": cell.step.submodel}
            own: list[dict] = []
            if self.s["frame"]:
                own.append(_rect(cell.rect, stroke="ink", weight=2.5 if self.heavy else 0.9, corner=self.corner, el="frame"))
            elif self.s["rules"] and len(cells) > 1 and cell is not cells[0]:
                own.append(_line(cell.rect[0], cell.rect[1] - 14.0 * min(1.0, self.k), cell.rect[0] + cell.rect[2], cell.rect[1] - 14.0 * min(1.0, self.k), "muted", 0.5, el="rule"))
            with self.of_step(cell.step):
                drawn, extra = self.pictured(cell)
            own.append(drawn)
            for b in cell.boxes:
                own += b.drawn()
            items += [i | tag for i in own + extra]
        items += self.folio(title, page_no, done)
        return {"kind": "steps", "steps": [{"number": c.step.number, "step": c.step.index or c.step.number, "submodel": c.step.submodel, "group": c.step.group} for c in cells], "items": items,
                "rooms": [{"step": c.step.index or c.step.number, "submodel": c.step.submodel, "room": [_r(v) for v in c.inner]} for c in cells]}

    def pictured(self, cell: Cell) -> tuple[dict, list]:
        shot, gap = cell.step.shot, float(self.lay["picture"]["gap"])
        if shot is None:
            x, y, w, h = self.room(fitting.carve(cell.region, cell.walls(gap)))
            k = min(w / SAMPLE[0], h / SAMPLE[1])
            return self.picture((x + (w - SAMPLE[0] * k) / 2, y + (h - SAMPLE[1] * k) / 2, SAMPLE[0] * k, SAMPLE[1] * k), None, None, main=True), []
        if cell.scale > cell.fit.scale * 1.02:
            pose, drawn = self.close_up(cell)
            return drawn, self.callouts(cell, pose)[1] + self.grips(cell, pose)
        if isinstance(self.lay["picture"]["place"], str):
            pose = fitting.place_at(shot, self.room(cell.region), cell.walls(gap), cell.scale, self.side()) or cell.fit
        else:
            pose = self.set_by_hand(cell, shot)
        pose, extra = self.callouts(cell, pose)
        x0, y0, x1, y1 = shot.bounds
        spare = BLEED / pose.scale
        return self.picture(pose.rect(shot, BLEED), shot, (x0 - spare, y0 - spare, x1 + spare, y1 + spare), main=True, scaled=round(pose.scale, 4)), extra + self.grips(cell, pose)

    def heading(self, text: str, size: float) -> dict:
        x, y, w, _h = self.content()
        told, size = measure.shrink(text, w, size, 10.0, self.face("display"), True)
        return self.text(x, y, told, size, w=w, role="title", font="display", bold=True, el="heading")

    def final_page(self, m: Manual, page_no: int) -> dict:
        items = self.decorate()
        x, y, w, h = self.content()
        head = max(14.0, 20.0 * self.k)
        items.append(self.heading("The finished model", head))
        top = y + head * LINE + self.gap
        room = h - (top - y)
        big, rest = m.finals[0], m.finals[1:]
        gap = self.gap
        fill = self.lay["picture"]["size"] / 100
        plans = []
        if not rest:
            plans.append(((x, top, w, room), []))
        else:
            n = len(rest)
            for share in (0.62, 0.68, 0.74):
                side, each = w * (1 - share) - gap, (room - gap * (n - 1)) / n
                plans.append(((x, top, w * share, room), [(x + w * share + gap, top + i * (each + gap), side, each) for i in range(n)]))
                low, across = room * (1 - share) - gap, (w - gap * (n - 1)) / n
                plans.append(((x, top, w, room * share), [(x + i * (across + gap), top + room * share + gap, across, low) for i in range(n)]))

        def reach(shot, box, k) -> float:
            size = shot.size if shot is not None else SAMPLE
            return min(box[2] * k / size[0], box[3] * k / size[1])

        best = max(plans, key=lambda p: reach(big, p[0], fill) * 1.6 + sum(reach(s, b, 0.8) for s, b in zip(rest, p[1])))
        for shot, box, k in [(big, best[0], fill), *[(s, b, 0.8) for s, b in zip(rest, best[1])]]:
            if shot is not big:
                items.append(_rect(box, stroke="ink" if self.heavy or self.s["frame"] else "muted", weight=1.5 if self.heavy else 0.6, corner=self.corner, el="frame"))
            items.append(self.centred(shot, box, k))
        items += self.folio(m.title, page_no)
        return {"kind": "final", "steps": [], "items": items}

    def centred(self, shot, box, fill: float, place: str = "centre", **more) -> dict:
        size = shot.size if shot is not None else SAMPLE
        k = min(box[2] * fill / size[0], box[3] * fill / size[1], fitting.SCALE_MAX * 1.2)
        rect = fitting.anchor(box, size[0] * k, size[1] * k, place)
        if shot is None:
            return self.picture(rect, None, None, main=True, **more)
        return self.whole(shot, rect, k, main=True, **more)

    def cover_page(self, m: Manual) -> dict:
        items = self.decorate()
        x, y, w, h = self.m, self.m, self.w - 2 * self.m, self.h - 2 * self.m
        kind = self.s["cover"]
        face = self.face("display")
        want = (30.0 if self.w < 400 else 46.0) * max(0.85, self.k)
        sub = max(7.5 if self.w < 400 else 10.0, 12.0 * self.k)
        inset = 20.0 if kind == "framed" and self.w > 400 else 10.0 if kind == "framed" else 0.0
        room = w - 2 * inset
        size = want
        lines = [m.title]
        while size > want * 0.5:
            lines = measure.wrap(m.title, room, size, 0, face, True)
            if len(lines) <= 2 and all(measure.width(t, size, face, True) <= room for t in lines):
                break
            size *= 0.92
        lines = measure.wrap(m.title, room, size, 3, face, True)
        align = "center" if kind == "framed" else "left"
        ink, quiet = ("light", "light") if kind == "band" else ("ink", "muted")
        if kind == "band" and self.s["palette"]["light"].lower() == self.s["palette"]["accent"].lower() or kind == "band" and self.bright("accent"):
            ink = quiet = "dark"
        at = y + (inset if kind == "framed" else 0.0) + (size * 0.1 if kind == "band" else 0.0)
        told = []
        for t in lines:
            told.append(self.text(x + inset, at, t, size, w=room, role="title", color=ink, font="display", bold=True, align=align, el="heading"))
            at += size * 1.12
        at += size * 0.12
        if kind in ("hero", "framed"):
            bar = 64.0 if self.w > 400 else 40.0
            told.append(_rect((x + inset if align == "left" else x + w / 2 - bar / 2, at, bar, 4), fill="accent", el="heading"))
            at += 4 + sub * 0.9
        under, sized = measure.shrink(m.subtitle, room, sub, sub * 0.7, self.face("text"))
        told.append(self.text(x + inset, at, under, sized, w=room, role="sub", color=quiet, align=align, el="heading"))
        at += sub * LINE
        if kind == "band":
            at += size * 0.45
            items.append(_rect((0, 0, self.w, at), fill="accent", el="heading"))
        elif kind == "framed":
            items.append(_rect((x, y, w, h), stroke="ink", weight=2.5 if self.heavy else 1.2, corner=self.corner, el="frame"))
        items += told
        foot = max(6.5, 9.0 * self.k)
        low = y + h - inset - foot * LINE
        top = at + self.gap
        box = (x + inset, top, room, low - self.gap - top)
        items.append(self.centred(m.cover, box, self.lay["picture"]["size"] / 100, slot="hero"))
        items.append(self.text(x + inset, low, measure.cut(m.credit, room, foot, self.face("text")), foot, w=room, role="folio", color="muted", align=align, el="credit"))
        return {"kind": "cover", "steps": [], "items": items}

    def bright(self, role: str) -> bool:
        c = self.s["palette"][role]
        return 0.299 * int(c[1:3], 16) + 0.587 * int(c[3:5], 16) + 0.114 * int(c[5:7], 16) > 170

    def bom_pages(self, m: Manual, start: int) -> list[dict]:
        x, y, w, h = self.content()
        k = self.k
        head = max(14.0, 20.0 * k)
        face = self.face("text")
        small_page = min(self.w, self.h) < 400
        size = max(7.0 if small_page else 9.0, 10.5 * k)
        small = size * 0.88
        gap = 16.0 if not small_page else 8.0
        wide = max((max(measure.width("%dx  %s" % (r.count, r.description or r.part), size, face, True), measure.width("%s · %s" % (r.number, r.colour), small, face)) for r in m.bom), default=80.0)
        need = min(w, max(120.0, min(wide, 230.0 * max(0.8, k)) + 8 + (76.0 if not small_page else 48.0) * max(0.75, k)))
        cols = max(1, min(4, int((w + gap) // (need + gap))))
        top = y + head * LINE + self.gap
        room = h - (top - y)
        least = max(size * LINE * 2 + 8, 34.0 * k)
        per = max(1, int(room // least)) * cols
        count = max(1, math.ceil(len(m.bom) / per))
        pages = []
        for p in range(count):
            rows = m.bom[p * per:(p + 1) * per]
            here = min(cols, max(1, len(rows))) if len(rows) > 3 or cols == 1 else min(cols, 2)
            while True:
                lines = max(1, math.ceil(len(rows) / here))
                deep = room / (per // cols) if count > 1 else min(78.0 * max(0.75, k), max(least, room / lines))
                col = (w - gap * (here - 1)) / here
                pic = deep - 10.0
                sizes = self._sizes(rows, pic, 2.0) if rows else []
                slots = [max(a for a, _b in sizes[i:i + lines]) for i in range(0, len(sizes), lines)]
                if here <= 1 or per * (here - 1) < len(rows) * cols or max(slots, default=0.0) + 10 + wide <= col:
                    break
                here -= 1
            items = self.decorate()
            items.append(self.heading("Parts list" + (" (continued)" if p else ""), head))
            total = "%d parts in %d kinds" % (m.parts, len(m.bom))
            if not p and measure.width("Parts list", head, self.face("display"), True) + measure.width(total, size, face) + 20 < w:
                wide = measure.width(total, size, face) + 2
                items.append(self.text(x + w - wide, y + head * LINE - size * LINE - 1, total, size, w=wide, role="sub", color="muted", align="right", el="heading"))
            for i, r in enumerate(rows):
                slot = slots[i // lines]
                cx, cy = x + (i // lines) * (col + gap), top + (i % lines) * deep
                pw, ph = sizes[i]
                items += self.part_picture(r, (cx + (slot - pw) / 2, cy + (deep - ph) / 2, pw, ph), "bom")
                tx = cx + slot + 8
                left = col - slot - 8
                mid = cy + (deep - size * LINE - small * LINE) / 2
                items.append(self.text(tx, mid, measure.cut("%dx  %s" % (r.count, r.description or r.part), left, size, face, True), size, w=left, role="callout", bold=True, el="bom"))
                under = " · ".join(t for t in (r.number, r.colour) if t)
                items.append(self.text(tx, mid + size * LINE, measure.cut(under, left, small, face), small, w=left, role="callout", color="muted", el="bom"))
            items += self.folio(m.title, start + p)
            pages.append({"kind": "parts", "steps": [], "items": items})
        return pages


def paginate(m: Manual, style: dict) -> dict:
    pager = Pager(style, m)
    runs = chunks(m.steps, int(style["per_page"]))
    pager.count = len(m.steps)
    pages = [pager.cover_page(m)]
    done = 0
    for cells in pager.steps(runs):
        done += len(cells)
        pages.append(pager.step_page(cells, m.title, len(pages) + 1, done))
    if m.finals and style.get("final_views", True):
        pages.append(pager.final_page(m, len(pages) + 1))
    pages.extend(pager.bom_pages(m, len(pages) + 1))
    slot = 0
    for n, page in enumerate(pages, 1):
        page["number"] = n
        for item in page["items"]:
            if item["kind"] != "image" or item["html_only"] or item["slot"] == "hero":
                continue
            slot += 1
            item["slot"] = "image%d" % slot
    return {"size": [pager.w, pager.h], "margin": pager.m, "pages": pages}
