#!/usr/bin/env python3
"""Smoke-run the FormBlocks MCP server over stdio. Standard library only.

usage: mcp_smoke.py [--root DIR] [--timeout SECONDS]
Starts "./formblocks mcp --headless" with a throwaway data folder of its own in which outside agents are allowed (the
standing choice a person sets in the window; never do this to a folder anyone uses), runs initialize, tools/list, formblocks_status,
formblocks_get_doc, the step.break_after tool (a change that needs no parts library), formblocks_get_doc, formblocks_undo
and formblocks_get_doc, then closes stdin.
exit 0 every step passed, 1 a step failed, 2 the server could not be started.
"""
import argparse
import hashlib
import hmac
import json
import os
import secrets
import subprocess
import sys
import tempfile
import threading

DEFAULT_TIMEOUT = 60.0
FIXED_TOOLS = ("formblocks_status", "formblocks_list_commands", "formblocks_folders", "formblocks_execute", "formblocks_undo", "formblocks_redo", "formblocks_get_doc")
CHANGE_TOOL = "cmd_step_break_after"
CLIENT = "mcp_smoke"


class Session:
    def __init__(self, command, env, timeout):
        self.timeout = timeout
        self.next_id = 0
        self.proc = subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, env=env)

    def send(self, message):
        self.proc.stdin.write(json.dumps(message) + "\n")
        self.proc.stdin.flush()

    def rpc(self, method, params=None):
        self.next_id += 1
        self.send({"jsonrpc": "2.0", "id": self.next_id, "method": method, "params": params or {}})
        while True:
            box = []
            reader = threading.Thread(target=lambda: box.append(self.proc.stdout.readline()), daemon=True)
            reader.start()
            reader.join(self.timeout)
            if not box or not box[0]:
                raise RuntimeError("no reply to %s within %.0f s" % (method, self.timeout))
            reply = json.loads(box[0])
            if reply.get("id") == self.next_id:
                return reply

    def call(self, name, arguments=None):
        reply = self.rpc("tools/call", {"name": name, "arguments": arguments or {}})
        if "error" in reply:
            raise RuntimeError("%s: %s" % (name, reply["error"].get("message")))
        result = reply["result"]
        data = result.get("structuredContent")
        if data is None:
            texts = [c.get("text", "") for c in result.get("content", []) if c.get("type") == "text"]
            try:
                data = json.loads(texts[0]) if texts else {}
            except ValueError:
                data = {"text": texts[0]}
        if result.get("isError"):
            raise RuntimeError("%s refused: %s" % (name, json.dumps(data)[:300]))
        return data

    def close(self):
        try:
            self.proc.stdin.close()
            self.proc.wait(10)
        except (OSError, subprocess.TimeoutExpired):
            self.proc.kill()


def allow_in(folder):
    key = secrets.token_urlsafe(32)
    body = {"choice": "allowed", "clients": []}
    text = json.dumps(body, sort_keys=True, separators=(",", ":"))
    body["seal"] = hmac.new(key.encode("utf-8"), text.encode("utf-8"), hashlib.sha256).hexdigest()
    with open(os.path.join(folder, "agents.key"), "w", encoding="utf-8") as f:
        f.write(key)
    with open(os.path.join(folder, "agents.json"), "w", encoding="utf-8") as f:
        f.write(json.dumps(body, indent=2) + "\n")


def step_count(doc):
    if isinstance(doc, dict) and isinstance(doc.get("steps"), int) and isinstance(doc.get("model"), dict):
        return doc["steps"]
    raise RuntimeError("the document has no model and step count: %s" % json.dumps(doc)[:300])


def main():
    parser = argparse.ArgumentParser(description="Smoke-run the FormBlocks MCP server over stdio.")
    parser.add_argument("--root", default=os.getcwd(), help="the FormBlocks checkout (holds the formblocks launcher)")
    parser.add_argument("--timeout", type=float, default=DEFAULT_TIMEOUT)
    opts = parser.parse_args()
    launcher = os.path.join(opts.root, "formblocks.bat" if os.name == "nt" else "formblocks")
    if not os.path.isfile(launcher):
        print("FAIL no formblocks launcher at %s; pass --root with the checkout folder" % launcher)
        return 2
    folder = tempfile.mkdtemp(prefix="formblocks-smoke-")
    allow_in(folder)
    env = dict(os.environ, FORMBLOCKS_DATA_DIR=folder)
    try:
        session = Session([launcher, "mcp", "--headless"], env, opts.timeout)
    except OSError as err:
        print("FAIL cannot start %s: %s" % (launcher, err))
        return 2
    steps = []
    try:
        info = session.rpc("initialize", {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": CLIENT, "version": "1"}})["result"]
        session.send({"jsonrpc": "2.0", "method": "notifications/initialized"})
        steps.append(("initialize", True, "server %s %s" % (info["serverInfo"].get("name"), info["serverInfo"].get("version"))))
        names = [t["name"] for t in session.rpc("tools/list")["result"]["tools"]]
        missing = [n for n in FIXED_TOOLS if n not in names]
        steps.append(("tools/list", not missing, "%d tools%s" % (len(names), "; missing " + ", ".join(missing) if missing else "")))
        if CHANGE_TOOL not in names:
            raise RuntimeError("no tool %s in %s" % (CHANGE_TOOL, ", ".join(names)))
        status = session.call("formblocks_status")
        steps.append(("formblocks_status", isinstance(status.get("placements"), int), "%s placements" % status.get("placements")))
        before = step_count(session.call("formblocks_get_doc"))
        session.call(CHANGE_TOOL)
        after = step_count(session.call("formblocks_get_doc"))
        steps.append((CHANGE_TOOL, after == before + 1, "%d steps, then %d" % (before, after)))
        session.call("formblocks_undo")
        back = step_count(session.call("formblocks_get_doc"))
        steps.append(("formblocks_undo", back == before, "back to %d" % back))
    except (RuntimeError, KeyError, ValueError, OSError, StopIteration) as err:
        steps.append(("step failed", False, str(err)))
        tail = session.proc.stderr.read(2000) if session.proc.poll() is not None else ""
        if tail:
            print(tail)
    finally:
        session.close()
    bad = 0
    for name, ok, note in steps:
        print("%s %s: %s" % ("PASS" if ok else "FAIL", name, note))
        bad += 0 if ok else 1
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
