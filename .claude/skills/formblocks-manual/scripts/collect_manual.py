#!/usr/bin/env python3
"""Collect an instruction manual from a running FormBlocks through its MCP server. Standard library only.

usage: collect_manual.py --out FOLDER [--callouts] [--root DIR] [--connect HOST:PORT|auto]
                         [--width W] [--height H] [--scale S] [--views SUBMODEL:STEP=VIEW ...]
                         [--turns SUBMODEL:STEP=TURN ...] [--title T] [--author A] [--ages A]
For the main model and each submodel with uses: each step's own parts (parts.list scope this_step, submodel uses as
rows) and its picture (picture.save, white, no ground, full colour unless --fade, from the step's own camera when it
has one, earlier parts that hide its connections drawn see-through from step.covering unless --no-see); a turn
callout comes from the change of direction between step cameras unless --turns says otherwise. Submodels are entered
and drawn alone, with a finished picture. Then a cover picture, the bill of materials (parts.list scope model), the
plan (plan.get) and the parts bin (bin.list). With --callouts an empty model in a tab of its own draws one picture
per part and colour; the tab is closed after and the person's model is shown again, untouched.
FOLDER is a new folder inside the agent folder that formblocks_folders answers as output: FormBlocks lets an agent
write nowhere else but the open model's own folder, and never over a file.
Writes FOLDER/manifest.json (references/manifest-format.md). The window must be open, since the
engine cannot draw by itself; each change waits for the person in the window when they have asked to be asked.
The step shown and the submodel being edited are put back at the end.
exit 0 written, 1 a call failed or was refused, 2 the server or the app could not be reached.
"""
import argparse
import json
import math
import os
import re
import subprocess
import sys
import threading
import zlib

REPLY_TIMEOUT = 300.0
VIEWS = {"corner", "step", "front", "back", "left", "right", "top", "bottom"}
TURNS = {"quarter-left", "quarter-right", "half", "over"}


class Failed(Exception):
    pass


class Session:
    def __init__(self, command):
        self.next_id = 0
        self.proc = subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)

    def rpc(self, method, params=None):
        self.next_id += 1
        self.proc.stdin.write(json.dumps({"jsonrpc": "2.0", "id": self.next_id, "method": method, "params": params or {}}) + "\n")
        self.proc.stdin.flush()
        while True:
            box = []
            reader = threading.Thread(target=lambda: box.append(self.proc.stdout.readline()), daemon=True)
            reader.start()
            reader.join(REPLY_TIMEOUT)
            if not box or not box[0]:
                raise Failed("no reply to %s within %.0f s" % (method, REPLY_TIMEOUT))
            reply = json.loads(box[0])
            if reply.get("id") == self.next_id:
                if "error" in reply:
                    raise Failed("%s: %s" % (method, reply["error"].get("message")))
                return reply["result"]

    def notify(self, method):
        self.proc.stdin.write(json.dumps({"jsonrpc": "2.0", "method": method}) + "\n")
        self.proc.stdin.flush()

    def call(self, name, arguments=None):
        result = self.rpc("tools/call", {"name": name, "arguments": arguments or {}})
        data = result.get("structuredContent") or {}
        if result.get("isError"):
            raise Failed("%s: %s" % (name, data.get("error") or result))
        return data.get("result", data)

    def close(self):
        try:
            self.proc.stdin.close()
            self.proc.wait(10)
        except (OSError, subprocess.TimeoutExpired):
            self.proc.kill()


def safe(name):
    stem = os.path.splitext(name)[0]
    return re.sub(r"[^A-Za-z0-9._-]+", "-", stem).strip("-") or "model"


def pairs(items, allowed=None, what="value"):
    out = {}
    for item in items or []:
        where, _, value = item.partition("=")
        sub, _, step = where.rpartition(":")
        if not sub or not step.isdigit() or not value:
            raise Failed("%s must read SUBMODEL:STEP=%s, not %r" % (what, what.upper(), item))
        if allowed is not None and value not in allowed and not value.startswith("saved:"):
            raise Failed("%s %r is not one of %s" % (what, value, ", ".join(sorted(allowed))))
        out[(sub.lower(), int(step))] = value
    return out


ROW_KEYS = ("part", "number", "description", "colour", "colourName", "colourValue", "count", "submodel", "missing")


def row_of(r):
    return {k: r.get(k) for k in ROW_KEYS}


def picture(session, path, step, view, opts, size, fade=False, alone=False, see=None):
    args = {"path": path, "step": str(step), "width": size[0], "height": size[1], "scale": opts.scale, "background": "white", "ground": False, "fade": fade, "alone": alone}
    if see:
        args["see"] = see
    if view.startswith("saved:"):
        args["saved"] = view[len("saved:"):]
    else:
        args["view"] = view
    written = session.call("cmd_picture_save", args)
    if not written.get("written") or not os.path.isfile(path):
        raise Failed("the picture of step %s was not written to %s" % (step, path))


CORNER = (0.6, 0.51, 0.6)
MARGIN = 0.04
PAPER_WHITE = 245


def _paeth(a, b, c):
    p = a + b - c
    pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
    return a if pa <= pb and pa <= pc else b if pb <= pc else c


def extent(path):
    """The box of the picture that is not white paper, as fractions (left, top, right, bottom), or None."""
    with open(path, "rb") as f:
        data = f.read()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        return None
    at, idat, head = 8, [], None
    while at < len(data):
        size = int.from_bytes(data[at:at + 4], "big")
        kind = data[at + 4:at + 8]
        if kind == b"IHDR":
            head = data[at + 8:at + 8 + 13]
        elif kind == b"IDAT":
            idat.append(data[at + 8:at + 8 + size])
        at += size + 12
    if head is None:
        return None
    width, height = int.from_bytes(head[0:4], "big"), int.from_bytes(head[4:8], "big")
    depth, colour, interlace = head[8], head[9], head[12]
    channels = {2: 3, 6: 4}.get(colour)
    if depth != 8 or channels is None or interlace:
        return None
    raw = zlib.decompress(b"".join(idat))
    stride = width * channels
    prev = bytearray(stride)
    left, top, right, bottom = width, height, -1, -1
    for y in range(height):
        start = y * (stride + 1)
        kind, row = raw[start], bytearray(raw[start + 1:start + 1 + stride])
        if kind == 1:
            for i in range(channels, stride):
                row[i] = (row[i] + row[i - channels]) & 255
        elif kind == 2:
            for i in range(stride):
                row[i] = (row[i] + prev[i]) & 255
        elif kind == 3:
            for i in range(stride):
                row[i] = (row[i] + ((row[i - channels] if i >= channels else 0) + prev[i]) // 2) & 255
        elif kind == 4:
            for i in range(stride):
                row[i] = (row[i] + _paeth(row[i - channels] if i >= channels else 0, prev[i], prev[i - channels] if i >= channels else 0)) & 255
        prev = row
        inked = [x for x in range(width) if min(row[x * channels:x * channels + 3]) < PAPER_WHITE or (channels == 4 and 0 < row[x * channels + 3] < 255)]
        if inked:
            top, bottom = min(top, y), y
            left, right = min(left, inked[0]), max(right, inked[-1])
    if right < 0:
        return None
    return (left / width, top / height, (right + 1) / width, (bottom + 1) / height)


def crop_of(boxes):
    boxes = [b for b in boxes if b]
    if not boxes:
        return None
    l, t = min(b[0] for b in boxes) - MARGIN, min(b[1] for b in boxes) - MARGIN
    r, b = max(b[2] for b in boxes) + MARGIN, max(b[3] for b in boxes) + MARGIN
    return [round(max(0.0, l), 4), round(max(0.0, t), 4), round(min(1.0, r), 4), round(min(1.0, b), 4)]


def sight(cam):
    if not cam:
        return CORNER
    d = [f - p for f, p in zip(cam["focus"], cam["position"])]
    size = math.sqrt(sum(v * v for v in d)) or 1.0
    return tuple(v / size for v in d)


def turn_between(before, after):
    if before is None:
        return None
    if (before[1] > 0.3) != (after[1] > 0.3) and abs(before[1] - after[1]) > 0.8:
        return "over"
    yaw = math.degrees(math.atan2(after[2], after[0]) - math.atan2(before[2], before[0]))
    yaw = (yaw + 180) % 360 - 180
    if abs(yaw) > 135:
        return "half"
    if abs(yaw) > 45:
        return "quarter-left" if yaw > 0 else "quarter-right"
    return None


def walk(session, name, main, opts, views, turns):
    if not main:
        session.call("cmd_submodel_enter", {"name": name})
    try:
        listed = session.call("cmd_step_list")
        steps = []
        small = (opts.width // 2, opts.height // 2) if not main else (opts.width, opts.height)
        looked = None
        for s in listed.get("steps", []):
            n = s["number"]
            session.call("cmd_step_goto", {"index": n})
            rows = session.call("cmd_parts_list", {"scope": "this_step", "submodels": "row"}).get("rows", [])
            if not rows:
                raise Failed("step %d of %s adds no parts; delete it or move parts into it first" % (n, name))
            cam = s.get("camera")
            view = views.get((name.lower(), n)) or ("step" if cam else "corner")
            see = [] if opts.no_see else session.call("cmd_step_covering", {"step": n}).get("see", [])
            file = "%s-step-%02d.png" % (safe(name), n)
            picture(session, os.path.join(opts.out, file), n, view, opts, small, fade=opts.fade, alone=not main, see=see)
            now = sight(cam if view == "step" else None)
            turn = turns.get((name.lower(), n)) or turn_between(looked, now)
            looked = now
            steps.append({"number": n, "name": s.get("name"), "picture": file, "view": view, "turn": turn, "see": see, "parts": [row_of(r) for r in rows]})
            print("%s step %d: %d rows, %d parts%s" % (name, n, len(rows), sum(r.get("count", 0) for r in rows), ", %d see-through" % len(see) if see else ""))
        crop = crop_of([extent(os.path.join(opts.out, s["picture"])) for s in steps])
        for s in steps:
            s["crop"] = crop
        if not main:
            file = "%s-done.png" % safe(name)
            picture(session, os.path.join(opts.out, file), "all", "corner", opts, small, fade=False, alone=True)
            steps[-1]["done"] = file
        return steps
    finally:
        if not main:
            session.call("cmd_submodel_leave")


def built(models, main):
    times = {main: 1}
    pending = True
    while pending:
        pending = False
        for name in models:
            if name == main:
                continue
            total = 0
            for parent, steps in models.items():
                if parent == name:
                    continue
                uses = sum(r["count"] for s in steps for r in s["parts"] if r.get("submodel") and str(r.get("part", "")).lower() == name.lower())
                if uses:
                    total += times.get(parent, 0) * uses
            if times.get(name) != total:
                times[name] = total
                pending = True
    return times


def part_pictures_alone(session, bom, opts):
    home = session.call("cmd_tabs_list")["active"]
    print("An empty model in a tab of its own draws each part; then the tab is closed and the model is shown again.")
    scratch = session.call("cmd_tabs_new")["active"]
    try:
        return part_pictures(session, bom, opts)
    finally:
        session.call("cmd_tabs_close", {"id": scratch, "discard": True})
        session.call("cmd_tabs_switch", {"id": home})


def check_folder(session, opts):
    held = session.call("formblocks_folders")
    out, output = os.path.realpath(opts.out), os.path.realpath(held["output"])
    inside = out == output or out.startswith(output + os.sep)
    if not inside and (opts.callouts or out not in [os.path.realpath(f) for f in held["folders"]]):
        raise Failed("FormBlocks lets an agent write only in its own folder: give --out %s" % os.path.join(output, os.path.basename(out) or "manual"))
    if any(f.lower().endswith(".png") for f in os.listdir(opts.out)):
        raise Failed("%s already holds pictures, and an agent never writes over a file: give --out a new folder" % opts.out)


def part_pictures(session, bom, opts):
    out = {}
    for r in bom:
        if r.get("missing"):
            continue
        placed = session.call("cmd_part_place", {"part": r["part"], "colour": r["colour"], "position": [0, 0, 0]})
        pid = placed.get("placement", {}).get("id")
        file = "part-%s-%s.png" % (safe(r["number"] or r["part"]), r["colour"])
        session.call("cmd_picture_save", {"path": os.path.join(opts.out, file), "step": "all", "view": "corner", "width": 240, "height": 240, "background": "white", "ground": False})
        if pid:
            session.call("cmd_part_delete", {"ids": [pid]})
        out["%s|%s" % (r["part"], r["colour"])] = file
    return out


def collect(session, opts):
    session.rpc("initialize", {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "collect_manual", "version": "1"}})
    session.notify("notifications/initialized")
    status = session.call("formblocks_status")
    if status.get("engine") != "running":
        raise Failed("FormBlocks is not running; start the app first")
    if not session.call("cmd_library_status").get("found"):
        raise Failed("no parts library is in use; only the person can find or fetch it")
    check_folder(session, opts)
    views = pairs(opts.views, VIEWS, "view")
    turns = pairs(opts.turns, TURNS, "turn")
    listed = session.call("cmd_submodel_list")
    editing = listed.get("editing", [])
    for _ in editing[1:]:
        session.call("cmd_submodel_leave")
    shown = session.call("cmd_step_list").get("shown")
    info = session.call("cmd_model_info")
    subs = listed.get("submodels", [])
    main = next((s["name"] for s in subs if s.get("main")), None)
    if main is None:
        raise Failed("the model has no main model")
    order = [main] + [s["name"] for s in subs if not s.get("main") and s.get("uses")]
    titles = {s["name"]: s.get("title") or s["name"] for s in subs}
    models = {}
    try:
        for name in order:
            models[name] = walk(session, name, name == main, opts, views, turns)
        picture(session, os.path.join(opts.out, "cover.png"), "all", "corner", opts, (opts.width, opts.height), fade=False)
    finally:
        if shown:
            session.call("cmd_step_goto", {"index": shown})
    bom = [row_of(r) for r in session.call("cmd_parts_list", {"scope": "model", "submodels": "expand"}).get("rows", [])]
    finished = {name: models[name][-1].get("done") for name in order[1:]}
    plan = session.call("cmd_plan_get").get("plan") or {}
    gathered = session.call("cmd_bin_list").get("rows", [])
    pictures = {}
    if opts.callouts:
        pictures = part_pictures_alone(session, bom, opts)
    times = built(models, main)
    manifest = {
        "format": "formblocks-manual",
        "version": 1,
        "title": opts.title or plan.get("title") or info.get("title") or titles.get(main, main),
        "author": opts.author or info.get("author") or "",
        "ages": opts.ages or plan.get("builder") or "",
        "plan": plan,
        "bin": [row_of(r) for r in gathered],
        "main": main,
        "total": sum(r["count"] for r in bom),
        "cover": "cover.png",
        "submodels": {name: {"title": titles.get(name, name), "uses": times.get(name, 0), "picture": finished.get(name), "steps": models[name]} for name in order},
        "bom": bom,
        "partPictures": pictures,
    }
    with open(os.path.join(opts.out, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    print("manifest: %d submodels, %d steps, %d parts in the bill of materials" % (len(order), sum(len(v) for v in models.values()), manifest["total"]))


def main():
    parser = argparse.ArgumentParser(description="Collect an instruction manual from a running FormBlocks.")
    parser.add_argument("--out", required=True, help="a new folder for the pictures and manifest.json, inside the agent folder of formblocks_folders")
    parser.add_argument("--root", default=os.getcwd(), help="the FormBlocks checkout")
    parser.add_argument("--connect", default="auto", help="HOST:PORT of the running engine, or auto")
    parser.add_argument("--width", type=int, default=1200)
    parser.add_argument("--height", type=int, default=900)
    parser.add_argument("--scale", type=int, default=1, choices=(1, 2, 4))
    parser.add_argument("--callouts", action="store_true", help="one picture per part and colour, drawn in a tab of its own")
    parser.add_argument("--model", default="", help="no longer needed; the open model stays open")
    parser.add_argument("--views", nargs="*", help="SUBMODEL:STEP=corner|front|...|saved:NAME")
    parser.add_argument("--turns", nargs="*", help="SUBMODEL:STEP=quarter-left|quarter-right|half|over")
    parser.add_argument("--title", default="")
    parser.add_argument("--author", default="")
    parser.add_argument("--ages", default="")
    parser.add_argument("--fade", action="store_true", help="fade earlier steps instead of drawing every step in full colour")
    parser.add_argument("--no-see", action="store_true", help="do not draw earlier parts that hide a connection see-through")
    opts = parser.parse_args()
    opts.out = os.path.abspath(opts.out)
    os.makedirs(opts.out, exist_ok=True)
    launcher = os.path.join(opts.root, "formblocks.bat" if os.name == "nt" else "formblocks")
    if not os.path.isfile(launcher):
        print("no formblocks launcher at %s; pass --root" % launcher)
        return 2
    try:
        session = Session([launcher, "mcp", "--connect", opts.connect])
    except OSError as err:
        print("cannot start %s: %s" % (launcher, err))
        return 2
    try:
        collect(session, opts)
    except Failed as err:
        text = str(err)
        print("stopped: %s" % text)
        return 2 if "not running" in text or "not accepting connections" in text else 1
    except (ValueError, OSError, KeyError) as err:
        print("the server answered badly: %s" % err)
        return 1
    finally:
        session.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
