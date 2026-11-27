# The agent dock in FormBlocks

FormBlocks carries the Form family's agent dock, the shared module in `frontend/src/dock/` (version 2.2.1, the same bytes in every app, checked against its `MANIFEST.json` by `./formblocks agents check`). The dock is a panel at the bottom or the right of the window with terminal tabs, Chat, and a tab for each of four agent programs: Claude Code (`claude`), Codex (`codex`), Cursor (`cursor-agent`) and Antigravity (`agy`). The module never talks to the engine itself; `frontend/src/dock-adapter.ts` turns its calls into the engine's routes, and the engine meets the module's `CONTRACT.md`. This page says what each program gets, clause by clause, and what was run in this build to show it. It was written for 0.4.0 and brought up to date on 27 November 2026 for 0.5.0.

## Each program

| | Claude Code | Codex | Cursor | Antigravity |
| --- | --- | --- | --- | --- |
| Program | `claude` | `codex` | `cursor-agent` (also `agent` when its real path holds "cursor") | `agy` |
| How it is found | The family finder `backend/app/services/agent_lookup.py`: `FORMBLOCKS_CLAUDE_BIN`, the engine's PATH, the known install folders, then the person's shell PATH | The same, with `FORMBLOCKS_CODEX_BIN` | The same, with `FORMBLOCKS_CURSOR_BIN` | The same, with `FORMBLOCKS_ANTIGRAVITY_BIN` |
| Install line shown when missing | `curl -fsSL https://claude.ai/install.sh \| bash` (Windows: `irm https://claude.ai/install.ps1 \| iex`) | `npm install -g @openai/codex` | `curl https://cursor.com/install -fsS \| bash` | `curl -fsSL https://antigravity.google/cli/install.sh \| bash` (Windows: `irm https://antigravity.google/cli/install.ps1 \| iex`) |
| Signed in | `claude auth status` (true, false or null) | `codex login status` (true, false or null) | null: no status command checked | null: Antigravity has none |
| Dock tab: working folder | The terminal folder (the repository from source, the home folder in the desktop build) | The terminal folder | `agent-tabs/cursor` in the data folder, mode 0700 | `agent-tabs/antigravity` in the data folder, mode 0700 |
| Dock tab: how it learns the MCP address and its token | `FORMBLOCKS_MCP_URL` and `FORMBLOCKS_TAB_TOKEN` in its environment; `--mcp-config` names the server `formblocks_tab` with the header `X-FormBlocks-Token: ${FORMBLOCKS_TAB_TOKEN}`, so the token is read from the environment | The same two variables; `-c mcp_servers.formblocks_tab.url=...` and `env_http_headers` naming the variable | The same two variables; the folder's `.cursor/mcp.json` (0600) names them as `${env:...}` and holds no token | The same two variables, and the folder's `.agents/mcp_config.json` (0600) holds `formblocks_tab` with `serverUrl` and the token, every other entry kept, the entry taken out when the tab closes |
| Dock tab: instructions and skills | `--append-system-prompt` with the tab's note; `CLAUDE.md` and `.claude/skills` when the folder is the repository | `-c developer_instructions` with the tab's note; `AGENTS.md` and `.agents/skills` when the folder is the repository | The folder's `AGENTS.md`, `.cursor/rules/formblocks.mdc` and `.agents/skills/formblocks-driving`, written at each open from the repository's `skills/` | The folder's `AGENTS.md` and `.agents/skills/formblocks-driving`, written the same way |
| Outside the window | `./formblocks claude`: `--mcp-config` naming `./formblocks mcp`, `--allowedTools mcp__formblocks`, `--append-system-prompt` naming the driving skill's path | `./formblocks codex`: `-c mcp_servers.formblocks.command`, `args`, `startup_timeout_sec`, `tool_timeout_sec` and `developer_instructions` with the same note as Claude Code's; no file is changed | `./formblocks cursor`: adds `formblocks` to `.cursor/mcp.json` of the current folder when missing, every other entry kept | `./formblocks antigravity`: adds `formblocks` to `.agents/mcp_config.json` of the current folder when missing, every other entry kept |
| Repository files | `.mcp.json`, `CLAUDE.md`, `.claude/skills` | `.codex/config.toml`, `AGENTS.md`, `.agents/skills` | `.cursor/mcp.json`, `.cursor/rules/formblocks.mdc`, `AGENTS.md` | `.agents/mcp_config.json`, `AGENTS.md`, `.agents/skills` |
| For this user everywhere (`./formblocks agents install`) | `claude mcp add --scope user formblocks`, skill in `~/.claude/skills` | `[mcp_servers.formblocks]` in `~/.codex/config.toml`, skill in `~/.agents/skills` | `~/.cursor/mcp.json`, skill in `~/.agents/skills` | `~/.gemini/config/mcp_config.json`, skill in `~/.gemini/config/skills` |
| Proven here on 27 November 2026 (0.5.0) | Real program, version 2.1.332, not signed in | Real program from the npm registry, version 0.172.0, in a scratch npm prefix, not signed in | Real program from Cursor's installer, version 2026.11.22-e9042b2, in a scratch home, not signed in | Real program from Antigravity's installer, version 1.5.18, in a scratch home, not signed in |

`./formblocks agents status` prints the same per program for the computer it runs on: found or not, the path and version, where a `formblocks` server is registered (the repository's file and the user's own), where the driving skill is, which instruction files the repository gives it, and how it is started in the dock and outside it (`--json` for one object).

A tab's token is made when the tab opens, is good only for `/mcp`, and is revoked when the tab closes. It is never an argument of the program and never accepted on the person's routes under `/api`. A plain shell tab gets no token and no MCP address, and the engine removes its own secrets (the window key, an inherited tab token and address, the keys of `backend/.env`) from every child's environment.

## The sixteen clauses

| Clause | How FormBlocks meets it | Where |
| --- | --- | --- |
| 1. The caller | The holder of the window key; a tab's token is refused (403) on every dock route | `backend/app/core/guard.py` |
| 2. Stream authentication | The window key as `?token=` on the websocket; no tickets | `frontend/src/io/api.ts`, `guard.py` |
| 3. The record | `{id, title, alive, kind, tip}`; kinds `shell`, `claude`, `codex`, `cursor`, `antigravity` and `agent` | `backend/app/services/terminal.py` |
| 4. Open | `POST /api/terminal` and `/api/terminal/agent`; sizes clamped; a prompt is typed into a running Claude Code tab, and on Windows, when the program is a `.cmd` or `.bat` file, into the new tab once the program has started, never onto the command interpreter's line; `resume` always makes a new tab | `backend/app/routers/terminal.py`, `agent_programs.py` |
| 5. Restart | Same id, program started again, screen cleared; a Claude Code tab's first prompt is not sent again | `terminal.py`, `agent_programs.py` |
| 6. Close | Kills the program, safe to repeat | `terminal.py` |
| 7 to 9. The channel | Scrollback replayed on every attach, `exit` frame at once for an ended program, input and resize frames, a slow reader loses output | `routers/terminal.py` |
| 10. Status | `GET /api/agents/status`: the four programs in one call, cached for a minute, `note` a short sentence for a missing or broken program | `agent_programs.py` |
| 11. Launching | See the table above | `agent_programs.py`, `terminal.py` |
| 12. Chat | Claude Code in stream mode at `/api/agent/claude`; no `meter` and no `lead` | `backend/app/services/chat.py` |
| 13. Refusals | 401 and 403 refused, 424 not installed, 409 busy, 503 no PTY library | `routers/terminal.py`, `frontend/src/dock-adapter.ts` |
| 14. Availability | The adapter reads `GET /api/terminal/contract` at mount: only Chat without a PTY library | `dock-adapter.ts` |
| 15. Outside agents | The question in the window (deny, once, always), withdrawn on the live channel, listed again after a reload; the standing choice sealed in the data folder and set in the Outside agents dialog from the dock's menu | `backend/app/services/consent.py`, `frontend/src/io/outside-agents.ts`, `frontend/src/dock-outside.ts` |
| 16. Versions | `2.2.1` in `/api/terminal`, `/api/terminal/contract` and `/api/agents/status`; an older engine offers fewer tabs | `agent_programs.py`, `dock-adapter.ts` |
| 2.1.0 | The app's words, `openSettings`, the ask line on Claude Code | `dock-adapter.ts` |
| 2.2.0 | Antigravity listed in `tabs()` and reported in status; part names used by the checks below | `dock-adapter.ts`, `agent_programs.py` |
| 2.2.1 | The module's guide names the other three programs; nothing for the adapter to change | |

## Outside agents

An agent outside the window (any of the four started in a terminal, through `./formblocks <program>` or its own configuration) reaches the engine through the stdio bridge, `./formblocks mcp`, which posts to `/mcp` with the person's window key read from the data folder. A call that changes the model waits for the person's answer in the window, unless the standing choice is allowed or blocked. Each call and its outcome is written into a read-only Outside agents tab in the dock, made at the first call; while that tab is in front, the head says how many calls are still running, which includes a change waiting for the person's answer. The Outside agents entry of the dock's More agents menu opens a dialog with the standing choice and the agents allowed by name.

## What was run for 0.6.0, in the desktop build

The dock module and its adapter did not change in this version. What is new is that the dock was opened in the built desktop app for the first time: the Linux `deb` made by `./formblocks desktop build` from a fresh clone of the branch, unpacked with `dpkg -x` and started under a virtual display with a scratch data folder and a scratch home folder, driven by synthetic pointer and key events.

- The dock's button in the top bar opened the dock at the bottom with its Chat tab and the first-run guide. Chat named the real Claude Code 2.1.332, not signed in, with the sentence that says how to sign in; nothing was sent.
- The New Terminal button opened a shell tab in the home folder (the desktop build's terminal folder); `pwd` typed into it printed that folder, so input, output and the pseudo-terminal work through the frozen engine.
- Closing the window as a window manager does ended the shell, the engine, the shell tab's `bash` and the web view's processes, with no process left; the engine removed its lock and port files.

Not run in the desktop build: the four program tabs and the Outside agents tab (they are the same routes the 0.5.0 runs above used from source), macOS and Windows.

## What was run for 0.5.0, on 27 November 2026

All four programs were real this time; none was signed in, and no turn was taken with a model. Claude Code 2.1.332 was already on the computer; Codex 0.172.0 was installed from the npm registry into a scratch prefix; Cursor's agent 2026.11.22-e9042b2 and Antigravity 1.5.18 were installed by their own installers (both hosts answered this time) into a scratch home folder, which the engine was given as `HOME`, so the finder found them in their known install folders and not through an override. The engine ran from source on 127.0.0.1:9250 with a scratch data folder; each step was a request to the engine's own routes and a read of `/proc` for the process the tab started.

- Status: `GET /api/agents/status?fresh=true` found all four, with the path, the version from `--version`, how it was found and the install line.
- Each program's tab, opened with `POST /api/terminal/agent`: Claude Code and Codex started in the terminal folder (the repository), Cursor's agent in `agent-tabs/cursor` and Antigravity in `agent-tabs/antigravity` of the data folder (read from `/proc/<pid>/cwd`). The tab's token was in the program's environment for all four, and for Antigravity also in `.agents/mcp_config.json` there, mode 0600; it was on no command line of any process in the tab (`/proc/<pid>/cmdline`), and the window key was in no environment. With the tab open the token got 200 from `/mcp` (`initialize`) and 403 from `/api/settings`; after `DELETE /api/terminal/<id>` it got 401, the program's process was gone, and Antigravity's file no longer held it.
- Each program through the launcher arm (`./formblocks claude`, `codex`, `cursor`, `antigravity`, in a pseudo-terminal, from a scratch folder, with a tab token and a window key planted in the caller's environment): each program started in that folder with neither in its environment or command line; the Cursor and Antigravity arms wrote the `formblocks` entry into that folder's `.cursor/mcp.json` and `.agents/mcp_config.json`. With a short PATH and an empty home, the Codex, Cursor and Antigravity arms said where they had looked and gave the install line, exit 1.
- A first message with quotes, `&`, `%`, `|`, `<`, `^`, `!`, `%PATH%`, two line breaks and a leading dash, through a stand-in `claude` that records what it is given: from a dock tab it arrived unchanged as the last argument, in a folder named `odd & 50% folder`; with the start made to take the Windows path for a `.cmd` program, it was not on the command line and arrived as three typed lines instead. Through the launcher arm, from a folder named `arm & 50% dir`, the same kind of message (with `$HOME` and a backquoted command added) arrived unchanged. The arm's Windows check refused a `.cmd` program given such a message and let plain words through.
- An arm's first message (the words after `--`, `FORMBLOCKS_MESSAGE`, or an owner-only file named by `FORMBLOCKS_MESSAGE_FILE`) went to stand-ins for all four as each reads one: `-- <message>` for Claude Code and Codex, `agent -- <message>` for Cursor's agent, `--prompt-interactive=<message>` for Antigravity, a message starting with `-p` included.
- On Windows a program is started without the command interpreter when it is an npm or pnpm shim (its node script or its `.exe` is run directly), and FormBlocks' server is registered as the engine's Python with `formblocks_engine.py mcp`, since Node programs cannot start a `.bat`. Both were exercised only by making the code take its Windows path on Linux with shims written in npm's and pnpm's forms.

Not run: any `.bat` file and Windows itself, so the Windows paths were reasoned through and exercised only by making the code take them on Linux (`setup/HASHOUT_LOG.md`, `backend/HASHOUT_LOG.md`); macOS; a signed-in session of any program; the window's dock with these four real programs in a browser (the dock module and its adapter did not change in this version).

## What was run for 0.4.0

All against an engine on 127.0.0.1:8341 with its own data folder and the window on 5341, headless Chrome through Playwright:

- The dock at the bottom and at the right: every More agents row ends inside the menu and the menu inside the dock.
- Not installed (an engine with a short PATH and no login shell profile): the Claude Code button showed the install line with Copy, and the clipboard then held it; the menu rows for Codex, Cursor and Antigravity showed their sentence and install line, and the line copied by selection.
- Installed (the real Claude Code, the real Codex, stand-ins for Cursor and Antigravity): all four head buttons showed; each tab, opened by its head button or its menu row, ran its program with the token in its environment and not in its arguments, the window key absent; `formblocks_status` with that token answered 200, `/api/terminal` with it 403, and after the tab closed the token got 401 and the program was gone. A shell tab's environment had neither variable.
- An outside agent through `./formblocks cursor` (stand-in) and the server it registered: the question appeared in the window, an answer with a tab's token was refused 403, Allow once in the window let the change through, and the Outside agents tab showed the call and `done`.
- Layout shift under 4x CPU and a 200 KB/s, 150 ms network, hard reload with the dock open at each side: 0 on load, on opening and closing the More agents menu, on the Outside agents dialog, on a new shell tab and on opening and closing a program tab. Moving the dock, closing it and opening it each record one shift entry, every one marked as following the person's input (so 0 in the score), because the window's panels are rearranged to make room.

Not run here: the `.bat` twins (no Windows), a signed-in session of any program, the real Cursor agent and Antigravity (their installers' hosts are not reachable), and the desktop build.

## For the dock's owner

FormBlocks works around two things on its own side; the module would do better to handle them itself.

- The head of a dock at the right holds the tabs and seven buttons in one row. Below about 520 pixels a second tab is cut and the row scrolls, so with a shell, a program and the Outside agents tab open the person sees one and a half tabs. FormBlocks now asks for 520 pixels at least, 560 by default, and keeps 800 pixels for its own panels, so a window narrower than 1,320 pixels docks at the bottom. A head that wraps the buttons into a menu, or tabs that shrink to their icons, would let the dock be narrower.
- The first-run guide listens for Escape on the whole document in the capture phase and stops it, so while the guide is up, Escape never reaches an app dialog. FormBlocks returns false from `firstRun()` while one of its modal dialogs is shown, so the guide no longer starts over one; a dialog opened while the guide is already running still loses Escape to it. The guide could leave Escape alone when focus is outside its card.
- Ctrl+J opens the dock over an app dialog that is open and moves focus into the terminal, where Escape goes to the shell; the dialog then stays open until it is closed by its button.
