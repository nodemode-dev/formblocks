from __future__ import annotations

import json
import os
import subprocess
import threading
import time
from pathlib import Path

from app.core import config, guard
from app.services import agent_lookup, terminal, windows_start

CONTRACT = "2.3.0"
KINDS = ("claude", "codex", "cursor", "antigravity", "grok")
OVERRIDES = {"claude": ("FORMBLOCKS_CLAUDE_BIN",), "codex": ("FORMBLOCKS_CODEX_BIN",), "cursor": ("FORMBLOCKS_CURSOR_BIN",), "antigravity": ("FORMBLOCKS_ANTIGRAVITY_BIN",), "grok": ("FORMBLOCKS_GROK_BIN",)}
SHELL_WAIT = 10.0
CHECK_WAIT = 15.0
CACHE_SECONDS = 60.0
SERVER = "formblocks_tab"
TOKEN_VAR = "FORMBLOCKS_TAB_TOKEN"
MCP_URL_VAR = "FORMBLOCKS_MCP_URL"
HEADER = "X-FormBlocks-Token"
SCOPE = ("/mcp",)
OWN_FOLDER = ("cursor", "antigravity", "grok")
TAB_FILES = {"antigravity": (".agents", "mcp_config.json"), "grok": (".mcp.json",)}
SKILL = "formblocks-driving"
SKILLS = (SKILL, "formblocks-manual")
SKIP_FILES = {".DS_Store"}
TITLES = {"claude": "Claude Code", "codex": "Codex", "cursor": "Cursor", "antigravity": "Antigravity", "grok": "Grok"}
NOTE = ("You are running in a tab of the agent dock inside FormBlocks, the app open on this computer. "
        "The formblocks_tab MCP server is that window's engine: its formblocks_* and cmd_* tools act on the brick model shown there, and the person sees every change. "
        "Use the formblocks-driving skill when it is available.")
_cache: dict = {"at": 0.0, "value": None}
_open_lock = threading.Lock()


def mcp_url(port: int) -> str:
    return f"http://127.0.0.1:{port}/mcp"


def child_env(path: str | None = None) -> dict:
    return agent_lookup.child_env(path, shell_timeout=SHELL_WAIT)


def located(kind: str, fresh: bool = False) -> agent_lookup.Found:
    found = agent_lookup.find(kind, setting=None, override_vars=OVERRIDES.get(kind, ()), shell_timeout=SHELL_WAIT, fresh=fresh)
    return agent_lookup.check(found, child_env(found.path), CHECK_WAIT, fresh)


def usable(kind: str) -> agent_lookup.Found:
    found = located(kind)
    return found if found.state == "runs" else located(kind, fresh=True)


def said(found: agent_lookup.Found) -> str:
    return agent_lookup.sentence(found, agent_lookup.install(found.program), "")


def brief(found: agent_lookup.Found) -> str:
    if found.state == "broken":
        return f"{found.title} is at {agent_lookup.short(found.path or '')} but does not start: {found.error}."
    var = OVERRIDES.get(found.program, ("",))[0]
    return (f"{found.title} was not found on this computer. FormBlocks looked on its own PATH, in the usual install folders and on your shell's PATH; "
            f"for a copy kept elsewhere, start FormBlocks with {var} set to its path.")


def codex_signed_in(path: str) -> bool | None:
    try:
        out = agent_lookup.run([path, "login", "status"], child_env(path), CHECK_WAIT)
    except (OSError, subprocess.SubprocessError):
        return None
    text = (out.stdout + "\n" + out.stderr).lower()
    if out.returncode == 0 and "logged in" in text and "not logged in" not in text:
        return True
    return False if "not logged in" in text else None


def signed_in(path: str) -> bool | None:
    if os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("CLAUDE_CODE_OAUTH_TOKEN"):
        return True
    try:
        out = agent_lookup.run([path, "auth", "status"], child_env(path), CHECK_WAIT)
        data = json.loads(out.stdout)
    except (OSError, subprocess.SubprocessError, ValueError):
        return None
    return bool(data.get("loggedIn")) if isinstance(data, dict) and "loggedIn" in data else None


def report(fresh: bool = False) -> dict:
    if not fresh and _cache["value"] is not None and time.time() - _cache["at"] < CACHE_SECONDS:
        return _cache["value"]
    out = {}
    for kind in KINDS:
        found = located(kind, fresh)
        install = agent_lookup.install(kind)
        ask = {"claude": signed_in, "codex": codex_signed_in}.get(kind)
        signed = ask(found.path) if ask and found.state == "runs" and found.path else None
        out[kind] = agent_lookup.answer(found, install, "") | {"signedIn": signed, "install": install, "title": found.title}
        if found.state != "runs":
            out[kind]["note"] = brief(found)
    _cache.update(at=time.time(), value=out)
    return out


def tab_folder(kind: str) -> Path:
    folder = config.data_dir() / "agent-tabs" / kind
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    os.chmod(folder, 0o700)
    return folder


def _write_private(path: Path, data: dict) -> None:
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    part = path.with_name(path.name + f".part-{os.getpid()}")
    with os.fdopen(os.open(part, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as fh:
        fh.write(json.dumps(data, indent=2) + "\n")
    os.replace(part, path)


def _servers(path: Path) -> dict:
    data = json.loads(path.read_text(encoding="utf-8") or "{}") if path.exists() else {}
    if not isinstance(data, dict) or not isinstance(data.get("mcpServers", {}), dict):
        raise OSError(f"{path} is not an MCP servers file FormBlocks can read, so it was left alone")
    return data


def tab_file(kind: str, folder: Path) -> Path:
    return folder.joinpath(*TAB_FILES[kind])


def tab_entry(kind: str, port: int, token: str) -> dict:
    if kind == "grok":
        return {"type": "http", "url": mcp_url(port), "headers": {HEADER: token}}
    return {"serverUrl": mcp_url(port), "headers": {HEADER: token}}


def write_tab_file(kind: str, folder: Path, port: int, token: str) -> None:
    path = tab_file(kind, folder)
    data = _servers(path)
    data.setdefault("mcpServers", {})[SERVER] = tab_entry(kind, port, token)
    _write_private(path, data)


def remove_tab_file(kind: str, folder: Path, token: str) -> None:
    path = tab_file(kind, folder)
    try:
        data = _servers(path)
        entry = data.get("mcpServers", {}).get(SERVER)
        if not isinstance(entry, dict) or (entry.get("headers") or {}).get(HEADER) != token:
            return
        del data["mcpServers"][SERVER]
        _write_private(path, data)
    except (OSError, ValueError):
        return


def write_cursor(folder: Path) -> None:
    path = folder / ".cursor" / "mcp.json"
    entry = {"url": "${env:" + MCP_URL_VAR + "}", "headers": {HEADER: "${env:" + TOKEN_VAR + "}"}}
    data = _servers(path)
    if data.get("mcpServers", {}).get(SERVER) == entry and (path.stat().st_mode & 0o077) == 0:
        return
    data.setdefault("mcpServers", {})[SERVER] = entry
    _write_private(path, data)


def _write_text(path: Path, text: str) -> None:
    if path.is_file() and path.read_text(encoding="utf-8") == text:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_name(path.name + f".part-{os.getpid()}")
    part.write_text(text, encoding="utf-8")
    os.replace(part, path)


def _copy_tree(source: Path, target: Path) -> None:
    wanted = {p.relative_to(source): p for p in source.rglob("*") if p.is_file() and p.name not in SKIP_FILES}
    if target.is_dir():
        for p in sorted(target.rglob("*"), reverse=True):
            if p.is_file() and p.relative_to(target) not in wanted:
                p.unlink()
    for rel, p in wanted.items():
        _write_text(target / rel, p.read_text(encoding="utf-8"))


def guide_text(kind: str) -> str:
    skill = ".agents/skills/" + SKILL + "/SKILL.md"
    lines = [f"# {TITLES.get(kind, kind)} in FormBlocks' agent dock", "", NOTE, "",
             f"Read `{skill}` before the first change when it is here; it routes to the right sub-skill for each task.",
             f"For building instructions or a step-by-step booklet, read `.agents/skills/{SKILLS[1]}/SKILL.md` as well.",
             "Fetching the LDraw parts library needs the person's own consent in the window; never ask the engine to fetch it."]
    return "\n".join(lines) + "\n"


def write_guide(kind: str, folder: Path) -> None:
    for name in SKILLS:
        source = config.REPO_DIR / "skills" / name
        if source.is_dir():
            _copy_tree(source, folder / ".agents" / "skills" / name)
    _write_text(folder / "AGENTS.md", guide_text(kind))
    if kind == "cursor":
        _write_text(folder / ".cursor" / "rules" / "formblocks.mdc", "---\ndescription: FormBlocks' agent dock tab\nalwaysApply: true\n---\n\n" + guide_text(kind))


def claude_args(port: int, prompt: str | None, resume: str | None) -> list[str]:
    config_json = json.dumps({"mcpServers": {SERVER: {"type": "http", "url": mcp_url(port), "headers": {HEADER: "${" + TOKEN_VAR + "}"}}}})
    args = ["--mcp-config", config_json, "--allowedTools", f"mcp__{SERVER}", "--append-system-prompt", NOTE]
    if resume:
        args += ["--resume", resume]
    if prompt:
        args += ["--", prompt]
    return args


def codex_args(port: int) -> list[str]:
    return ["-c", f'mcp_servers.{SERVER}.url="{mcp_url(port)}"',
            "-c", f'mcp_servers.{SERVER}.env_http_headers={{"{HEADER}"="{TOKEN_VAR}"}}',
            "-c", f"developer_instructions={json.dumps(NOTE)}"]


TYPE_QUIET, TYPE_LIMIT = 0.8, 30.0


def through_interpreter(path: str) -> bool:
    return agent_lookup.windows() and windows_start.needs_interpreter(path)


def start_words(path: str, extra: list[str], env: dict | None = None) -> list[str]:
    if agent_lookup.windows():
        return windows_start.argv(path, extra, env)
    return agent_lookup.start_argv([path, *extra])


def as_typed(prompt: str) -> str:
    return prompt.replace("\r\n", "\n").replace("\r", "\n") + "\r"


def type_when_ready(session, prompt: str) -> None:
    def wait() -> None:
        start = time.monotonic()
        seen, still = -1, start
        while time.monotonic() - start < TYPE_LIMIT and session.alive and terminal.SESSIONS.get(session.id) is session:
            if session.size != seen:
                seen, still = session.size, time.monotonic()
            elif seen > 0 and time.monotonic() - still >= TYPE_QUIET:
                terminal.write(session.id, as_typed(prompt))
                return
            time.sleep(0.1)

    threading.Thread(target=wait, name=f"first-message-{session.id}", daemon=True).start()


def open_terminal(kind: str, port: int, cols: int, rows: int, prompt: str | None = None, resume: str | None = None) -> dict:
    if kind not in KINDS:
        raise ValueError(f"No agent program called {kind}")
    with _open_lock:
        if kind == "claude" and prompt and not resume:
            running = terminal.live("claude")
            if running is not None:
                terminal.write(running.id, as_typed(prompt))
                return running.describe()
        found = usable(kind)
        if found.state != "runs" or not found.path:
            raise LookupError(said(found))
        typed = prompt if kind == "claude" and prompt and through_interpreter(found.path) else None
        extra = claude_args(port, None if typed else prompt, resume) if kind == "claude" else codex_args(port) if kind == "codex" else []
        own = tab_folder(kind) if kind in OWN_FOLDER else None
        folder = own or Path(terminal.workdir())
        token = guard.issue_run_token(SCOPE, kind)
        env = agent_lookup.child_env(found.path, base=terminal.base_env(), extra={TOKEN_VAR: token, MCP_URL_VAR: mcp_url(port)}, shell_timeout=SHELL_WAIT)
        filed = kind in TAB_FILES
        try:
            argv = start_words(found.path, extra, env)
            if own:
                write_guide(kind, own)
            if kind == "cursor":
                write_cursor(own)
            if filed:
                write_tab_file(kind, own, port, token)
            session = terminal.open_session(str(folder), cols, rows, found.title, argv, env, kind)
        except BaseException:
            guard.revoke_run_token(token)
            if filed:
                remove_tab_file(kind, own, token)
            raise
        if kind == "claude" and prompt:
            session.argv = start_words(found.path, claude_args(port, None, resume), env)
        if typed:
            type_when_ready(session, typed)
        session.on_close.append(lambda: guard.revoke_run_token(token))
        if filed:
            session.on_close.append(lambda: remove_tab_file(kind, own, token))
        return session.describe()
