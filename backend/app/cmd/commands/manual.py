from __future__ import annotations

import os
from pathlib import Path

from app.cmd.commands import picture as pictures
from app.cmd.commands import play as play_commands
from app.cmd.registry import CommandError, Param, command, precheck
from app.core import settings
from app.doc import files, views
from app.manual import formdesign, html, styles
from app.manual.layout import Manual, Row, Step, paginate
from app.services import model_info
from app.services.picture import NO_WINDOW, PictureProblem, broker

WIDE_PX = 1800
PART_PX = 256
STEPS_MAX = 400
VIEWS = ("corner", "front", "back", "left", "right", "top", "step", "current")
FORMATS = ("html", "formdesign")
CREDIT = "Building instructions made with FormBlocks"


def _style_list(value: str) -> list[dict]:
    text = (value or "classic").strip().lower()
    if text == "all":
        return list(styles.STYLES)
    found = styles.get(text)
    if found is None:
        raise CommandError("style is one of %s, or all." % ", ".join(styles.IDS))
    return [found]


def _rows(model, key: str, first: int, last: int | None, labels_cache: dict) -> list[Row]:
    out = []
    for r in model_info.rows_for(model, key, first, last):
        value = r.get("colourValue") or "#999999"
        out.append(Row(int(r.get("count", 1)), r["part"], str(r.get("number") or r["part"]).removesuffix(".dat"), r.get("description") or r["part"], r.get("colourName") or "", value if str(value).startswith("#") else "#" + str(value), None, int(r.get("colour", 16))))
    return out


def _folder(given: str) -> Path:
    try:
        where = files.resolve(given, "folder")
    except files.FileProblem as err:
        raise CommandError(str(err)) from None
    if not where.parent.is_dir():
        raise CommandError("folder: %s does not exist, so the manual's folder cannot be made in it." % where.parent)
    return where


def _write(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def _part_picture(name: str, colour: int, revision: int) -> bytes:
    return broker.ask({"part": name, "colour": colour, "width": PART_PX, "height": PART_PX, "revision": revision})


def _gather(doc, title: str) -> Manual:
    key = doc.editing
    count = doc.model.step_count(key)
    if count > STEPS_MAX:
        raise CommandError("This submodel has %d steps; a manual holds at most %d." % (count, STEPS_MAX))
    cache: dict = {}
    steps = [Step(n, "", _rows(doc.model, key, n - 1, n, cache)) for n in range(1, count + 1)]
    bom = _rows(doc.model, key, 0, None, cache)
    total = sum(r.count for r in bom)
    sub = "Building instructions · %d steps · %d parts" % (count, total)
    return Manual(title, sub, "", steps, bom, total, CREDIT)


@command("manual.styles", "Manual Styles", "List the building manual styles: each one's id, name, what it looks like, its page size in points and how many steps go on a page.", kind="read")
def manual_styles(doc) -> dict:
    tool = formdesign.launcher(settings.store().get().get("formdesign_path"))
    return {
        "styles": [{"id": s["id"], "name": s["name"], "description": s["description"], "page": list(s["page"]), "steps_per_page": s["per_page"],
                    "colours": {k: s["palette"][k] for k in ("paper", "ink", "accent", "tint")}} for s in styles.STYLES],
        "formdesign": str(tool) if tool else None,
    }


@command(
    "manual.make",
    "Make Building Manual",
    "Make step by step building instructions for the submodel being edited: a cover with the finished model, every step's picture with the earlier steps faded and a callout of the parts that step adds (count, name, colour and, in the HTML, each part's picture), and a parts list at the end, in one of the 13 styles of manual.styles or in all of them."
    " Writes a folder holding the pictures and manual.html, which any browser shows and prints. With FormDesign found (Preferences, the formdesign_path setting, the FORMBLOCKS_FORMDESIGN variable, or formdesign on the PATH), also writes the manual as a FormDesign template and lays it out as manual.fdes, to open and edit in FormDesign, and manual.pdf. Needs the FormBlocks window open, which draws the pictures.",
    params=(
        Param("folder", "string", "The full path of the folder to write; made when it does not exist, in a folder that does.", True, 4096),
        Param("style", "string", "A style id from manual.styles, or all for every style, each in its own folder; classic when left out.", False, 40),
        Param("title", "string", "The manual's title; the submodel's title when left out.", False, 120),
        Param("view", "string", "corner (the default), front, back, left, right or top fitted to the model, step for each step's own camera, or current for the camera as the person left it.", False, 12),
        Param("formats", "array", "Which to make: html, formdesign, or both (the default; formdesign only when FormDesign is found).", False, 2, items="string", min_items=1),
        Param("part_pictures", "boolean", "Draw each part in its colour for the HTML callouts and parts list; true when left out.", False),
        Param("animation", "string", "A Play Build kind from play.kinds, such as rain or exploded: also make a 1280 by 720 video of the build in the folder (MP4 with ffmpeg, else its frames) and show it at the top of manual.html; none when left out.", False, 20),
    ),
    kind="file",
)
def make(doc, folder: str, style=None, title=None, view=None, formats=None, part_pictures=None, animation=None) -> dict:
    chosen = _style_list(style)
    playing = play_commands._kind(animation) if animation else None
    where = _folder(folder)
    shown = (view or "corner").strip().lower()
    if shown not in VIEWS:
        raise CommandError("view is one of %s." % ", ".join(VIEWS))
    asked = [f.strip().lower() for f in (formats or FORMATS)]
    if any(f not in FORMATS for f in asked):
        raise CommandError("formats are html and formdesign.")
    tool = formdesign.launcher(settings.store().get().get("formdesign_path"))
    if formats and "formdesign" in asked and tool is None:
        raise CommandError("formats: FormDesign was not found; set its folder in Preferences (formdesign_path), or ask for html only.")
    name = " ".join((title or views.title_of(doc.model.submodel(doc.editing)) or doc.model.name_of(doc.editing)).split())[:120] or "Untitled"
    book = _gather(doc, name)
    if not book.steps:
        raise CommandError("The submodel being edited has no steps to put in a manual.")
    where.mkdir(exist_ok=True)
    thumbs: dict[tuple[str, int], str] = {}
    if part_pictures is not False:
        for row in book.bom:
            if doc.model.find(row.part) is not None:
                continue
            target = where / "parts" / ("%s-%d.png" % (Path(row.part).stem, row.code))
            try:
                _write(target, _part_picture(row.part, row.code, doc.revision))
                thumbs[(row.part, row.code)] = target.relative_to(where).as_posix()
            except PictureProblem:
                pass
    film = None
    if playing:
        look = play_commands._look(doc, None, None, None, None, "corner" if shown == "step" else shown)
        film = play_commands.render_video(doc, where / "video", playing, 1.0, 30, look, "build-%s.mp4" % playing, False)
    drawn: dict[str, list[Path]] = {}
    made = []
    for st in chosen:
        aspect = paginate(book, st)["aspect"]
        width = WIDE_PX
        height = max(pictures.SIDE_MIN, min(pictures.SIDE_MAX, round(width / aspect)))
        key = "%dx%d-%s-%s-%s" % (width, height, st["background"], st["fade"], shown)
        if key not in drawn:
            box = where / "pictures" / key
            spec = pictures._spec(doc, width, height, None, st["background"], False, shown, st["fade"])
            files_drawn = []
            cover = box / "000-cover.png"
            _write(cover, pictures._draw(doc, spec, "all"))
            files_drawn.append(cover)
            for s in book.steps:
                target = box / ("%03d-step.png" % s.number)
                _write(target, pictures._draw(doc, pictures._step_pose(doc, spec, s.number) if shown == "step" else spec, s.number))
                files_drawn.append(target)
            drawn[key] = files_drawn
        out = where if len(chosen) == 1 else where / st["id"]
        out.mkdir(exist_ok=True)
        rel = lambda p: Path(os.path.relpath(p, out)).as_posix()
        per = Manual(book.title, book.subtitle, rel(drawn[key][0]),
                     [Step(s.number, rel(drawn[key][i + 1]), [_thumbed(r, thumbs, where, out) for r in s.rows]) for i, s in enumerate(book.steps)],
                     [_thumbed(r, thumbs, where, out) for r in book.bom], book.parts, book.credit)
        laid = paginate(per, st)
        record = {"style": st["id"], "folder": str(out), "pages": len(laid["pages"]), "written": []}
        if "html" in asked:
            page = out / "manual.html"
            movie = Path(os.path.relpath(film["video"], out)).as_posix() if film and film.get("video") else None
            page.write_text(html.render(laid, st, book.title, movie), encoding="utf-8")
            record["written"].append(str(page))
        if "formdesign" in asked and tool is not None:
            tpl = formdesign.template(laid, st, book.title)
            record["template"] = str(formdesign.install(tpl))
            try:
                done = formdesign.make(tool, tpl, drawn[key], book.title, [out / "manual.pdf", out / "manual.fdes"])
                record["written"] += [s["path"] for s in done.get("saved", [])]
                record["formdesign"] = {"filled": len(done.get("filled", [])), "warnings": done.get("warnings", [])[:5]}
            except (RuntimeError, OSError) as err:
                record["formdesign"] = {"error": str(err)}
        made.append(record)
    return {
        "title": book.title, "steps": len(book.steps), "parts": book.parts, "kinds": len(book.bom), "folder": str(where), "manuals": made,
        "formdesign": str(tool) if tool else None,
        "animation": film,
        "note": None if tool else "FormDesign was not found, so only manual.html was written; print it from a browser for a PDF, or set formdesign_path for .fdes and .pdf.",
    }


def _thumbed(row: Row, thumbs: dict, root: Path, out: Path) -> Row:
    got = thumbs.get((row.part, row.code))
    thumb = Path(os.path.relpath(root / got, out)).as_posix() if got else None
    return Row(row.count, row.part, row.number, row.description, row.colour, row.hex, thumb, row.code)


@precheck("manual.make")
def make_first(doc, folder: str, style=None, title=None, view=None, formats=None, part_pictures=None, animation=None) -> None:
    _style_list(style)
    _folder(folder)
    if animation:
        play_commands._kind(animation)
    if not broker.window_open():
        raise CommandError(NO_WINDOW)


@command(
    "manual.install_templates",
    "Install Manual Templates",
    "Write the 13 building manual styles into FormDesign's own templates, in its Templates/FormBlocks folder (FORMDESIGN_DATA_DIR, or FormDesign in the home folder), each as a short sample manual, so they appear in FormDesign's template gallery to start a manual by hand. Changes nothing in the model.",
    kind="file",
)
def install_templates(doc) -> dict:
    sample = Manual("Sample build", "Building instructions · 3 steps · 9 parts", "", [
        Step(1, "", [Row(2, "3001.dat", "3001", "Brick 2 x 4", "Red", "#c91a09"), Row(1, "3003.dat", "3003", "Brick 2 x 2", "Blue", "#0055bf")]),
        Step(2, "", [Row(4, "3023.dat", "3023", "Plate 1 x 2", "Yellow", "#f2cd37")]),
        Step(3, "", [Row(2, "3040.dat", "3040", "Slope 45 2 x 1", "White", "#ffffff")]),
    ], [Row(2, "3001.dat", "3001", "Brick 2 x 4", "Red", "#c91a09"), Row(1, "3003.dat", "3003", "Brick 2 x 2", "Blue", "#0055bf"), Row(4, "3023.dat", "3023", "Plate 1 x 2", "Yellow", "#f2cd37"), Row(2, "3040.dat", "3040", "Slope 45 2 x 1", "White", "#ffffff")], 9, CREDIT)
    written = []
    for st in styles.STYLES:
        tpl = formdesign.template(paginate(sample, st), st, "Sample build")
        tpl["id"] = "formblocks-manual-%s" % st["id"]
        tpl["name"] = "Building Manual, %s" % st["name"]
        tpl["description"] = st["description"]
        written.append(str(formdesign.install(tpl)))
    return {"written": written, "folder": str(formdesign.data_dir() / "Templates" / "FormBlocks")}
