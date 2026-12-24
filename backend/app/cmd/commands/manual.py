from __future__ import annotations

import os
from pathlib import Path

from app.cmd import anim_tools
from app.cmd.commands import play as play_commands
from app.cmd.registry import CommandError, Param, command, precheck
from app.core import settings
from app.doc import files, manual_layout
from app.manual import arrange, custom, formdesign, html, maker
from app.manual.book import Manual, Row, Step
from app.manual.pages import paginate
from app.services.picture import NO_WINDOW, broker

FORMATS = ("html", "formdesign", "fdes", "pdf")
DEFAULT_STYLE = "instruction"


def _style_list(doc, value: str) -> list[dict]:
    if not value:
        return [custom.kept(manual_layout.look(doc.model, doc.editing))]
    text = value.strip().lower()
    if text == "all":
        return custom.every()
    found = custom.get(text)
    if found is None:
        raise CommandError("style is one of %s, or all." % ", ".join(s["id"] for s in custom.every()))
    return [found]


def _folder(given: str) -> Path:
    try:
        where = files.resolve(given, "folder")
    except files.FileProblem as err:
        raise CommandError(str(err)) from None
    if not where.parent.is_dir():
        raise CommandError("folder: %s does not exist, so the manual's folder cannot be made in it." % where.parent)
    return where


def _style_card(s: dict) -> dict:
    return {"id": s["id"], "name": s["name"], "description": s["description"], "page": list(s["page"]), "steps_per_page": s["per_page"],
            "colours": {k: s["palette"][k] for k in ("paper", "ink", "accent", "tint")}, "custom": bool(s.get("custom")),
            "values": {k: (list(v) if isinstance(v, tuple) else v) for k, v in s.items() if k not in ("id", "name", "description", "custom", "tone", "theme")} | {"layout": arrange.of(s)}}


@command("manual.styles", "Manual Styles", "List the building manual styles, the built-in ones first (Instruction is the default) and then the person's custom styles: each one's id, name, what it looks like, its page size in points, how many steps go on a page, whether it is custom, and every value Customise can change.", kind="read")
def manual_styles(doc) -> dict:
    tool = formdesign.launcher(settings.store().get().get("formdesign_path"))
    return {
        "styles": [_style_card(s) for s in custom.every()],
        "default": DEFAULT_STYLE,
        "formdesign": str(tool) if tool else None,
    }


@command(
    "manual.style_save",
    "Save Manual Style",
    "Save a custom building manual style in the data folder: a copy of based_on (a style id; instruction when left out) with values changed. values may set palette (paper, ink, accent, accent2, muted, tint, dark, light as #rrggbb), highlight, page (letter, letter-wide, a4, a4-wide, a6, square, screen or [width, height] in points), per_page, columns, callout (top-left, left, right, bottom), number (big, serif, circle, badge, label, small), callout_look (pictures, list), projection (orthographic, perspective), look (shaded, flat), cover, fade, outline, explode, final_views, rules, grid, frame, part_numbers, display and text (sans, sans3, serif, mono or [family, weight]), scale, background, description, view (corner, back-corner, front, back, left, right, top, step), angle ({turn, tilt} in degrees, or null), flat, auto_details, and layout: where each page element goes and how large it is, as manual.layout_options lists them."
    " Saving an id that exists replaces it. Changes nothing in the model.",
    params=(
        Param("id", "string", "The style's id, letters, digits and dashes, such as my-booklet; not a built-in style's id.", True, 40),
        Param("name", "string", "The style's name as lists show it; the id when left out.", False, custom.NAME_MAX),
        Param("based_on", "string", "The style to start from; instruction when left out.", False, 40),
        Param("values", "object", "The values to change, by name, as this command's description lists them.", False),
    ),
    kind="file",
)
def style_save(doc, id: str, name=None, based_on=None, values=None) -> dict:
    try:
        made = custom.build(id, name or id, based_on, values)
    except custom.StyleProblem as err:
        raise CommandError(str(err)) from None
    path = custom.save(made)
    return {"style": _style_card(made | {"custom": True}), "file": str(path)}


@command("manual.style_delete", "Delete Manual Style", "Delete a custom building manual style from the data folder; built-in styles cannot be deleted. Changes nothing in the model.",
         params=(Param("id", "string", "The custom style's id.", True, 40),), kind="file")
def style_delete(doc, id: str) -> dict:
    try:
        gone = custom.delete(id)
    except custom.StyleProblem as err:
        raise CommandError(str(err)) from None
    if not gone:
        raise CommandError("id: there is no custom style %s." % id)
    return {"deleted": custom.slug(id)}


@command("manual.formdesign_sources", "FormDesign Brands and Templates", "List the Brands and templates in FormDesign's data folder (FORMDESIGN_DATA_DIR, else FormDesign in the home folder) that can start a custom manual style, each Brand with its colours. Reads only.", kind="read")
def formdesign_sources(doc) -> dict:
    return custom.sources()


@command(
    "manual.style_from_formdesign",
    "Manual Style from FormDesign",
    "Save a custom building manual style whose colours, type faces and page size come from a FormDesign Brand or template (manual.formdesign_sources lists them), on top of based_on (instruction when left out). FormDesign's eight colour roles are the manual's eight; its accent becomes the highlight of new parts and arrows. Reads FormDesign's files and writes only the style. Changes nothing in the model.",
    params=(
        Param("id", "string", "The new style's id.", True, 40),
        Param("name", "string", "The style's name; the Brand's or template's name when left out.", False, custom.NAME_MAX),
        Param("brand", "string", "A FormDesign Brand's name.", False, 80),
        Param("template", "string", "A FormDesign template's id, when no brand is given.", False, 200),
        Param("based_on", "string", "The style to start from; instruction when left out.", False, 40),
    ),
    kind="file",
)
def style_from_formdesign(doc, id: str, name=None, brand=None, template=None, based_on=None) -> dict:
    try:
        values = custom.from_formdesign(brand, template)
        values["description"] = "A custom style with the colours and type of FormDesign's %s." % (brand or template)
        made = custom.build(id, name or brand or template or id, based_on, values)
    except custom.StyleProblem as err:
        raise CommandError(str(err)) from None
    path = custom.save(made)
    return {"style": _style_card(made | {"custom": True}), "file": str(path), "from": {"brand": brand, "template": template}}


@command(
    "manual.make",
    "Make Building Manual",
    "Make step by step building instructions for the submodel being edited: a cover with the finished model, every step's picture (orthographic by default, the step's new parts outlined in the style's highlight colour, parts that go in from the side or below pulled out with an insertion arrow, sub-assemblies built first in a callout) with a callout of the parts that step adds (as pictures with counts, or as a list of count, name and colour, by style), a finished model page from three sides, and a parts list at the end, in one of the 14 built-in styles of manual.styles (Instruction when left out), in a custom style, or in all of them. Without a style it follows the look the model keeps (manual.look)."
    " When the submodel's manual layout is manual (manual.layout_mode), the manual follows it instead: its steps, the parts it pulls out with guide lines, the submodels it builds first on pages of their own, and its page breaks, steps a page and parts boxes."
    " Writes a folder holding the pictures and manual.html, which any browser shows and prints. With FormDesign found (manual.formdesign_status says where), also writes manual.fdes, an editable FormDesign document with real text, named styles, swatches and layers (manual.open_in_formdesign opens it), and manual.pdf. A manual.fdes or manual.pdf changed since FormBlocks made it is left alone and the new one is named manual-2. Needs the FormBlocks window open, which draws the pictures.",
    params=(
        Param("folder", "string", "The full path of the folder to write; made when it does not exist, in a folder that does.", True, 4096),
        Param("style", "string", "A style id from manual.styles, or all for every style, each in its own folder; the look the model keeps, else instruction, when left out.", False, 40),
        Param("title", "string", "The manual's title; the one the model keeps, else the submodel's title, when left out.", False, 120),
        Param("view", "string", "corner (the default), back-corner, front, back, left, right or top fitted to the model, step for each step's own camera, or current for the camera as the person left it.", False, 12),
        Param("formats", "array", "Which to make: html, formdesign (manual.fdes and manual.pdf), or fdes or pdf alone; all of them when left out, the FormDesign ones only when FormDesign is found.", False, 4, items="string", min_items=1),
        Param("part_pictures", "boolean", "Draw each part in its colour for the HTML callouts and parts list; true when left out.", False),
        Param("animation", "string", "A Play Build kind from play.kinds, such as rain or exploded, or the name or id of an animation saved in the model: also make a 1280 by 720 video of the build in the folder (MP4 with ffmpeg, else its frames) and show it at the top of manual.html; none when left out.", False, anim_tools.REF),
        Param("projection", "string", "orthographic or perspective for every picture; the style's own (orthographic in the built-in styles) when left out.", False, 12),
        Param("outline", "boolean", "Outline each step's new parts in the style's highlight colour; the style's own choice when left out.", False),
        Param("explode", "boolean", "Draw parts that go in from the side or below pulled out with an insertion arrow, and sub-assemblies in a callout; the style's own choice when left out.", False),
        Param("final_views", "boolean", "Add the finished model page, from the chosen view and two more; the style's own choice when left out.", False),
        Param("angle", "object", "The angle all pictures are drawn from, in place of the view's own: turn (degrees around the model, 0 from the front, 90 from the right) and tilt (degrees above it).", False),
        Param("flat", "boolean", "Draw front, back, left and right straight on; they have a slight tilt that shows the studs when left out.", False),
    ),
    kind="file",
)
def make(doc, folder: str, style=None, title=None, view=None, formats=None, part_pictures=None, animation=None, projection=None, outline=None, explode=None, final_views=None, angle=None, flat=None) -> dict:
    chosen = [(st, maker.options(st, view, angle, flat, projection, outline, explode, final_views, part_pictures)) for st in _style_list(doc, style)]
    playing = anim_tools.kind_or_animation(doc, animation, play_commands._kind) if animation else None
    where = _folder(folder)
    shown = chosen[0][1]["view"]
    asked = [f.strip().lower() for f in (formats or FORMATS)]
    if any(f not in FORMATS for f in asked):
        raise CommandError("formats are html, formdesign (both of its files), fdes and pdf.")
    endings = [e for e in (".fdes", ".pdf") if "formdesign" in asked or e[1:] in asked]
    tool = formdesign.launcher(settings.store().get().get("formdesign_path"))
    if formats and endings and tool is None:
        raise CommandError("formats: %s Ask for html only to go on without it." % formdesign.why_not())
    name = maker.title_for(doc, title if title is not None else manual_layout.look(doc.model, doc.editing).get("title"))
    laid = [(st, opts, maker.laid(doc, st, opts, name)) for st, opts in chosen]
    book = laid[0][2]["held"]
    where.mkdir(exist_ok=True)
    film = None
    if playing:
        look = play_commands._look(doc, None, None, None, None, "corner" if shown == "step" else shown)
        film = play_commands.render_video(doc, where / "video", playing, 1.0, 30, look, "build-%s.mp4" % anim_tools.stem(playing), False)
    made = []
    press = maker.Press(doc, where, laid)
    for st, opts, pages in laid:
        out = where if len(chosen) == 1 else where / st["id"]
        out.mkdir(exist_ok=True)
        full, _ = press.full(st, opts, pages, out)
        record = {"style": st["id"], "folder": str(out), "pages": len(full["pages"]), "written": []}
        if "html" in asked:
            page = out / "manual.html"
            movie = Path(os.path.relpath(film["video"], out)).as_posix() if film and film.get("video") else None
            page.write_text(html.render(full, st, name, movie), encoding="utf-8")
            record["written"].append(str(page))
        if endings and tool is not None:
            try:
                done = formdesign.make(full, st, name, out, endings)
                record["written"] += done["saved"]
                record["formdesign"] = done
            except (RuntimeError, OSError) as err:
                record["formdesign"] = {"error": str(err)}
        made.append(record)
    return {
        "title": name, "steps": len(book.steps), "parts": book.parts, "kinds": len(book.bom), "folder": str(where), "manuals": made,
        "formdesign": str(tool) if tool else None,
        "animation": film,
        "note": None if tool or not endings else "Only manual.html was written; print it from a browser for a PDF. %s" % formdesign.why_not(),
    }


@precheck("manual.make")
def make_first(doc, folder: str, style=None, title=None, view=None, formats=None, part_pictures=None, animation=None, projection=None, outline=None, explode=None, final_views=None, angle=None, flat=None) -> None:
    for st in _style_list(doc, style):
        maker.options(st, view, angle, flat, projection, outline, explode, final_views, part_pictures)
    _folder(folder)
    if animation:
        anim_tools.kind_or_animation(doc, animation, play_commands._kind)
    if not broker.window_open():
        raise CommandError(NO_WINDOW)


@command(
    "manual.install_templates",
    "Install Manual Templates",
    "Write the 14 built-in building manual styles and the person's custom styles into FormDesign's own templates, in its Templates/FormBlocks folder (FORMDESIGN_DATA_DIR, or FormDesign in the home folder), each as a short sample manual, so they appear in FormDesign's template gallery to start a manual by hand. Changes nothing in the model.",
    kind="file",
)
def install_templates(doc) -> dict:
    red = Row(2, "3001.dat", "3001", "Brick 2 x 4", "Red", "#c91a09", pictured=False)
    blue = Row(1, "3003.dat", "3003", "Brick 2 x 2", "Blue", "#0055bf", pictured=False)
    yellow = Row(4, "3023.dat", "3023", "Plate 1 x 2", "Yellow", "#f2cd37", pictured=False)
    white = Row(2, "3040.dat", "3040", "Slope 45 2 x 1", "White", "#ffffff", pictured=False)
    sample = Manual("Sample build", "Building instructions · 3 steps · 9 parts", [Step(1, rows=[red, blue]), Step(2, rows=[yellow]), Step(3, rows=[white])], [red, blue, yellow, white], 9, maker.CREDIT)
    written = []
    for st in custom.every():
        tpl = formdesign.template(paginate(sample, st), st, "Sample build")
        tpl["id"] = "formblocks-manual-%s" % st["id"]
        tpl["name"] = "Building Manual, %s" % st["name"]
        tpl["description"] = st["description"]
        written.append(str(formdesign.install(tpl)))
    return {"written": written, "folder": str(formdesign.data_dir() / "Templates" / "FormBlocks")}
