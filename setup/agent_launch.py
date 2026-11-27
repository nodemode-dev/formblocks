#!/usr/bin/env python3
import importlib.util
import json
import os
import subprocess
import sys
from pathlib import Path

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)

import agents

LOOKUP = os.path.join(ROOT, "backend", "app", "services", "agent_lookup.py")
KINDS = ("claude", "codex", "cursor", "antigravity")
OVERRIDES = {"claude": "FORMBLOCKS_CLAUDE_BIN", "codex": "FORMBLOCKS_CODEX_BIN", "cursor": "FORMBLOCKS_CURSOR_BIN", "antigravity": "FORMBLOCKS_ANTIGRAVITY_BIN"}
FILES = {"cursor": (".cursor", "mcp.json"), "antigravity": (".agents", "mcp_config.json")}
SKILL = agents.USE_SKILLS[0]
INTERPRETER_READS = frozenset("&|<>^%!\r\n\x00")


def say(text: str) -> None:
    print(f"[formblocks] {text}", file=sys.stderr)


def lookup():
    spec = importlib.util.spec_from_file_location("formblocks_agent_lookup", LOOKUP)
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def entry() -> dict:
    return {"command": agents.LAUNCH, "args": list(agents.ARGS)}


def note() -> str:
    skill = Path(agents.SOURCE) / SKILL / "SKILL.md"
    return (f"FormBlocks, the brick building app on this computer, is attached as the MCP server {agents.SERVER}: its formblocks_* and cmd_* tools "
            f"act on the model open in its window, and the person answers in that window before a change is made. "
            f"Read {skill} before the first change; it routes to the right sub-skill for each task.")


def claude_args() -> list[str]:
    config = json.dumps({"mcpServers": {agents.SERVER: {"type": "stdio", **entry()}}})
    return ["--mcp-config", config, "--allowedTools", f"mcp__{agents.SERVER}", "--append-system-prompt", note()]


def codex_args() -> list[str]:
    key = f"mcp_servers.{agents.SERVER}"
    return ["-c", f"{key}.command={json.dumps(agents.LAUNCH)}", "-c", f"{key}.args={json.dumps(list(agents.ARGS))}",
            "-c", f"{key}.startup_timeout_sec=90", "-c", f"{key}.tool_timeout_sec=600", "-c", f"developer_instructions={json.dumps(note())}"]


def interpreter_word(finder, path: str, words: list[str]) -> str | None:
    if not finder.windows() or not path.lower().endswith((".cmd", ".bat")):
        return None
    return next((w for w in words if INTERPRETER_READS & set(w)), None)


def server_file(kind: str, folder: Path) -> Path:
    return folder.joinpath(*FILES[kind])


def ensure_file(kind: str, folder: Path, dry: bool) -> str:
    path = server_file(kind, folder)
    try:
        data = json.loads(path.read_text(encoding="utf-8") or "{}") if path.exists() else {}
    except (OSError, ValueError):
        data = None
    if not isinstance(data, dict) or not isinstance(data.get("mcpServers", {}), dict):
        raise SystemExit(f"[formblocks] {path} is not an MCP servers file FormBlocks can read, so it was left alone and nothing was started.")
    have = data.get("mcpServers", {}).get(agents.SERVER)
    if have is not None:
        problems = []
        agents.check_server(str(path), have, problems)
        mine = agents.ours(have) or not problems
        return f"{path} already names {agents.SERVER}" + ("" if mine else ", in an entry FormBlocks did not write; it was left alone")
    if dry:
        return f"would add {agents.SERVER} to {path}"
    data.setdefault("mcpServers", {})[agents.SERVER] = entry()
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_name(path.name + f".part-{os.getpid()}")
    part.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    os.replace(part, path)
    return f"added {agents.SERVER} to {path}; the other servers there were kept"


def skill_hint(kind: str, folder: Path) -> str | None:
    home = Path(os.environ.get("HOME", str(Path.home())))
    places = [folder / (".claude" if kind == "claude" else ".agents") / "skills", agents.user_skills(kind, home)]
    if any((p / SKILL / "SKILL.md").is_file() for p in places):
        return None
    return f"the {SKILL} skill is not installed where this program looks for skills; ./formblocks agents install {kind} copies it for this user"


def main(argv: list[str]) -> int:
    if not argv or argv[0] not in KINDS:
        say("usage: ./formblocks claude|codex|cursor|antigravity [--print-config] [arguments for the program]")
        return 2
    kind, rest = argv[0], argv[1:]
    dry = bool(rest) and rest[0] == "--print-config"
    if dry:
        rest = rest[1:]
    folder = Path(os.environ.get("FORMBLOCKS_CALLER_DIR") or os.getcwd()).resolve()
    finder = lookup()
    found = finder.check(finder.find(kind, override_vars=(OVERRIDES[kind],)))
    extra = claude_args() if kind == "claude" else codex_args() if kind == "codex" else []
    if dry:
        print(json.dumps({"program": kind, "found": found.path, "state": found.state, "version": found.version, "folder": str(folder),
                          "arguments": extra, "file": ensure_file(kind, folder, True) if kind in FILES else None, "skill": skill_hint(kind, folder)}, indent=2))
        return 0
    if found.state != "runs" or not found.path:
        say(finder.sentence(found, finder.install(kind)))
        return 1
    bad = interpreter_word(finder, found.path, [*extra, *rest])
    if bad is not None:
        say(f"{Path(found.path).name} starts through the Windows command interpreter, which would act on a character in {json.dumps(bad)[:200]}, so nothing was started. "
            "Start it without that argument and type the text once the program is running.")
        return 1
    told =ensure_file(kind, folder, False) if kind in FILES else None
    if told:
        say(told)
    hint = skill_hint(kind, folder)
    if hint:
        say(hint)
    env = finder.child_env(found.path)
    for name in ("FORMBLOCKS_TOKEN", "FORMBLOCKS_TAB_TOKEN", "FORMBLOCKS_MCP_URL"):
        env.pop(name, None)
    return subprocess.call([found.path, *extra, *rest], cwd=str(folder), env=env)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
