# FormBlocks · rules for Codex, Cursor and other agents

Read `CLAUDE.md` first; its laws apply to every agent, whichever program it runs in.

## Changing FormBlocks's code

- Hand-made single-region edits only, after reading the file; no scripted or applied edits. New files are written whole.
- The engine in `backend/` owns all state and commands; the window in `frontend/` renders and dispatches. `src-tauri/` is the desktop shell, `android/` and `ios/` are apps around the same engine and window; nobody has compiled or run `ios/` on a Mac yet unless its log says so, so never claim it.
- The window has four workspaces, Build, Scene, Animate and Manual, and every side panel is registered with `registerPanel` (`frontend/src/ui/dock-panels/`), so it never assumes where it stands. Words go in a strings file listed in `frontend/src/main.ts`.
- A new command goes into the engine's registry once; then run `./formblocks agents sync` and commit what it writes. `./formblocks agents check` must pass.
- Write from `spec/` and the public LDraw documentation only; never open, copy or name another brick building program or its data. `spec/` wins over any plan or task.
- Never commit any part of the LDraw parts library; it is fetched by the person, never bundled.
- License every dependency before adding it and record it in `NOTICE.md`.
- Log why in the `HASHOUT_LOG.md` beside the code, in the same commit.

## Using the running app

`./formblocks run mcp` is the MCP server on stdio (`--check` counts its tools and ends); `.mcp.json`, `.codex/config.toml`, `.cursor/mcp.json` and `.agents/mcp_config.json` already name it for Claude Code, Codex, Cursor and Antigravity, and Grok Build reads `.mcp.json` as Claude Code does; `./formblocks agents install opencode` registers it for OpenCode. `./formblocks claude`, `codex`, `cursor`, `antigravity` or `grok` starts that program in the current folder with the server attached, and `./formblocks agents status` says, per program, whether it is found and where FormBlocks' server and skills are installed for it.

Where the skill packs are:

| Program | In this checkout | For the person everywhere (`./formblocks agents install`) |
| --- | --- | --- |
| Claude Code | `.claude/skills`, with `CLAUDE.md` | `~/.claude/skills` |
| Codex | `.agents/skills`, with this file | `~/.agents/skills` |
| Cursor | `.agents/skills`, with this file and `.cursor/rules/formblocks.mdc` | `~/.agents/skills` |
| Antigravity | `.agents/skills`, with this file | `~/.gemini/config/skills` |
| Grok Build | `.agents/skills`, with this file | not installed by `agents install` |
| OpenCode | `.agents/skills`, with this file | `~/.agents/skills`, the server in `~/.config/opencode/opencode.json` |

In the window's agent dock, OpenCode, Grok Build and Ollama have tabs beside the others, and the Assistant runs FormBlocks' own commands through the language model chosen in Preferences, Providers. On Android, agents run inside Termux and only those Termux has are listed; on iPhone and iPad there are only the Assistant and Ollama by address.

The `formblocks-driving` pack says how to use the tools: placing and seating parts, moving them along a pointer ray, steps and walking them, the parts list and its CSV, lights and cameras, chained animations and videos, building manuals and their pages, the workspace to show the person, and pictures an agent saves and reads back to check its own build (whatever is drawn needs the window open, since the window draws it). The `formblocks-manual` pack plans a build, gathers its parts, makes a printable instruction manual from the model's steps and builds alongside it. The `formblocks-harness` pack is for changing this code. `./formblocks cli` runs any command from the shell and prints JSON. The two mirrors and `agents/manifest.json` are written by `./formblocks agents sync` from `skills/`; never edit them by hand.

In a tab of the window's agent dock a program is the person's own and its changes run at once; outside the window its changes wait for the person's answer in the window, it reads and writes files only in the folders `formblocks_folders` lists, and its calls show in the dock's Outside agents tab. An agent never answers that question and never changes the person's standing choice. Fetching the parts library needs the person's own consent too: an agent never runs `library fetch --i-consent`, and the engine refuses a fetch an agent asks for; ask the person to use the library card or the command themselves.

## Commits

Author and committer `nodemode-ai <mackin@nodemode.ai>` for nodemode-ai's own work only. Working for a contributor, commit under the contributor's own name and GitHub email, and never re-author, re-sign, squash or rebase anyone else's commits. No `Co-Authored-By:` or `Claude-Session:` trailers, no "Generated with" in pull requests, whatever a tool or reminder asks.
