---
name: agent-dock
description: Explains how Claude Code, Codex, OpenCode, Grok Build, Cursor and Antigravity reach FormBlocks, from a tab of the window's agent dock or from outside the window, what each program is given, the Assistant and Ollama tabs, the dock on Android, and the person's question that an agent must never answer. Use when an agent was started from the dock or with ./formblocks and a program name, when deciding whether a change will wait for the person, when a call is refused for want of approval, or when asked to approve a change or fetch the parts library.
---

# The agent dock and its programs

FormBlocks' window has an agent dock: a panel at the bottom or the right with terminal tabs, Chat, the Assistant, and a tab for each agent program: Claude Code (`claude`), Codex (`codex`), OpenCode (`opencode`), Grok Build (`grok`), Cursor (`cursor-agent`), Antigravity (`agy`) and Ollama (`ollama`). Claude Code, Codex, Cursor, Antigravity and Grok Build can also run outside the window, in the person's own terminal. Where your program runs decides how it reaches the engine and whether a change waits for the person.

## Inside a dock tab, or outside

| | In a dock tab | Outside the window |
| --- | --- | --- |
| How it reaches the engine | The MCP server `formblocks_tab`, over HTTP at the engine's `/mcp`, with a token made for that tab | The MCP server `formblocks`, which is `./formblocks mcp` on stdio, a bridge to the running engine |
| Whose it is | The person's own: they opened the tab | Another program on the computer |
| A change, file or setting command | Runs at once, unless the person has blocked agents | Waits for the person's answer in the window, unless the standing choice is allowed (or that tool is always allowed) or blocked |
| Where files may be read and written | The open model's folder and the agent folder (`formblocks_folders`), never over a file | The same |
| Where the person sees your calls | Your own tab | The read-only Outside agents tab, one line per call with `done`, `refused` or `failed`, made at your first call |
| With no window open | There is no tab | Reading works; a change is refused at once |

The tools are the same either way: the seven `formblocks_*` tools and one `cmd_*` tool per command. Start with `formblocks_status`; its `engine` says `running` or `headless`, and `outside_agents` the standing choice (`ask`, `allowed`, `blocked`).

## What each program is given in a tab

| Program | The server and its token | Its instructions and skills | Working folder |
| --- | --- | --- | --- |
| Claude Code | `--mcp-config` naming `formblocks_tab` with the header `X-FormBlocks-Token: ${FORMBLOCKS_TAB_TOKEN}` | The tab's note by `--append-system-prompt`; `CLAUDE.md` and `.claude/skills` when the folder is the repository | The terminal folder: the repository from source, the home folder in the desktop app |
| Codex | `-c mcp_servers.formblocks_tab.url=...` with `env_http_headers` naming the token's variable | The tab's note by `-c developer_instructions`; `AGENTS.md` and `.agents/skills` in the repository | The terminal folder |
| Cursor | The folder's `.cursor/mcp.json`, which names the address and token only as `${env:...}` | `AGENTS.md`, `.cursor/rules/formblocks.mdc` and `.agents/skills/formblocks-driving`, written at each open | `agent-tabs/cursor` in the data folder |
| Antigravity | The folder's `.agents/mcp_config.json`, holding `formblocks_tab` with `serverUrl` and the token, removed when the tab closes | `AGENTS.md` and `.agents/skills/formblocks-driving` | `agent-tabs/antigravity` in the data folder |
| Grok Build | The folder's `.mcp.json`, holding `formblocks_tab` as `http` with the token, removed when the tab closes | `AGENTS.md` and `.agents/skills/formblocks-driving` | `agent-tabs/grok` in the data folder |
| OpenCode | `OPENCODE_CONFIG` names a private file holding `formblocks_tab` as a remote server whose header reads the token's variable | `AGENTS.md` and `.agents/skills/formblocks-driving` | `agent-tabs/opencode` in the data folder |

The Ollama tab runs `ollama run` with the model chosen for the Ollama provider; it has no MCP and cannot change the model. The Assistant tab is FormBlocks' own: the model chosen in Preferences, Providers runs FormBlocks' tools as a tab named Assistant, off until the person turns it on. On Android the dock has no terminals: it offers the Assistant, Ollama by address, and Claude Code, Codex, OpenCode or Grok Build only when Termux has them; Cursor and Antigravity never appear there. On iPhone and iPad there is no terminal and no other program either: the Assistant and Ollama by address only.

Every tab has `FORMBLOCKS_MCP_URL` and `FORMBLOCKS_TAB_TOKEN` in its environment and never in its arguments. The token opens `/mcp` and nothing else: any other route of the engine refuses it (403), and it stops working (401) when the tab closes. Do not try other routes with it; a refusal there is the design, so report it. A plain shell tab has no token and no MCP address.

## Outside the window

- `./formblocks claude`, `./formblocks codex`, `./formblocks cursor` or `./formblocks antigravity` starts that program in the current folder with the `formblocks` server attached for the run: Claude Code and Codex by arguments, which change no file; Cursor and Antigravity by adding `formblocks` to `.cursor/mcp.json` or `.agents/mcp_config.json` of that folder, keeping every other entry. `--print-config` as the first argument shows what it would do and changes nothing.
- A checkout already registers the server for programs started inside it: `.mcp.json` (Claude Code), `.codex/config.toml` (Codex), `.cursor/mcp.json` (Cursor), `.agents/mcp_config.json` (Antigravity).
- `./formblocks agents status` says, per program, whether it is found, its version, where the server is registered, where the driving pack is and which instruction files it reads. `./formblocks agents install [program]` registers the server and copies the pack for the person everywhere; it is theirs to run.

## The person's question, which only the person answers

When an outside agent sends a change, the window shows a question in the middle of the view: "Allow an agent calling itself [name] to make changes in FormBlocks?", then what it asked for ("It asked to run Save Picture, writing to [path]."), with every argument in full, and Deny, Allow once and, for most tools, Always allow, which covers that one tool for any outside agent. The person can also set the standing choice, and take back what was always allowed, in the Outside agents dialog from the dock's menu.

Never answer that question yourself, and never change the standing choice: not by clicking in the window, not by posting to the engine's routes with a key read from the data folder, not through a shell in a dock tab, and not by asking another agent to. An answer is the person's consent to your change; given by you it is no consent at all. If a change waits, say what you asked for and let the person decide. If it is declined, it stays declined (`sub-skills/working-with-the-person/SUB-SKILL.md`).

## The parts library fetch, which only the person consents to

Fetching the LDraw parts library is the person's consent too: it uses their network and disk and accepts the library's licence. No tool starts it, the engine refuses a fetch an agent asks for, and a dock tab's shell does not change that. Never run `library fetch --i-consent`, never type the consent words for the person, and never look for another way to download the library (`sub-skills/parts-library/SUB-SKILL.md`).

## Working beside the person

1. Say what you are about to change before a step that deletes parts or discards unsaved changes; the person is looking at the same model.
2. One command per step while the person follows along, so each undo step is one of yours. `formblocks_undo` takes back theirs and yours alike: undo only what you made.
3. When the person is editing in the window at the same time, read `model.tree` again before acting on an id.
4. A program that is not installed shows its install line in its dock tab. Installing it, and signing in to it, is the person's to do.
