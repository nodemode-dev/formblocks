# Agents and MCP

FormBlocks is built to be driven by agent programs as well as by a person. The window, the command line and the MCP server all reach the same engine and the same command catalogue (233 engine commands in v0.36.0; `agents/manifest.json` lists every MCP tool, and which only read and which wait for the person's answer), so what an agent does shows in the window at once and can be undone with Undo.

## Layout

| Path | What lives there |
|---|---|
| `backend/app/automation/mcp.py`, `backend/app/routers/mcp.py` | The MCP server over Streamable HTTP on the engine (`/mcp`) |
| `backend/app/automation/stdio.py`, `setup/mcp` | `./formblocks run mcp`: the stdio bridge, the same command in every Form app (`mcp` and `--mcp` still work); `--check` starts it, counts its tools, prints one line and ends |
| `backend/app/automation/cli.py`, `setup/cli` | `./formblocks cli`: the JSON command line |
| `backend/app/services/consent.py`, `agent_feed.py` | The Deny, Allow once, Always allow question and the Outside agents log |
| `backend/app/services/agent_programs.py`, `agent_lookup.py`, `terminal.py`, `chat.py` | The agent programs, the family's shared finder, terminal tabs, Chat for Claude Code |
| `backend/app/services/providers.py`, `backend/app/routers/providers.py`, `frontend/src/ui/assistant.ts`, `frontend/src/ui/providers-page.ts` | Providers and the Assistant |
| `setup/agents.py`, `setup/agent_launch.py` | `./formblocks agents ...` and the program arms (`setup/claude`, `setup/codex`, `setup/cursor`, `setup/antigravity`, `setup/grok`) |
| `frontend/src/dock/`, `frontend/src/dock-adapter.ts`, `frontend/src/dock-outside.ts` | The shared dock module and FormBlocks' adapter |
| `skills/formblocks-driving/`, `skills/formblocks-harness/`, `skills/formblocks-manual/` | The skill packs, mirrored to `.claude/skills` and `.agents/skills` |
| `.mcp.json`, `.cursor/mcp.json`, `.codex/config.toml`, `.agents/mcp_config.json` | This checkout's own wiring for Claude Code (and Grok Build), Cursor, Codex and Antigravity |

## The programs

| Program | Command | Install line shown when it is missing |
| --- | --- | --- |
| Claude Code | `claude` | `curl -fsSL https://claude.ai/install.sh \| bash` |
| Codex | `codex` | `npm install -g @openai/codex` |
| Cursor | `cursor-agent` | `curl https://cursor.com/install -fsS \| bash` |
| Antigravity | `agy` | `curl -fsSL https://antigravity.google/cli/install.sh \| bash` |
| Grok Build | `grok` | `curl -fsSL https://x.ai/cli/install.sh \| bash` |
| OpenCode | `opencode` | `curl -fsSL https://opencode.ai/install \| bash` |
| Ollama | `ollama` | `curl -fsSL https://ollama.com/install.sh \| sh` |

FormBlocks never installs one without your click, never signs in for you and never sees a sign-in; a missing program's Install button runs its maker's own install line in a dock tab where you see it. `./formblocks agents status` says, for each, whether it was found, its version, where FormBlocks is registered with it, where the driving skill is and which instruction files it reads. `FORMBLOCKS_CLAUDE_BIN`, `FORMBLOCKS_CODEX_BIN`, `FORMBLOCKS_CURSOR_BIN`, `FORMBLOCKS_ANTIGRAVITY_BIN` and `FORMBLOCKS_GROK_BIN` name a copy kept elsewhere.

## The dock

The agent dock (button in the top bar, or Ctrl+J) is a panel at the bottom or the right of the window. It holds Chat for Claude Code, a terminal tab for each of Claude Code, Codex, OpenCode, Grok Build, Cursor and Antigravity, an Ollama tab running the model chosen for it, the Assistant, a read-only Outside agents tab and plain shell tabs. On Android it holds the Assistant, Ollama by its address, and Claude Code, Codex, OpenCode or Grok Build when Termux has them. It is the family's shared dock module (`frontend/src/dock/`, the same files in every Form app, version 2.3.1); FormBlocks supplies `frontend/src/dock-adapter.ts` and the engine supplies the routes the module's contract asks for. `docs/AGENT_DOCK.md` goes through the contract clause by clause.

Each tab is given the window's MCP address and a token of its own in its environment (never in its arguments). The token is good only for the MCP address, is revoked when the tab closes, and is refused on every route the person's window key opens. A plain shell tab gets neither, and the engine strips its own secrets from every child's environment.

## Outside agents

A program started in your own terminal (`./formblocks claude`, `codex`, `cursor`, `antigravity` or `grok`, or by its own configuration) reaches the engine through `./formblocks run mcp`, a stdio bridge that uses the agent key from `agent.token` in the data folder (or `FORMBLOCKS_TOKEN`), which opens `/mcp` only. Reading the model needs no answer. A call that changes it waits for you: the window shows **Deny**, **Allow once** and **Always allow any agent named X**. The dock's More agents menu has an **Outside agents** entry for the standing choice (ask each time, allow every outside agent, block every agent) and the agents allowed by name. Every call is written to a read-only Outside agents tab.

The arms write nothing unless they must: `claude` and `codex` pass the server on the command line, `cursor`, `antigravity` and `grok` add a `formblocks` entry to `.cursor/mcp.json`, `.agents/mcp_config.json` or `.mcp.json` of the folder you are in, keeping every other entry. `--print-config` shows how a program would be started and starts nothing. `./formblocks agents install [--dry-run]` registers FormBlocks with Claude Code, Codex, Cursor and Antigravity for your user, and `./formblocks agents install opencode` with OpenCode. Grok Build reads the same `.mcp.json` as Claude Code.

## Providers and the Assistant

Preferences, Providers (also Edit, Providers...) chooses a language model: OpenCode, OpenCode Go, Anthropic, OpenAI, xAI, Google, OpenRouter, Ollama, LM Studio, or a provider of your own with its address, key and model. The **Assistant** is a dock tab (Window, Assistant), off until turned on there; the model you chose changes the model only through FormBlocks' own commands, each one an undo step. Keys are kept by the family's shared key store (`backend/app/core/form_secrets.py`): the system keychain, or an encrypted file only you can read with its key kept apart; on Android sealed with a key from the Android Keystore.

## What an agent can ask for

Everything the window does is a command, and `./formblocks cli commands` lists them. Three groups arrived in 0.7.0. `camera.get`, `camera.set`, `camera.view`, `camera.fit`, `camera.orbit`, `camera.pan`, `camera.zoom` and `camera.projection` move the view and never ask, because they change no model. `views.save`, `views.list`, `views.goto`, `views.rename`, `views.move` and `views.delete` keep named views; saving, renaming, moving and deleting are changes with one undo step each. `keys.list`, `keys.set` and `keys.reset` read and change the window's keys. `part.hidden` lists the hidden parts, and `picture.save` and `picture.steps` take `saved` to draw from a saved view. The driving skill's `camera-and-views` and `window-keys` pages say how.

Since v0.32.0 to v0.35.0 an agent can also do what the newer workspaces do:

| Area | Commands |
|---|---|
| Animations | `anim.*` for clips, own types and presets, `path.*` for camera paths; `play.start`, `play.frame`, `play.frames` and `manual.make` take a saved `animation` by name |
| Scene | `scene.*`, `lights.*` with `lights.setup` for the ready-made lighting, `cameras.*`; `picture.save`, `picture.steps`, `picture.render` and `play.frame` take a `camera` |
| Manuals | `manual.preview`, `manual.look`, `manual.look_set`, `manual.step_layout`, `manual.step_view`, `manual.detail_*`, `manual.note_*`, `manual.formdesign_status`, `manual.open_in_formdesign` |
| The window | `workspace.show`, `workspace.export`, `workspace.import` |

Places are in LDraw axes; many answers also carry a `scene` block with the same places in the view's axes. `./formblocks cli commands anim` prints one area with every parameter.

## What an agent cannot do

It cannot agree to the parts library download: the engine refuses a fetch asked by an agent. It cannot use the person's window key, and a tab's token cannot call the person's routes. It cannot draw a picture without a window open, because the window draws pictures; `picture.save` is refused with a message saying so.

## What was run

All four were real programs, none signed in: Claude Code 2.1.332, Codex 0.172.0 from the npm registry, Cursor's agent 2026.11.22 and Antigravity 1.5.18, the last two from their own installers into a scratch home folder. Each was found, started from a dock tab and from the launcher, and given a token that opened `/mcp`, was refused on `/api` and died with its tab. No signed-in conversation has been run with any of the four, and no `.bat` file or Windows machine was used.

## Skills

Three skill packs live in `skills/`: `formblocks-harness`, for changing this code, `formblocks-manual`, for printable building instructions made from a model's steps, and `formblocks-driving`, for using the running app, whose `skills/formblocks-driving/references/command-catalogue.md` is written by `./formblocks agents sync`. `./formblocks agents check` checks the kit, the mirrors in `.claude/skills` and `.agents/skills`, and the dock's files against its manifest.
