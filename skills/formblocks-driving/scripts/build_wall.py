#!/usr/bin/env python3
"""Build the wall of twenty bricks (examples/wall.md) in a running FormBlocks through its MCP server. Standard library only.

usage: build_wall.py [--root DIR] [--connect HOST:PORT|auto] [--colour CODE] [--save PATH]
Starts ROOT/formblocks mcp --connect (auto by default), so it works only against a running app and never headless.
It checks status and the library, starts a new model (refused while the person's model has unsaved changes),
places four courses of five 2 x 4 bricks in running bond, one course per step, runs the overlap check and,
with --save, saves the model as a .fblk. Every change waits for the person in the window until they allow it.
exit 0 built and checked, 1 a call failed or was refused, 2 the server or the app could not be reached.
"""
import argparse
import json
import os
import subprocess
import sys
import threading

REPLY_TIMEOUT = 150.0
PART = "3001"
COURSES = 4
BRICKS = 5
LENGTH = 80
HEIGHT = 24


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
        return data

    def close(self):
        try:
            self.proc.stdin.close()
            self.proc.wait(10)
        except (OSError, subprocess.TimeoutExpired):
            self.proc.kill()


def plan():
    for course in range(1, COURSES + 1):
        shift = LENGTH // 2 if course % 2 == 0 else 0
        for i in range(BRICKS):
            yield course, [LENGTH * i + shift, -HEIGHT * course, 0]


def build(session, colour, save):
    session.rpc("initialize", {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "build_wall", "version": "1"}})
    session.notify("notifications/initialized")
    status = session.call("formblocks_status")
    if status.get("engine") != "running":
        raise Failed("FormBlocks is not running; start the app first")
    print("FormBlocks %s, revision %s, outside agents: %s" % (status.get("version"), status.get("revision"), status.get("outside_agents")))
    library = session.call("cmd_library_status").get("result", {})
    if not library.get("found"):
        raise Failed("no parts library is in use; only the person can find or fetch it")
    print("Each change below waits until the person allows it in the FormBlocks window.")
    session.call("cmd_model_new")
    placed = []
    for course, position in plan():
        answer = session.call("cmd_part_place", {"part": PART, "colour": colour, "position": position, "step": course})
        result = answer.get("result", {})
        pid = result.get("placement", {}).get("id")
        below = sorted({j.get("placement") or "ground" for j in result.get("joined", [])})
        print("course %d  %s at %s  seated %s on %s" % (course, pid, position, result.get("seated"), ", ".join(below) or "-"))
        if not result.get("seated"):
            raise Failed("%s did not seat; undo it and check the position" % pid)
        placed.append(pid)
    overlaps = session.call("cmd_overlap_check").get("result", {})
    print("overlap check: %s pairs over %s placements" % (overlaps.get("count"), overlaps.get("checked")))
    if overlaps.get("count"):
        raise Failed("the overlap check found overlapping parts")
    steps = session.call("cmd_step_list").get("result", {}).get("steps", [])
    print("steps: %s" % ", ".join(str(len(s.get("placements", []))) for s in steps))
    if save:
        written = session.call("cmd_model_save_as", {"path": save}).get("result", {})
        print("saved %s (%s bytes)" % (written.get("written"), written.get("bytes")))
    return placed


def main():
    parser = argparse.ArgumentParser(description="Build the wall of twenty bricks in a running FormBlocks.")
    parser.add_argument("--root", default=os.getcwd(), help="the FormBlocks checkout")
    parser.add_argument("--connect", default="auto", help="HOST:PORT of the running engine, or auto")
    parser.add_argument("--colour", type=int, default=4, help="an LDraw colour code (4 is red)")
    parser.add_argument("--save", default="", help="a full path ending in .fblk to save the wall to")
    opts = parser.parse_args()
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
        placed = build(session, opts.colour, opts.save)
    except Failed as err:
        text = str(err)
        print("stopped: %s" % text)
        return 2 if "not running" in text or "not accepting connections" in text else 1
    except (ValueError, OSError) as err:
        print("the server answered badly: %s" % err)
        return 1
    finally:
        session.close()
    print("built %d bricks" % len(placed))
    return 0


if __name__ == "__main__":
    sys.exit(main())
