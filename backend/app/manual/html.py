from __future__ import annotations

from html import escape


def _box(rect) -> str:
    x, y, w, h = rect
    return "left:%spt;top:%spt;width:%spt;height:%spt" % (x, y, w, h)


def _colour(style: dict, role: str | None, hex_value: str | None = None) -> str:
    if hex_value:
        return hex_value
    if not role:
        return "transparent"
    return style["palette"].get(role, role)


def _told(item: dict) -> str:
    if item.get("main") and item.get("step"):
        return "Step %d" % item["step"]
    if item.get("main"):
        return "The finished model"
    return "A detail of step %d" % item["step"] if item.get("el") == "detail" and item.get("step") else ""


def _drawn(style: dict, item: dict, passes: list, head: float = 0.0) -> str:
    (x1, y1), (x2, y2) = item["from"], item["to"]
    size = ((x2 - x1) ** 2 + (y2 - y1) ** 2) ** 0.5 or 1.0
    ux, uy = (x2 - x1) / size, (y2 - y1) / size
    room = head + max(w for _c, w in passes) + 1
    left, top = min(x1, x2) - room, min(y1, y2) - room
    p = lambda x, y: "%.2f %.2f" % (x - left, y - top)
    deep = min(head, size * 0.6)
    shapes = []
    for role, weight in passes:
        colour = _colour(style, role)
        shapes.append('<path d="M%s L%s" stroke="%s" stroke-width="%s" stroke-linecap="round" fill="none"/>' % (p(x1, y1), p(x2 - ux * deep * 0.8, y2 - uy * deep * 0.8), colour, round(weight, 2)))
        if head:
            grow = round(weight - passes[-1][1], 2)
            shapes.append('<path d="M%s L%s L%s Z" fill="%s" stroke="%s" stroke-width="%s" stroke-linejoin="round"/>' % (
                p(x2, y2), p(x2 - ux * deep - uy * deep * 0.45, y2 - uy * deep + ux * deep * 0.45), p(x2 - ux * deep + uy * deep * 0.45, y2 - uy * deep - ux * deep * 0.45), colour, colour, grow))
    w, h = abs(x2 - x1) + 2 * room, abs(y2 - y1) + 2 * room
    return '<svg class="r" style="left:%.2fpt;top:%.2fpt;width:%.2fpt;height:%.2fpt" viewBox="0 0 %.2f %.2f">%s</svg>' % (left, top, w, h, w, h, "".join(shapes))


def _name(page: dict) -> str:
    if page.get("kind") != "steps":
        return {"cover": "Cover", "final": "The finished model", "parts": "Parts list"}.get(page.get("kind"), "Page %d" % page.get("number", 0))
    told = page["steps"]
    first, last = told[0], told[-1]
    group = "%s, " % first["group"] if first.get("group") else ""
    return "%sstep %d" % (group, first["number"]) if first is last else "%ssteps %d to %d" % (group, first["number"], last["number"])


def _item(style: dict, item: dict) -> str:
    kind = item["kind"]
    if item.get("fd_only"):
        return ""
    if kind == "rect":
        fill = _colour(style, item.get("fill"), item.get("hex"))
        border = "border:%spt solid %s;" % (item["weight"], _colour(style, item["stroke"])) if item.get("stroke") else ""
        return '<div class="r" style="%s;background:%s;%sborder-radius:%spt"></div>' % (_box(item["rect"]), fill, border, item.get("corner") or 0)
    if kind == "ellipse":
        border = "border:%spt solid %s;" % (item["weight"], _colour(style, item["stroke"])) if item.get("stroke") else ""
        return '<div class="r" style="%s;background:%s;%sborder-radius:50%%"></div>' % (_box(item["rect"]), _colour(style, item.get("fill")), border)
    if kind == "line":
        (x1, y1), (x2, y2) = item["from"], item["to"]
        if x1 != x2 and y1 != y2:
            return _drawn(style, item, [(item["stroke"], item["weight"])])
        w = max(abs(x2 - x1), item["weight"])
        h = max(abs(y2 - y1), item["weight"])
        return '<div class="r" style="left:%spt;top:%spt;width:%spt;height:%spt;background:%s"></div>' % (min(x1, x2), min(y1, y2), w, h, _colour(style, item["stroke"]))
    if kind == "arrow":
        passes = [(item["halo"], item["weight"] + 2.4)] if item.get("halo") else []
        return _drawn(style, item, [*passes, (item["stroke"], item["weight"])], item.get("head", 7.0))
    if kind == "image":
        if not item.get("src"):
            return ""
        clip = {"round": ";border-radius:50%", "rounded": ";border-radius:%spt" % (item.get("corner") or 0)}.get(item.get("clip"), "")
        return '<img src="%s" alt="%s" style="%s%s">' % (escape(item["src"], quote=True), escape(_told(item), quote=True), _box(item["rect"]), clip)
    if kind == "text":
        family = style["display"][1] if item["font"] == "display" else style["text"][1]
        css = "%s;font-family:%s;font-size:%spt;color:%s;text-align:%s;font-weight:%s%s" % (
            _box(item["rect"]), family, item["size"], _colour(style, item["color"]), item["align"], 700 if item["bold"] else 400,
            ";text-transform:uppercase;letter-spacing:0.06em" if item.get("caps") else "")
        return '<div class="t" style="%s">%s</div>' % (css, escape(item["text"]))
    return ""


def render(book: dict, style: dict, title: str, video: str | None = None) -> str:
    w, h = book["size"]
    paper = style["palette"]["paper"]
    pages = []
    if video:
        pages.append('<section class="watch"><video src="%s" controls preload="metadata" playsinline></video><p>Watch the build</p></section>' % escape(video, quote=True))
    links = []
    for n, page in enumerate(book["pages"], 1):
        body = "".join(_item(style, item) for item in page["items"])
        pages.append('<section class="page" id="page-%d">%s</section>' % (n, body))
        name = _name(page)
        links.append('<li><a href="#page-%d">%s</a></li>' % (n, escape(name[:1].upper() + name[1:])))
    return """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="FormBlocks">
<title>%(title)s</title>
<style>
@page { size: %(w)spt %(h)spt; margin: 0; }
html { background: #6b6b6b; scroll-behavior: smooth; }
body { margin: 0; padding: 16px 0; }
nav { position: fixed; inset: 0 auto 0 0; width: 184px; overflow: auto; background: #2a2a2c; color: #f2f2f2; font: 13px system-ui, sans-serif; }
nav strong { display: block; padding: 14px 14px 8px; }
nav ol { margin: 0; padding: 0 6px 14px; list-style: none; }
nav a { display: block; padding: 6px 8px; border-radius: 4px; color: inherit; text-decoration: none; }
nav a:hover, nav a:focus-visible { background: #47474b; }
main { padding-left: 184px; }
.page { scroll-margin-top: 8px; }
@media (max-width: 1100px) { nav { position: static; width: auto; max-height: 168px; margin: -16px 0 16px; } main { padding-left: 0; } }
.page { position: relative; width: %(w)spt; height: %(h)spt; margin: 0 auto 16px; overflow: hidden; background: %(paper)s; box-shadow: 0 2px 12px rgba(0, 0, 0, 0.35); }
.page .r, .page .t, .page img { position: absolute; box-sizing: border-box; }
.page .t { white-space: nowrap; line-height: 1.2; }
.page img { object-fit: contain; }
.watch { width: %(w)spt; margin: 0 auto 16px; color: #ffffff; font: 13px system-ui, sans-serif; text-align: center; }
.watch video { display: block; width: 100%%; border-radius: 4px; background: #000000; }
.watch p { margin: 6px 0 0; }
@media print {
  .watch, nav { display: none; }
  html { background: none; }
  body, main { padding: 0; }
  .page { margin: 0; box-shadow: none; break-after: page; break-inside: avoid; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page:last-child { break-after: auto; }
}
</style>
</head>
<body>
<nav aria-label="Pages"><strong>%(title)s</strong><ol>%(links)s</ol></nav>
<main>
%(pages)s
</main>
</body>
</html>
""" % {"title": escape(title), "links": "".join(links), "w": w, "h": h, "paper": paper, "pages": "\n".join(pages)}
