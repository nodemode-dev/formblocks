from __future__ import annotations

import time

from app.cmd.registry import CommandError, Param, command
from app.doc import manual_layout
from app.manual import arrange, custom, drawing, maker
from app.services.picture import NO_WINDOW, broker

WIDTH = 900
WAIT_MAX = 600.0
HIDDEN = ("shot", "plane", "part")

LOOK = (
    Param("style", "string", "A style id from manual.styles; the look kept in the model (manual.look) when style and values are left out, else instruction.", False, 40),
    Param("values", "object", "Style values to try without saving them, as manual.style_save takes them, on top of style.", False),
    Param("title", "string", "The manual's title; the one kept in the model, else the submodel's title, when left out.", False, 120),
    Param("view", "string", "corner, back-corner, front, back, left, right, top, step or current, as manual.make takes it; the style's own when left out.", False, 12),
    Param("angle", "object", "The angle all pictures are drawn from, in place of the view's own: turn (degrees around the model, 0 from the front, 90 from the right) and tilt (degrees above it).", False),
    Param("flat", "boolean", "Draw front, back, left and right straight on, without their slight tilt.", False),
    Param("projection", "string", "orthographic or perspective; the style's own when left out.", False, 12),
    Param("outline", "boolean", "Outline the new parts; the style's own when left out.", False),
    Param("explode", "boolean", "Pull parts out with insertion arrows; the style's own when left out.", False),
    Param("final_views", "boolean", "Add the finished model page; the style's own when left out.", False),
    Param("part_pictures", "boolean", "Draw the parts in the parts boxes; true when left out.", False),
)


def _style(style, values) -> dict:
    try:
        return custom.looked((style or "instruction").strip().lower(), values)
    except custom.StyleProblem as err:
        raise CommandError(str(err)) from None


def _laid(doc, given: dict) -> tuple[dict, dict, dict, str]:
    held = manual_layout.look(doc.model, doc.editing)
    st = custom.kept(held) if given.get("style") is None and given.get("values") is None else _style(given.get("style"), given.get("values"))
    opts = maker.options(st, given.get("view"), given.get("angle"), given.get("flat"), given.get("projection"), given.get("outline"), given.get("explode"), given.get("final_views"), given.get("part_pictures"))
    title = maker.title_for(doc, given.get("title") if given.get("title") is not None else held.get("title"))
    return st, opts, maker.laid(doc, st, opts, title), title


def _span(laid: dict, page, to) -> tuple[int, int]:
    count = len(laid["pages"])
    if page is None and to is None:
        return 1, count
    first = 1 if page is None else page
    if not 1 <= first <= count:
        raise CommandError("page is from 1 to %d, the pages of this manual." % count)
    last = first if to is None else min(to, count)
    if last < first:
        raise CommandError("to is not before page.")
    return first, last


@command(
    "manual.preview",
    "Preview Building Manual",
    "Lay the building manual of the submodel being edited out and answer its pages as manual.make would write them, without writing anything: the page count, where every step is, and for one page, a range or all of them every box, line, text and picture with its place in points. Pictures are drawn by the open window at screen size after the answer, page by page, and kept, so a second look at the same page, or another colour or type size, needs no new drawing; the window is told as each one is ready, and wait holds the answer until all of them are. A new preview stops the drawing of the one before, as manual.preview_cancel does. Changes nothing in the model.",
    params=(
        Param("page", "integer", "The first page to answer, from 1; every page when page and to are left out.", False),
        Param("to", "integer", "The last page to answer; page itself when left out.", False),
        Param("width", "integer", "How wide a page is shown, in pixels, 100 to 2400; 900 when left out. Pictures are drawn to fit it.", False),
        Param("draw", "boolean", "Draw the pictures that are missing; true when left out.", False),
        Param("wait", "boolean", "Answer only when the pictures are drawn; false when left out.", False),
        *LOOK,
    ),
    kind="read",
)
def preview(doc, page=None, to=None, width=None, draw=None, wait=None, **given) -> dict:
    began = time.monotonic()
    wide = WIDTH if width is None else width
    if not 100 <= wide <= 2400:
        raise CommandError("width is from 100 to 2400 pixels.")
    st, opts, laid, title = _laid(doc, given)
    first, last = _span(laid, page, to)
    artist = maker.Artist(doc, st, opts, wide / laid["size"][0])
    jobs: dict[str, dict] = {}
    pages = []
    for p in laid["pages"][first - 1:last]:
        items = []
        for item in p["items"]:
            out = {k: v for k, v in item.items() if k not in HIDDEN}
            got = artist.job(item)
            if got:
                jobs.setdefault(got[0], got[1])
                out["picture"] = got[0]
            items.append(out)
        pages.append({"number": p["number"], "kind": p["kind"], "steps": p["steps"], "items": items, "rooms": p.get("rooms", [])})
    missing = [pid for pid in jobs if not drawing.ready(pid)]
    if missing and draw is not False:
        if not broker.window_open():
            raise CommandError(NO_WINDOW)
        name, stamped = doc.model.name_of(doc.editing), maker.stamp(doc)
        job = drawing.queue.start([(pid, maker.spec_of(jobs[pid], name)) for pid in missing], doc.revision, lambda: maker.stamp(doc) == stamped)
        if wait:
            from app.cmd.commands.picture import _unlocked

            with _unlocked(doc):
                drawing.queue.wait(job, WAIT_MAX)
            missing = [pid for pid in missing if not drawing.ready(pid)]
    else:
        job = None
    waiting = set(missing)
    for p in pages:
        for item in p["items"]:
            if "picture" in item:
                item["ready"] = item["picture"] not in waiting
                item["src"] = "/api/manual/picture/%s" % item["picture"]
    return {
        "job": job, "title": title, "style": st["id"], "size": laid["size"], "margin": laid["margin"], "count": len(laid["pages"]), "from": first, "to": last, "width": wide,
        "palette": dict(st["palette"]), "fonts": {"display": st["display"][1], "text": st["text"][1]},
        "outline": [{"number": p["number"], "kind": p["kind"], "steps": p["steps"]} for p in laid["pages"]],
        "pages": pages, "pictures": len(jobs), "missing": len(missing), "error": drawing.queue.error if wait and missing else None, "ms": round((time.monotonic() - began) * 1000),
    }


@command("manual.preview_cancel", "Stop Manual Drawing", "Stop drawing the pictures of a manual preview, and stop a manual that is being made. Pictures already drawn are kept.",
         params=(Param("making", "boolean", "Also stop a manual that manual.make is writing; false when left out.", False),), kind="read")
def preview_cancel(doc, making=None) -> dict:
    if making:
        maker.stop_making()
    return {"stopped": drawing.queue.cancel(), "making": bool(making)}


@command("manual.layout_options", "Manual Layout Options", "List every page element a manual style can place and size (values.layout of manual.style_save) with its choices or its smallest and largest value and its default, and the views, places, shapes and zooms of a step's own view, details and notes. Reads only.", kind="read")
def layout_options(doc) -> dict:
    return {"layout": arrange.options(), "views": list(maker.VIEWS), "places": list(arrange.AUTO), "shapes": list(arrange.SHAPES),
            "zoom": {"from": manual_layout.ZOOM_MIN, "to": manual_layout.ZOOM_MAX}, "detail_zoom": {"from": manual_layout.DETAIL_MIN, "to": manual_layout.DETAIL_MAX},
            "detail_size": {"from": arrange.RANGES["details.size"][0], "to": arrange.RANGES["details.size"][1]}, "note_letters": manual_layout.NOTE_MAX, "label_letters": manual_layout.LABEL_MAX}


@command(
    "manual.pick",
    "Point at a Manual Page",
    "Answer what is under a point of a manual page: the step, the part drawn there and the place on it, in LDraw axes and in the window's scene axes, to put a detail callout or a note on; where the picture is the step's own or its sub-assembly box (where), the room the part takes on the page in points (around) and the points to an LDU there (scale). The point is in points from the page's top left corner, on the page as manual.preview answers it with the same style values and view. Reads only.",
    params=(
        Param("page", "integer", "The page, from 1.", True),
        Param("x", "number", "How far from the page's left edge, in points.", True),
        Param("y", "number", "How far from the page's top edge, in points.", True),
        *LOOK,
    ),
    kind="read",
)
def pick(doc, page: int, x: float, y: float, **given) -> dict:
    _st, _opts, laid, _title = _laid(doc, given)
    first, _last = _span(laid, page, None)
    items = laid["pages"][first - 1]["items"]
    under = next((i for i in reversed(items) if "rect" in i and i.get("el") not in ("frame", "grid") and i["rect"][0] <= x <= i["rect"][0] + i["rect"][2] and i["rect"][1] <= y <= i["rect"][1] + i["rect"][3]), None)
    seen = [i for i in items if i["kind"] == "image" and (i.get("main") or i.get("el") == "sub") and i.get("shot") is not None and i["rect"][0] <= x <= i["rect"][0] + i["rect"][2] and i["rect"][1] <= y <= i["rect"][1] + i["rect"][3]]
    out = {"page": first, "element": under.get("el") if under else None, "step": under.get("step") if under else None, "submodel": under.get("submodel") if under else None,
           "detail": under.get("detail") if under else None, "note": under.get("note") if under else None, "arrow": under.get("arrow") if under else None, "part": None, "spot": None, "scene": None, "where": None, "around": None, "scale": None}
    if not seen:
        return out
    item = seen[-1]
    out["step"], out["submodel"] = item.get("step"), item.get("submodel")
    left, top, w, h = item["rect"]
    x0, y0, x1, y1 = item["plane"]
    got = item["shot"].nearest(x0 + (x - left) / w * (x1 - x0), y1 - (y - top) / h * (y1 - y0))
    if got:
        pid, point = got
        out.update(part=pid, spot=item["shot"].body.from_scene(point), scene=[round(float(c), 3) + 0.0 for c in point])
        box, k = item["shot"].around([pid]), w / (x1 - x0)
        out.update(where="sub" if item["el"] == "sub" else "picture", scale=round(k, 5),
                   around=[round(v, 2) for v in (left + (box[0] - x0) * k, top + (y1 - box[3]) * k, (box[2] - box[0]) * k, (box[3] - box[1]) * k)] if box else None)
    return out
