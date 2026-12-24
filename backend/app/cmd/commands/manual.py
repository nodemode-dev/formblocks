from __future__ import annotations

import os
from pathlib import Path

import numpy as np

from app.cmd import anim_tools
from app.cmd.commands import build as build_commands
from app.cmd.commands import picture as pictures
from app.cmd.commands import play as play_commands
from app.cmd.registry import CommandError, Param, command, precheck
from app.core import config, settings
from app.doc import files, manual_layout, partslist, views
from app.manual import custom, explode, formdesign, html, styles
from app.manual.layout import Manual, Row, Step, paginate
from app.mesh import scene
from app.services import connect_host, model_info
from app.services.picture import NO_WINDOW, PictureProblem, broker

WIDE_PX = 1800
PART_PX = 256
STEPS_MAX = 400
VIEWS = ("corner", "back-corner", "front", "back", "left", "right", "top", "step", "current")
FORMATS = ("html", "formdesign")
CREDIT = "Building instructions made with FormBlocks"
DEFAULT_STYLE = "instruction"
PROJECTIONS = ("orthographic", "perspective")
FINAL_VIEWS = ("corner", "back-corner", "top")


def _style_list(value: str) -> list[dict]:
    text = (value or DEFAULT_STYLE).strip().lower()
    if text == "all":
        return custom.every()
    found = custom.get(text)
    if found is None:
        raise CommandError("style is one of %s, or all." % ", ".join(s["id"] for s in custom.every()))
    return [found]


def _switch(value, given, field: str):
    if value is None:
        return given
    if not isinstance(value, bool):
        raise CommandError("%s is true or false." % field)
    return value


def _plans(doc) -> dict:
    edges, everyone = build_commands._joins(doc)
    boxes = {pid: connect_host._box_of(p.shape.bounds, p.pose) for pid, p in everyone.items()}
    out, earlier = {}, set()
    for n, st in enumerate(doc.model.submodel(doc.editing)["steps"], 1):
        items = [i for i in st["items"] if isinstance(i, str)]
        out[n] = explode.plan_step(edges, everyone, boxes, [i for i in items if i in everyone], set(earlier))
        earlier.update(items)
    return out


def _facing(shown: str, plan) -> str:
    if shown != "corner" or plan is None or plan.along is None:
        return shown
    a = plan.along
    scene = (a[0], -a[1], -a[2])
    eye = (-1.0, 0.85, 1.0)
    size = sum(c * c for c in eye) ** 0.5
    return "back-corner" if abs(sum(scene[i] * eye[i] for i in range(3)) / size) > 0.9 else shown


def _row(r: dict) -> Row:
    value = r.get("colourValue") or "#999999"
    return Row(int(r.get("count", 1)), r["part"], str(r.get("number") or r["part"]).removesuffix(".dat"), r.get("description") or r["part"], r.get("colourName") or "", value if str(value).startswith("#") else "#" + str(value), None, int(r.get("colour", 16)))


def _rows(model, key: str, first: int, last: int | None, labels_cache: dict) -> list[Row]:
    return [_row(r) for r in model_info.rows_for(model, key, first, last)]


def _rows_of(model, key: str, pids: list, whole: set) -> list[Row]:
    found: dict = {}

    def add(name: str, colour: int, holder: str, use) -> None:
        entry = found.setdefault((name.lower(), colour), partslist.Tally(use=use))
        entry.count += 1
        entry.holders[holder] = None

    for pid in pids:
        p = model.placement(pid)
        inner = model.find(p["part"])
        if inner is None:
            add(p["part"], p["colour"], pid, None)
        elif inner in whole:
            add(model.name_of(inner), p["colour"], pid, inner)
        else:
            for part, colour in partslist.names(model, inner, p["colour"], (key,)):
                add(part, colour, pid, None)
    return [_row(r) for r in partslist.rows(model, found, model_info.Labels())]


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


def _gather_manual(doc, title: str, layout: dict) -> tuple[Manual, list[dict]]:
    m, key = doc.model, doc.editing
    used = manual_layout.uses(m, key)
    whole = set(layout["callouts"])
    count = m.step_count(key)
    steps: list[Step] = []
    recipes: list[dict] = []
    shown: list[str] = []
    number = 0
    for s in layout["steps"]:
        if not s["parts"]:
            continue
        for sub in layout["callouts"]:
            if used[sub][0] not in s["parts"]:
                continue
            inner = manual_layout.active(m, sub)
            runs = [x for x in (inner["steps"] if inner else [manual_layout.new_step(p) for p in manual_layout.auto_steps(m, sub)]) if x["parts"]]
            name = views.title_of(m.submodel(sub)) or m.name_of(sub)
            seen: list[str] = []
            for j, x in enumerate(runs, 1):
                seen += x["parts"]
                steps.append(Step(j, "", _rows_of(m, sub, x["parts"], set()) if x["parts_list"] else [], None, name, x["break"], x["per_page"]))
                recipes.append({"path": sub, "shown": list(seen), "fresh": list(x["parts"]), "marks": x["explode"], "inset": None, "camera": min(j, m.step_count(sub))})
        number += 1
        shown += s["parts"]
        inset = next((sub for sub in layout["callouts"] if used[sub][0] in s["parts"]), None)
        steps.append(Step(number, "", _rows_of(m, key, s["parts"], whole) if s["parts_list"] else [], None, None, s["break"], s["per_page"]))
        recipes.append({"path": None, "shown": list(shown), "fresh": list(s["parts"]), "earlier": shown[: len(shown) - len(s["parts"])], "marks": s["explode"], "inset": inset, "camera": min(number, count)})
    if not steps:
        raise CommandError("The manual layout of %s has no parts in any step." % m.name_of(key))
    bom = _rows(m, key, 0, None, {})
    total = sum(r.count for r in bom)
    sub_title = "Building instructions · %d steps · %d parts" % (number, total)
    return Manual(title, sub_title, "", steps, bom, total, CREDIT), recipes


def _enter(doc, base: list, sub: str | None) -> str | None:
    doc.view["editing"] = list(base) + ([sub] if sub else [])
    doc.view["selection"] = []
    doc._bump({})
    return sub


def _chain(model, path: list) -> tuple:
    turn, move = np.eye(3), np.zeros(3)
    for outer, inner in zip(path, path[1:]):
        found = manual_layout.uses(model, outer).get(inner)
        if not found:
            break
        p = model.placement(found[0])
        move = turn @ np.array(p["position"], dtype=float) + move
        turn = turn @ np.array(p["rotation"], dtype=float).reshape(3, 3)
    return turn, move


def _in_scene(v) -> list:
    return [round(float(c), 3) + 0.0 for c in scene.to_scene(np.array([v], dtype=float))[0]]


def _boxes(doc) -> dict:
    _edges, everyone = build_commands._joins(doc)
    return {pid: connect_host._box_of(p.shape.bounds, p.pose) for pid, p in everyone.items()}


def _marked(model, marks: list, boxes: dict, turn, move) -> tuple:
    plan = explode.Plan()
    guides = []
    for g in marks:
        axis = np.array(g["axis"], dtype=float)
        found = [boxes[pid] for pid in g["parts"] if boxes.get(pid)]
        if found:
            low = np.min([b[0] for b in found], axis=0)
            high = np.max([b[1] for b in found], axis=0)
        else:
            low = high = np.min([model.placement(pid)["position"] for pid in g["parts"]], axis=0)
        dist = float(g.get("distance") or explode._reach((tuple(low), tuple(high)), tuple(axis)))
        shift = axis * dist
        tip = (low + high) / 2 - axis * 0.5 * float(np.abs(axis) @ (high - low))
        for pid in g["parts"]:
            plan.offsets[pid] = _in_scene(turn @ shift)
        at = lambda k: _in_scene(turn @ (tip + shift * k) + move)
        plan.arrows.append({"from": at(0.85), "to": at(0.1)})
        guides.append({"from": at(1.0), "to": at(0.0)})
        plan.along = plan.along or tuple(turn @ axis)
    return plan, guides


def _manual_plans(doc, recipes: list[dict]) -> dict:
    edges, everyone = build_commands._joins(doc)
    boxes = {pid: connect_host._box_of(p.shape.bounds, p.pose) for pid, p in everyone.items()}
    return {i: explode.plan_step(edges, everyone, boxes, [p for p in r["fresh"] if p in everyone], set(r["earlier"]))
            for i, r in enumerate(recipes) if r["path"] is None and not r["marks"]}


def _sub_picture(doc, st: dict, facing: str, look: dict, plan, step) -> bytes:
    side = pictures._spec(doc, 900, 900, None, st["background"], False, facing if facing != "step" else "corner", False)
    return pictures._draw(doc, side | {"manual": look | {"only": plan.sub["only"], "offsets": plan.sub["offsets"], "arrows": plan.sub["arrows"], "outline": None}}, step)


def _draw_steps(doc, book: Manual, recipes: list | None, plans: dict, box: Path, files_drawn: list, size: tuple, st: dict, shown: str, look: dict, ink) -> dict:
    width, height = size
    sub_files: dict = {}
    if recipes is None:
        spec = pictures._spec(doc, width, height, None, st["background"], False, shown, st["fade"])
        for i, s in enumerate(book.steps):
            plan = plans.get(s.number)
            facing = _facing(shown, plan)
            base = pictures._spec(doc, width, height, None, st["background"], False, facing, st["fade"]) if facing != shown else spec
            posed = pictures._step_pose(doc, base, s.number) if shown == "step" else base
            target = box / ("%03d-step.png" % s.number)
            _write(target, pictures._draw(doc, posed | {"manual": look | {"outline": ink} | (plan.as_spec() if plan else {})}, s.number))
            files_drawn.append(target)
            if plan is not None and plan.sub:
                callout = box / ("%03d-sub.png" % s.number)
                _write(callout, _sub_picture(doc, st, facing, look, plan, s.number))
                sub_files[i] = callout
        return sub_files
    base = list(doc.view["editing"])
    current = None
    insets: dict = {}
    places: dict = {}
    try:
        for i, (s, r) in enumerate(zip(book.steps, recipes)):
            sub = r["inset"]
            if sub and sub not in insets:
                current = _enter(doc, base, sub)
                target = box / ("%03d-inset.png" % (i + 1))
                side = pictures._spec(doc, 900, 900, None, st["background"], False, "corner" if shown in ("step", "current") else shown, False, alone=True)
                _write(target, pictures._draw(doc, side | {"manual": look | {"outline": None}}, "all"))
                insets[sub] = target
            if r["path"] != current:
                current = _enter(doc, base, r["path"])
            plan, guides = None, []
            if r["marks"]:
                if current not in places:
                    places[current] = (_boxes(doc), *_chain(doc.model, base + ([current] if current else [])))
                boxes, turn, move = places[current]
                plan, guides = _marked(doc.model, r["marks"], boxes, turn, move)
            elif current is None:
                plan = plans.get(i)
            facing = _facing(shown, plan)
            view = "corner" if current is not None and facing in ("step", "current") else facing
            spec = pictures._spec(doc, width, height, None, st["background"], False, view, st["fade"], alone=current is not None)
            posed = pictures._step_pose(doc, spec, r["camera"]) if view == "step" else spec
            manual = look | {"outline": ink} | (plan.as_spec() if plan else {}) | {"shown": r["shown"], "fresh": r["fresh"], "guides": guides}
            target = box / ("%03d-step.png" % (i + 1))
            _write(target, pictures._draw(doc, posed | {"manual": manual}, "all"))
            files_drawn.append(target)
            if sub:
                sub_files[i] = insets[sub]
            elif plan is not None and plan.sub:
                callout = box / ("%03d-sub.png" % (i + 1))
                _write(callout, _sub_picture(doc, st, facing, look, plan, "all"))
                sub_files[i] = callout
    finally:
        if current is not None:
            _enter(doc, base, None)
    return sub_files


def _style_card(s: dict) -> dict:
    return {"id": s["id"], "name": s["name"], "description": s["description"], "page": list(s["page"]), "steps_per_page": s["per_page"],
            "colours": {k: s["palette"][k] for k in ("paper", "ink", "accent", "tint")}, "custom": bool(s.get("custom")),
            "values": {k: (list(v) if isinstance(v, tuple) else v) for k, v in s.items() if k not in ("id", "name", "description", "custom", "tone", "theme")}}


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
    "Save a custom building manual style in the data folder: a copy of based_on (a style id; instruction when left out) with values changed. values may set palette (paper, ink, accent, accent2, muted, tint, dark, light as #rrggbb), highlight, page (letter, letter-wide, a4, a4-wide, a6, square, screen or [width, height] in points), per_page, columns, callout (top-left, left, right, bottom), number (big, serif, circle, badge, label, small), callout_look (pictures, list), projection (orthographic, perspective), look (shaded, flat), cover, fade, outline, explode, final_views, rules, grid, frame, part_numbers, display and text (sans, sans3, serif, mono or [family, weight]), scale, background and description."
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
    "Make step by step building instructions for the submodel being edited: a cover with the finished model, every step's picture (orthographic by default, the step's new parts outlined in the style's highlight colour, parts that go in from the side or below pulled out with an insertion arrow, sub-assemblies built first in a callout) with a callout of the parts that step adds (as pictures with counts, or as a list of count, name and colour, by style), a finished model page from three sides, and a parts list at the end, in one of the 14 built-in styles of manual.styles (Instruction when left out), in a custom style, or in all of them."
    " When the submodel's manual layout is manual (manual.layout_mode), the manual follows it instead: its steps, the parts it pulls out with guide lines, the submodels it builds first on pages of their own, and its page breaks, steps a page and parts boxes."
    " Writes a folder holding the pictures and manual.html, which any browser shows and prints. With FormDesign found (Preferences, the formdesign_path setting, the FORMBLOCKS_FORMDESIGN variable, or formdesign on the PATH), also writes the manual as a FormDesign template and lays it out as manual.fdes, to open and edit in FormDesign, and manual.pdf. Needs the FormBlocks window open, which draws the pictures.",
    params=(
        Param("folder", "string", "The full path of the folder to write; made when it does not exist, in a folder that does.", True, 4096),
        Param("style", "string", "A style id from manual.styles, or all for every style, each in its own folder; instruction when left out.", False, 40),
        Param("title", "string", "The manual's title; the submodel's title when left out.", False, 120),
        Param("view", "string", "corner (the default), back-corner, front, back, left, right or top fitted to the model, step for each step's own camera, or current for the camera as the person left it.", False, 12),
        Param("formats", "array", "Which to make: html, formdesign, or both (the default; formdesign only when FormDesign is found).", False, 2, items="string", min_items=1),
        Param("part_pictures", "boolean", "Draw each part in its colour for the HTML callouts and parts list; true when left out.", False),
        Param("animation", "string", "A Play Build kind from play.kinds, such as rain or exploded, or the name or id of an animation saved in the model: also make a 1280 by 720 video of the build in the folder (MP4 with ffmpeg, else its frames) and show it at the top of manual.html; none when left out.", False, anim_tools.REF),
        Param("projection", "string", "orthographic or perspective for every picture; the style's own (orthographic in the built-in styles) when left out.", False, 12),
        Param("outline", "boolean", "Outline each step's new parts in the style's highlight colour; the style's own choice when left out.", False),
        Param("explode", "boolean", "Draw parts that go in from the side or below pulled out with an insertion arrow, and sub-assemblies in a callout; the style's own choice when left out.", False),
        Param("final_views", "boolean", "Add the finished model page, from the front corner, the back corner and above; the style's own choice when left out.", False),
    ),
    kind="file",
)
def make(doc, folder: str, style=None, title=None, view=None, formats=None, part_pictures=None, animation=None, projection=None, outline=None, explode=None, final_views=None) -> dict:
    chosen = _style_list(style)
    if projection is not None and projection not in PROJECTIONS:
        raise CommandError("projection is orthographic or perspective.")
    laid_out = manual_layout.active(doc.model, doc.editing)
    exploding = any(_switch(explode, s.get("explode", True), "explode") for s in chosen)
    plans = _plans(doc) if exploding and laid_out is None else {}
    playing = anim_tools.kind_or_animation(doc, animation, play_commands._kind) if animation else None
    where = _folder(folder)
    shown = (view or "corner").strip().lower()
    if shown not in VIEWS:
        raise CommandError("view is one of %s." % ", ".join(VIEWS))
    asked = [f.strip().lower() for f in (formats or FORMATS)]
    if any(f not in FORMATS for f in asked):
        raise CommandError("formats are html and formdesign.")
    tool = formdesign.launcher(settings.store().get().get("formdesign_path"))
    if formats and "formdesign" in asked and config.is_mobile():
        raise CommandError(config.not_on_android("Laying out a manual with FormDesign") + " Ask for html only here.")
    if formats and "formdesign" in asked and tool is None:
        raise CommandError("formats: FormDesign was not found; set its folder in Preferences (formdesign_path), or ask for html only.")
    name = " ".join((title or views.title_of(doc.model.submodel(doc.editing)) or doc.model.name_of(doc.editing)).split())[:120] or "Untitled"
    recipes = None
    if laid_out is None:
        book = _gather(doc, name)
    else:
        book, recipes = _gather_manual(doc, name, laid_out)
        if exploding:
            plans = _manual_plans(doc, recipes)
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
        film = play_commands.render_video(doc, where / "video", playing, 1.0, 30, look, "build-%s.mp4" % anim_tools.stem(playing), False)
    drawn: dict[str, list[Path]] = {}
    made = []
    subs: dict[str, dict] = {}
    finals: dict[str, list[Path]] = {}
    for st in chosen:
        aspect = paginate(book, st)["aspect"]
        width = WIDE_PX
        height = max(pictures.SIDE_MIN, min(pictures.SIDE_MAX, round(width / aspect)))
        ortho = (projection or st.get("projection", "orthographic")) == "orthographic"
        lined = _switch(outline, st.get("outline", True), "outline")
        pulled = _switch(explode, st.get("explode", True), "explode")
        ending = _switch(final_views, st.get("final_views", True), "final_views")
        look = {"orthographic": ortho, "flat": st.get("look") == "flat", "paper": st["palette"]["paper"]}
        ink = st.get("highlight", "#e3000b")
        key = "%dx%d-%s-%s-%s-%s-%s-%s-%s-%s" % (width, height, st["background"], st["fade"], shown, "o" if ortho else "p", st.get("look", "shaded"),
                                                 ink.lstrip("#") if lined else "plain", "x" if pulled else "n", st["palette"]["paper"].lstrip("#"))
        if key not in drawn:
            box = where / "pictures" / key
            spec = pictures._spec(doc, width, height, None, st["background"], False, shown, st["fade"])
            files_drawn = []
            cover = box / "000-cover.png"
            _write(cover, pictures._draw(doc, spec | {"manual": look}, "all"))
            files_drawn.append(cover)
            sub_files = _draw_steps(doc, book, recipes, plans if pulled else {}, box, files_drawn, (width, height), st, shown, look, ink if lined else None)
            drawn[key] = files_drawn
            subs[key] = sub_files
            if ending:
                ends = []
                for n, name in enumerate(FINAL_VIEWS):
                    target = box / ("%03d-final-%s.png" % (n + 1, name))
                    side = pictures._spec(doc, width, height, None, st["background"], False, name, False)
                    _write(target, pictures._draw(doc, side | {"manual": look}, "all"))
                    ends.append(target)
                finals[key] = ends
        out = where if len(chosen) == 1 else where / st["id"]
        out.mkdir(exist_ok=True)
        rel = lambda p: Path(os.path.relpath(p, out)).as_posix()
        sub_files = subs.get(key, {})
        end_files = finals.get(key, []) if ending else []
        per = Manual(book.title, book.subtitle, rel(drawn[key][0]),
                     [Step(s.number, rel(drawn[key][i + 1]), [_thumbed(r, thumbs, where, out) for r in s.rows], rel(sub_files[i]) if i in sub_files else None, s.group, s.brk, s.per_page) for i, s in enumerate(book.steps)],
                     [_thumbed(r, thumbs, where, out) for r in book.bom], book.parts, book.credit, [rel(p) for p in end_files])
        extra_pictures = [sub_files[i] for i in range(len(book.steps)) if i in sub_files] + list(end_files)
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
                done = formdesign.make(tool, tpl, drawn[key] + extra_pictures, book.title, [out / "manual.pdf", out / "manual.fdes"])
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
def make_first(doc, folder: str, style=None, title=None, view=None, formats=None, part_pictures=None, animation=None, projection=None, outline=None, explode=None, final_views=None) -> None:
    _style_list(style)
    if projection is not None and projection not in PROJECTIONS:
        raise CommandError("projection is orthographic or perspective.")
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
    sample = Manual("Sample build", "Building instructions · 3 steps · 9 parts", "", [
        Step(1, "", [Row(2, "3001.dat", "3001", "Brick 2 x 4", "Red", "#c91a09"), Row(1, "3003.dat", "3003", "Brick 2 x 2", "Blue", "#0055bf")]),
        Step(2, "", [Row(4, "3023.dat", "3023", "Plate 1 x 2", "Yellow", "#f2cd37")]),
        Step(3, "", [Row(2, "3040.dat", "3040", "Slope 45 2 x 1", "White", "#ffffff")]),
    ], [Row(2, "3001.dat", "3001", "Brick 2 x 4", "Red", "#c91a09"), Row(1, "3003.dat", "3003", "Brick 2 x 2", "Blue", "#0055bf"), Row(4, "3023.dat", "3023", "Plate 1 x 2", "Yellow", "#f2cd37"), Row(2, "3040.dat", "3040", "Slope 45 2 x 1", "White", "#ffffff")], 9, CREDIT)
    written = []
    for st in custom.every():
        tpl = formdesign.template(paginate(sample, st), st, "Sample build")
        tpl["id"] = "formblocks-manual-%s" % st["id"]
        tpl["name"] = "Building Manual, %s" % st["name"]
        tpl["description"] = st["description"]
        written.append(str(formdesign.install(tpl)))
    return {"written": written, "folder": str(formdesign.data_dir() / "Templates" / "FormBlocks")}
