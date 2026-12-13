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


def _item(style: dict, item: dict) -> str:
    kind = item["kind"]
    if item.get("fd_only"):
        return ""
    if kind == "rect":
        fill = _colour(style, item.get("fill"), item.get("hex"))
        border = "border:%spt solid %s;" % (item["weight"], _colour(style, item["stroke"])) if item.get("stroke") else ""
        return '<div class="r" style="%s;background:%s;%sborder-radius:%spt"></div>' % (_box(item["rect"]), fill, border, item.get("corner") or 0)
    if kind == "ellipse":
        return '<div class="r" style="%s;background:%s;border-radius:50%%"></div>' % (_box(item["rect"]), _colour(style, item["fill"]))
    if kind == "line":
        (x1, y1), (x2, y2) = item["from"], item["to"]
        w = max(abs(x2 - x1), item["weight"])
        h = max(abs(y2 - y1), item["weight"])
        return '<div class="r" style="left:%spt;top:%spt;width:%spt;height:%spt;background:%s"></div>' % (min(x1, x2), min(y1, y2), w, h, _colour(style, item["stroke"]))
    if kind == "image":
        if not item.get("src"):
            return ""
        return '<img src="%s" alt="" style="%s">' % (escape(item["src"]), _box(item["rect"]))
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
    for page in book["pages"]:
        body = "".join(_item(style, item) for item in page["items"])
        pages.append('<section class="page">%s</section>' % body)
    return """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="FormBlocks">
<title>%(title)s</title>
<style>
@page { size: %(w)spt %(h)spt; margin: 0; }
html { background: #6b6b6b; }
body { margin: 0; padding: 16px 0; }
.page { position: relative; width: %(w)spt; height: %(h)spt; margin: 0 auto 16px; overflow: hidden; background: %(paper)s; box-shadow: 0 2px 12px rgba(0, 0, 0, 0.35); }
.page .r, .page .t, .page img { position: absolute; box-sizing: border-box; }
.page .t { white-space: nowrap; overflow: hidden; line-height: 1.2; }
.page img { object-fit: contain; }
.watch { width: %(w)spt; margin: 0 auto 16px; color: #ffffff; font: 13px system-ui, sans-serif; text-align: center; }
.watch video { display: block; width: 100%%; border-radius: 4px; background: #000000; }
.watch p { margin: 6px 0 0; }
@media print {
  .watch { display: none; }
  html { background: none; }
  body { padding: 0; }
  .page { margin: 0; box-shadow: none; break-after: page; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
</style>
</head>
<body>
%(pages)s
</body>
</html>
""" % {"title": escape(title), "w": w, "h": h, "paper": paper, "pages": "\n".join(pages)}
