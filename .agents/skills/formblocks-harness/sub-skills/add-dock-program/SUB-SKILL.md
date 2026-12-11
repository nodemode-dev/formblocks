---
name: add-dock-program
description: Adds an agent program, or another kind of tab, to FormBlocks's agent dock and to the launcher, the way Claude Code, Codex, Cursor and Antigravity were added, without touching the shared dock module. Use when adding or changing an agent program the dock or ./formblocks starts, its MCP entry, token, instructions or skills folder, a read-only tab kind like Outside agents, or when agents status, agents install or agents check must learn a program.
---

# Add a dock program or kind

Load `sub-skills/laws-and-logs/SUB-SKILL.md` first. `docs/AGENT_DOCK.md` is the per-program table and clause audit as 0.4.0 left it; read it before changing anything here, and tell its owner what changed.

## What never changes

- `frontend/src/dock/` is the family's shared module, the same bytes in every app, checked against its `MANIFEST.json` by `./formblocks agents check`. Never edit a file there. Its `CONTRACT.md` (sixteen clauses and the 2.1.0, 2.2.0, 2.2.1 and 2.3.0 sections) says what the adapter and the engine owe it.
- The module knows five programs in `agents.ts`: `claude`, `codex`, `cursor`, `antigravity`, `grok`. A kind it does not know needs no change in the folder either: the adapter lists its id in `tabs().builtin`, its status answer carries a `label`, and the module draws it with the terminal picture and the shared sentences (CONTRACT, "A kind that is not in the list").
- A tab's token is made when the tab opens, is good for `/mcp` only, is passed in the environment and never in the arguments, and is revoked when the tab closes. The window key never reaches a child, and a plain shell gets no token.

## Where a program is wired

| Place | What it holds for each program |
| --- | --- |
| `backend/app/services/agent_lookup.py` | The family finder's row: title, executable names, the settings key, the install line (and a Windows one), the known install folders. |
| `backend/app/services/agent_programs.py` | `KINDS`, `OVERRIDES` (`FORMBLOCKS_[PROGRAM]_BIN`), `TITLES`; how its tab learns the server (`claude_tab` and `claude_argv`, which name a private settings file; `codex_args`; or a file in its own folder for those in `OWN_FOLDER`, written by `write_cursor` or, for the kinds in `TAB_FILES`, `write_tab_file`); every start goes through the finder's `start_argv`, never a hand-built command line; `write_guide`, which gives an own-folder program `AGENTS.md`, the driving pack and any rules file; `signed_in` when the program has a status command; `report()` for clause 10. |
| `backend/app/routers/terminal.py` | The contract route's `kinds`, from `KINDS` plus `shell` and `agent`. |
| `frontend/src/dock-adapter.ts` | `Extra`, the kinds beyond the module's own types; `ALL`, the offered list; `engineOffers()`, which narrows it by the engine's contract version. |
| `setup/agent_launch.py`, `setup/[program]` and its `.bat` twin, the root `formblocks` and `formblocks.bat` | The arm that starts the program outside the window with `./formblocks mcp` attached, by arguments or by adding `formblocks` to a file in the caller's folder, and `--print-config`. The launcher's help text names it. |
| `setup/agents.py` | `install_*` (the user's own MCP file and skills folder), `where_registered`, `user_skills`, `instructions_of`, `status`, and the checks in `check_agent_files` and `check_tab_files`. |
| Repository files | The program's MCP file (`.mcp.json`, `.codex/config.toml`, `.cursor/mcp.json`, `.agents/mcp_config.json`) naming `formblocks` as `./formblocks mcp`, and its instruction file (`CLAUDE.md`, `AGENTS.md`, `.cursor/rules/formblocks.mdc`). |

## Steps for a program

1. Find out from the program's own public documentation how it reads an MCP server (arguments, a file in its working folder, or the user's file), instructions and a skills folder. Record the sources in the hashout log; never guess a flag.
2. Add its finder row and `KINDS`, `OVERRIDES`, `TITLES` entries. If it reads servers only from a file, give it its own folder under the data folder (`OWN_FOLDER`, mode 0700) and write that file at each open with mode 0600: name the token through the environment when the program expands variables (Cursor's `${env:...}`), otherwise write it and take the entry out when the tab closes (Antigravity, Grok).
3. Add it to `Extra` and `ALL` in the adapter when the module's types do not have it, and to the version gate in `engineOffers()`.
4. Add the launcher arm and its `.bat` twin, route it in both launchers, name it in the help text.
5. Teach `setup/agents.py`: install, status (registered where, skills where, instructions), check.
6. Add the repository's MCP file and point its instruction file at `AGENTS.md`, `CLAUDE.md` and the two packs; `./formblocks agents sync`, then `agents check`.
7. Log the decision in `backend/HASHOUT_LOG.md` and `setup/HASHOUT_LOG.md` in the same commits, one unit per commit.

## Steps for a tab kind

The Outside agents tab is the model: kind `agent`, read only, made by the engine (`terminal.feed()`), never opened by `POST`. The engine announces it on the live channel (`{"type": "terminals"}`) and the adapter adopts it with `dock.sync()` without taking the front. A status line is `terminal.set_status`, sent as a binary `{"type": "status", "text"}` frame. A new kind follows the same path: a session kind in `terminal.py`, listed in the contract route, adopted by the adapter.

## Checking

Nothing may sign in or start a paid turn. On 27 November 2026 the first four programs were real on a check machine: Claude Code from the machine, Codex from the npm registry into a scratch prefix, and Cursor's agent and Antigravity from their own installers into a scratch home folder given to the engine as `HOME`, so the finder found them in their known folders.
When an installer cannot be reached, or for a program being added, use a stand-in: a script under `/tmp` named as the program, put on the path through `FORMBLOCKS_[PROGRAM]_BIN`, which records its arguments, folder, environment names and the MCP entry it finds, then calls the MCP address with the token it was given. Open its tab in the window headless (`sub-skills/verify/SUB-SKILL.md`), then check: `formblocks_status` with the tab's token answers 200, `/api/terminal` with it 403, the token absent from the arguments, 401 after the tab closes, the shell tab's environment without either variable, `./formblocks [program] --print-config`, `./formblocks agents status`, and layout shift 0 opening and closing the tab. Say which programs were real and which were stand-ins.
