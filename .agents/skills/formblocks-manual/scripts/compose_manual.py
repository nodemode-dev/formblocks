#!/usr/bin/env python3
"""Compose a printable instruction manual from a folder written by collect_manual.py. Standard library only.

usage: compose_manual.py FOLDER [--paper a4|letter] [--portrait] [--per-page 1..4] [--no-pick-list] [--title T]
                         [--author A] [--ages A] [--no-pdf]
Reads FOLDER/manifest.json (references/manifest-format.md), checks that the parts boxes add up to the bill of materials,
and writes FOLDER/manual.html: landscape pages unless --portrait, a cover with the plan's goal, a pick list of every
part to gather before building (the parts bin when it has rows, else the bill of materials), step pages with each
step's number, parts box and picture (steps side by side on landscape pages), sub-assembly callouts before the step
that attaches them, rotate arrows, section headings from step names, page numbers and bill of materials pages.
With a Chrome or Chromium on this computer it prints FOLDER/manual.pdf too; it never downloads anything.
exit 0 written, 1 the manifest is wrong or the counts do not add up, 2 the folder or a picture is missing.
"""
import argparse
import html
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path
from urllib.parse import quote

PAPER = {"a4": ("210mm", "297mm"), "letter": ("8.5in", "11in")}
BIG_BOX = 8
CALLOUT_GRID = 6
BOM_PER_PAGE = {"portrait": 30, "landscape": 20}
PICK_PER_PAGE = {"portrait": 48, "landscape": 40}
TURN_WORDS = {"quarter-left": "Turn the model a quarter turn to the left", "quarter-right": "Turn the model a quarter turn to the right", "half": "Turn the model round", "over": "Turn the model over"}
ARROW = '<svg viewBox="0 0 48 48" width="56" height="56" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M38 24a14 14 0 1 1-6-11.5"/><path d="M33 4v9h-9"/></svg>'


class Wrong(Exception):
    def __init__(self, text, code=1):
        super().__init__(text)
        self.code = code


def esc(text):
    return html.escape(str(text if text is not None else ""), quote=True)


def src(name):
    return quote(name)


def key(row):
    return "%s|%s" % (row.get("part"), row.get("colour"))


def check_sums(m):
    subs = m["submodels"]
    names = {n.lower(): n for n in subs}
    have = {}
    for name, sub in subs.items():
        times = sub.get("uses", 1 if name == m["main"] else 0)
        for step in sub["steps"]:
            for r in step["parts"]:
                if r.get("submodel") and str(r.get("part", "")).lower() in names:
                    continue
                have[key(r)] = have.get(key(r), 0) + r["count"] * times
    for r in m["bom"]:
        got = have.pop(key(r), 0)
        if got != r["count"]:
            raise Wrong("%s in %s: the parts boxes add up to %d but the bill of materials says %d" % (r.get("number") or r.get("part"), r.get("colourName"), got, r["count"]))
    extra = [k for k, v in have.items() if v]
    if extra:
        raise Wrong("parts in the steps but not in the bill of materials: %s" % ", ".join(extra))


def check_files(folder, m):
    for name, sub in m["submodels"].items():
        numbers = [s["number"] for s in sub["steps"]]
        if numbers != list(range(1, len(numbers) + 1)):
            raise Wrong("the steps of %s are numbered %s, not 1 to %d" % (name, numbers, len(numbers)))
        for s in sub["steps"]:
            if not s["parts"]:
                raise Wrong("step %d of %s has no parts" % (s["number"], name))
            if not (folder / s["picture"]).is_file():
                raise Wrong("the picture %s is missing" % s["picture"], 2)


def part_cell(m, r, small=False):
    names = {n.lower(): n for n in m["submodels"]}
    sub = names.get(str(r.get("part", "")).lower()) if r.get("submodel") else None
    if sub:
        done = m["submodels"][sub].get("picture") or m["submodels"][sub]["steps"][-1]["picture"]
        picture = '<img src="%s" alt="">' % src(done)
        label = esc(m["submodels"][sub]["title"])
    else:
        file = m.get("partPictures", {}).get(key(r))
        picture = '<img src="%s" alt="">' % src(file) if file else '<span class="swatch" style="background:%s"></span>' % esc(r.get("colourValue") or "#888888")
        label = "%s %s" % (esc(r.get("number") or r.get("part")), esc(r.get("colourName")))
    title = esc(r.get("description") or "")
    return '<figure class="part%s" title="%s">%s<figcaption><b>%dx</b><span>%s</span></figcaption></figure>' % (" small" if small else "", title, picture, r["count"], label)


def step_html(m, step, size, named=True):
    heading = '<h2 class="section">%s</h2>' % esc(step["name"]) if named and step.get("name") else ""
    turn = ""
    if step.get("turn"):
        turn = '<div class="turn">%s<span>%s</span></div>' % (ARROW, esc(TURN_WORDS.get(step["turn"], step["turn"])))
    box = "".join(part_cell(m, r, size == "small") for r in step["parts"])
    crop = step.get("crop")
    view = ' style="object-view-box: inset(%.2f%% %.2f%% %.2f%% %.2f%%)"' % (crop[1] * 100, (1 - crop[2]) * 100, (1 - crop[3]) * 100, crop[0] * 100) if crop else ""
    return '%s<section class="step %s"><div class="head"><span class="num">%d</span><div class="box">%s</div></div>%s<img class="pic" src="%s" alt="Step %d"%s></section>' % (heading, size, step["number"], box, turn, src(step["picture"]), step["number"], view)


def blocks(m):
    subs = m["submodels"]
    names = {n.lower(): n for n in subs}
    shown = set()
    out = []

    def callouts_for(step, depth):
        for r in step["parts"]:
            name = names.get(str(r.get("part", "")).lower()) if r.get("submodel") else None
            if name and name not in shown:
                shown.add(name)
                for s in subs[name]["steps"]:
                    callouts_for(s, depth + 1)
                out.append(("callout", name, depth))

    for step in subs[m["main"]]["steps"]:
        callouts_for(step, 0)
        out.append(("step", step, 0))
    return out


def pages_of(m, per_page):
    pages = []
    current = []
    for kind, item, depth in blocks(m):
        if kind == "callout":
            if current:
                pages.append(("steps", current))
                current = []
            steps = m["submodels"][item]["steps"]
            for i in range(0, len(steps), CALLOUT_GRID):
                pages.append(("callout", (item, steps[i:i + CALLOUT_GRID], i > 0)))
            continue
        big = len(item["parts"]) >= BIG_BOX
        if current and (big or len(current) >= per_page or item.get("name") or item.get("turn")):
            pages.append(("steps", current))
            current = []
        current.append(item)
        if big:
            pages.append(("steps", current))
            current = []
    if current:
        pages.append(("steps", current))
    return pages


def compose(folder, m, opts):
    title = opts.title or m.get("title") or "Model"
    author = opts.author or m.get("author") or ""
    ages = opts.ages or m.get("ages") or ""
    main_steps = m["submodels"][m["main"]]["steps"]
    shape = "portrait" if opts.portrait else "landscape"
    body = []
    meta = " &middot; ".join(x for x in [esc(ages) and "For %s" % esc(ages), "%d parts" % m.get("total", 0), esc(author)] if x)
    cover = m.get("cover") if m.get("cover") and (folder / m["cover"]).is_file() else main_steps[-1]["picture"]
    goal = (m.get("plan") or {}).get("goal")
    goal = '<p class="goal">%s</p>' % esc(goal) if goal else ""
    body.append('<div class="page cover"><h1>%s</h1><img class="hero" src="%s" alt="">%s<p class="meta">%s</p></div>' % (esc(title), src(cover), goal, meta))
    if not opts.no_pick_list:
        gather = m.get("bin") or m["bom"]
        per = PICK_PER_PAGE[shape]
        for i in range(0, len(gather), per):
            cells = "".join(part_cell(m, dict(r, submodel=False)) for r in gather[i:i + per])
            body.append('<div class="page pick"><h2 class="section">Gather these parts%s</h2><div class="pick-grid">%s</div></div>' % (" (continued)" if i else "", cells))
    for kind, content in pages_of(m, opts.per_page):
        if kind == "steps":
            size = "full" if len(content) == 1 else "half" if len(content) == 2 else "small"
            first = content[0].get("name")
            inner = "".join(step_html(m, s, size, named=False) for s in content)
            heading = '<h2 class="section">%s</h2>' % esc(first) if first else ""
            body.append('<div class="page steps n%d">%s<div class="row">%s</div></div>' % (len(content), heading, inner))
        else:
            name, steps, more = content
            sub = m["submodels"][name]
            times = sub.get("uses", 1)
            inner = "".join(step_html(m, s, "small") for s in steps)
            body.append('<div class="page"><div class="callout"><div class="callout-head"><span>%s%s</span><b>%dx</b></div><div class="grid">%s</div></div></div>' % (esc(sub["title"]), " (continued)" if more else "", times, inner))
    bom = m["bom"]
    per = BOM_PER_PAGE[shape]
    for i in range(0, len(bom), per):
        rows = "".join('<tr><td>%s</td><td class="n">%d</td><td>%s</td><td>%s</td><td>%s</td></tr>' % (part_cell(m, dict(r, submodel=False), True), r["count"], esc(r.get("number") or r.get("part")), esc(r.get("description")), esc(r.get("colourName"))) for r in bom[i:i + per])
        body.append('<div class="page bom"><h2 class="section">Parts%s</h2><table><thead><tr><th></th><th>Count</th><th>Number</th><th>Part</th><th>Colour</th></tr></thead><tbody>%s</tbody></table></div>' % (" (continued)" if i else "", rows))
    pages = []
    for n, page in enumerate(body, 1):
        pages.append(page.replace('<div class="page', '<div data-n="%d" class="page' % n, 1).rsplit("</div>", 1)[0] + '<footer>%d</footer></div>' % n if n > 1 else page)
    width, height = PAPER[opts.paper]
    if not opts.portrait:
        width, height = height, width
    css = (Path(__file__).with_name("manual.css").read_text(encoding="utf-8")
           .replace("PAGE_W", width).replace("PAGE_H", height))
    text = '<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><title>%s</title><style>%s</style></head><body class="%s">%s</body></html>\n' % (esc(title), css, shape, "\n".join(pages))
    out = folder / "manual.html"
    out.write_text(text, encoding="utf-8")
    return out, len(pages)


def chrome():
    for name in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "chrome"):
        found = shutil.which(name)
        if found:
            return found
    for path in ("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium",
                 os.path.expandvars(r"%ProgramFiles%\Google\Chrome\Application\chrome.exe"), os.path.expandvars(r"%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe")):
        if os.path.isfile(path):
            return path
    return None


def pdf(page):
    exe = chrome()
    if not exe:
        return None, "no Chrome or Chromium found; print manual.html to PDF from a browser"
    target = page.with_suffix(".pdf")
    run = [exe, "--headless", "--disable-gpu", "--no-pdf-header-footer", "--print-to-pdf-no-header", "--print-to-pdf=%s" % target, page.resolve().as_uri()]
    try:
        subprocess.run(run, check=True, timeout=180, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except (OSError, subprocess.SubprocessError) as err:
        return None, "Chrome could not print the PDF (%s)" % err
    return (target, "") if target.is_file() else (None, "Chrome wrote no PDF")


def main():
    parser = argparse.ArgumentParser(description="Compose a printable manual from a collect_manual.py folder.")
    parser.add_argument("folder")
    parser.add_argument("--paper", choices=sorted(PAPER), default="a4")
    parser.add_argument("--portrait", action="store_true", help="portrait pages, steps one above another")
    parser.add_argument("--per-page", type=int, choices=(1, 2, 3, 4), default=2)
    parser.add_argument("--no-pick-list", action="store_true", help="leave out the pages of parts to gather before building")
    parser.add_argument("--title", default="")
    parser.add_argument("--author", default="")
    parser.add_argument("--ages", default="")
    parser.add_argument("--no-pdf", action="store_true")
    opts = parser.parse_args()
    folder = Path(opts.folder)
    try:
        try:
            m = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
        except OSError:
            raise Wrong("%s has no manifest.json; run collect_manual.py first" % folder, 2)
        except ValueError as err:
            raise Wrong("manifest.json is not valid JSON: %s" % err)
        if m.get("format") != "formblocks-manual" or m.get("main") not in m.get("submodels", {}):
            raise Wrong("manifest.json is not a FormBlocks manual manifest")
        check_files(folder, m)
        check_sums(m)
        page, count = compose(folder, m, opts)
    except Wrong as err:
        print("stopped: %s" % err)
        return err.code
    print("wrote %s, %d pages, %s paper, %s" % (page, count, opts.paper, "portrait" if opts.portrait else "landscape"))
    if not opts.no_pdf:
        done, why = pdf(page)
        print("wrote %s" % done if done else "no PDF: %s" % why)
    return 0


if __name__ == "__main__":
    sys.exit(main())
