#!/usr/bin/env python3
import importlib.util
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)

import agents

LOOKUP = os.path.join(ROOT, "backend", "app", "services", "agent_lookup.py")
KINDS = ("claude", "codex", "cursor", "antigravity", "grok")
OVERRIDES = {"claude": "FORMBLOCKS_CLAUDE_BIN", "codex": "FORMBLOCKS_CODEX_BIN", "cursor": "FORMBLOCKS_CURSOR_BIN", "antigravity": "FORMBLOCKS_ANTIGRAVITY_BIN", "grok": "FORMBLOCKS_GROK_BIN"}
FILES = {"cursor": (".cursor", "mcp.json"), "antigravity": (".agents", "mcp_config.json"), "grok": (".mcp.json",)}
SKILL = agents.USE_SKILLS[0]
MESSAGE_VARS = ("FORMBLOCKS_MESSAGE", "FORMBLOCKS_MESSAGE_FILE")


def say(text: str) -> None:
    print(f"[formblocks] {text}", file=sys.stderr)


def load(name: str, path: str):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def lookup():
    return load("formblocks_agent_lookup", LOOKUP)


def entry() -> dict:
    return {"command": agents.LAUNCH, "args": list(agents.ARGS)}


def note() -> str:
    skill = Path(agents.SOURCE) / SKILL / "SKILL.md"
    return (f"FormBlocks, the brick building app on this computer, is attached as the MCP server {agents.SERVER}: its formblocks_* and cmd_* tools "
            f"act on the model open in its window, and the person answers in that window before a change is made. "
            f"Read {skill} before the first change; it routes to the right sub-skill for each task.")


def private_file(suffix: str, text: str, made: list[str]) -> str:
    fd, path = tempfile.mkstemp(prefix="formblocks-", suffix=suffix)
    made.append(path)
    with os.fdopen(fd, "w", encoding="utf-8") as fh:
        fh.write(text)
    os.chmod(path, 0o600)
    return path


def claude_args(made: list[str], note_file: bool = False) -> list[str]:
    config = private_file(".json", json.dumps({"mcpServers": {agents.SERVER: {"type": "stdio", **entry()}}}, indent=2) + "\n", made)
    how = ["--append-system-prompt-file", private_file(".txt", note(), made)] if note_file else ["--append-system-prompt", note()]
    return ["--mcp-config", config, "--allowedTools", f"mcp__{agents.SERVER}", *how]


def toml_text(value: str) -> str:
    return f"'{value}'" if "'" not in value and "\n" not in value else json.dumps(value)


def codex_args() -> list[str]:
    key = f"mcp_servers.{agents.SERVER}"
    return ["-c", f"{key}.command={toml_text(agents.LAUNCH)}", "-c", f"{key}.args=[{', '.join(toml_text(a) for a in agents.ARGS)}]",
            "-c", f"{key}.startup_timeout_sec=90", "-c", f"{key}.tool_timeout_sec=600", "-c", f"developer_instructions={toml_text(note())}"]


def command_for(finder, kind: str, path: str, options: list[str], message: str | None, env: dict, made: list[str]) -> list[str]:
    tries = [False, True] if kind == "claude" else [False]
    for note_file in tries:
        extra = claude_args(made, note_file) if kind == "claude" else codex_args() if kind == "codex" else []
        try:
            return finder.start_argv([path, *extra, *placed(kind, options, message)], env)
        except finder.CommandLineRefused:
            continue
    if message is None:
        raise finder.CommandLineRefused(finder.REFUSAL)
    say("The first message holds text the Windows command interpreter would change, so it is not passed; type it once the program is ready.")
    return command_for(finder, kind, path, options, None, env, made)


def message_file(name: str) -> str:
    path = Path(name).expanduser()
    try:
        st = path.stat()
        if os.name != "nt" and (st.st_uid != os.geteuid() or st.st_mode & 0o022):
            raise SystemExit(f"[formblocks] {path} must be yours and writable by you alone to be read as a first message; nothing was started.")
        return path.read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError) as exc:
        raise SystemExit(f"[formblocks] the first message file {path} could not be read ({exc}); nothing was started.")


def first_message(rest: list[str]) -> tuple[list[str], str | None]:
    if "--" in rest:
        at = rest.index("--")
        return rest[:at], " ".join(rest[at + 1:]) or None
    if os.environ.get(MESSAGE_VARS[0]):
        return rest, os.environ[MESSAGE_VARS[0]]
    if os.environ.get(MESSAGE_VARS[1]):
        return rest, message_file(os.environ[MESSAGE_VARS[1]])
    return rest, None


def placed(kind: str, options: list[str], message: str | None) -> list[str]:
    if message is None:
        return list(options)
    if kind == "grok":
        say("Grok Build is started without the first message; type it once Grok Build is ready.")
        return list(options)
    if kind == "antigravity":
        return [*options, f"--prompt-interactive={message}"]
    if kind == "cursor":
        return [*options, "agent", "--", message]
    return [*options, "--", message]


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
    if kind == "grok":
        return f"the {SKILL} skill is not in this folder's .agents/skills; Grok Build's tab in the window's agent dock has it"
    return f"the {SKILL} skill is not installed where this program looks for skills; ./formblocks agents install {kind} copies it for this user"


def main(argv: list[str]) -> int:
    if not argv or argv[0] not in KINDS:
        say("usage: ./formblocks claude|codex|cursor|antigravity|grok [--print-config] [arguments for the program]")
        return 2
    kind, rest = argv[0], argv[1:]
    dry = bool(rest) and rest[0] == "--print-config"
    if dry:
        rest = rest[1:]
    options, message = first_message(rest)
    folder = Path(os.environ.get("FORMBLOCKS_CALLER_DIR") or os.getcwd()).resolve()
    finder = lookup()
    found = finder.check(finder.find(kind, override_vars=(OVERRIDES[kind],)))
    made: list[str] = []
    try:
        return run(kind, found, finder, folder, options, message, dry, made)
    finally:
        for path in made:
            try:
                os.unlink(path)
            except OSError:
                pass


def run(kind: str, found, finder, folder: Path, options: list[str], message: str | None, dry: bool, made: list[str]) -> int:
    if dry:
        extra = claude_args(made) if kind == "claude" else codex_args() if kind == "codex" else []
        print(json.dumps({"program": kind, "found": found.path, "state": found.state, "version": found.version, "folder": str(folder),
                          "arguments": [*extra, *placed(kind, options, message)], "file": ensure_file(kind, folder, True) if kind in FILES else None, "skill": skill_hint(kind, folder)}, indent=2))
        return 0
    if found.state != "runs" or not found.path:
        say(finder.sentence(found, finder.install(kind)))
        return 1
    env = finder.child_env(found.path)
    for name in ("FORMBLOCKS_TOKEN", "FORMBLOCKS_TAB_TOKEN", "FORMBLOCKS_MCP_URL", *MESSAGE_VARS):
        env.pop(name, None)
    try:
        command = command_for(finder, kind, found.path, options, message, env, made)
    except finder.CommandLineRefused as exc:
        say(f"{exc} Nothing was started.")
        return 1
    told = ensure_file(kind, folder, False) if kind in FILES else None
    if told:
        say(told)
    hint = skill_hint(kind, folder)
    if hint:
        say(hint)
    return subprocess.call(command, cwd=str(folder), env=env)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
