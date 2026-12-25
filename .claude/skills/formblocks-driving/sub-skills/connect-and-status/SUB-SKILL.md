---
name: connect-and-status
description: Connects an agent program to FormBlocks's MCP server, makes the first calls and explains when a change waits for the person. Use when registering the formblocks server, when a call is refused or waits, and to read status, the command list and the document.
---

# Connect and status

## Registering the server

The server is the launcher's `run mcp` command: `[checkout]/formblocks run mcp` on stdio, where `[checkout]` is the folder FormBlocks was cloned or installed into (`formblocks.bat run mcp` on Windows; `mcp` alone still works). `./formblocks run mcp --check` starts it, counts its tools, prints one line and ends. The checkout already carries the registration for agent programs started inside it: `.mcp.json` (Claude Code), `.codex/config.toml` (Codex), `.cursor/mcp.json` (Cursor) and `.agents/mcp_config.json` (Antigravity) name the server `formblocks`. `./formblocks claude`, `codex`, `cursor` or `antigravity` starts that program in the current folder with the server attached. `./formblocks agents status` says per program whether it is found and where the server and the driving pack are registered for it. To register it for a program everywhere, the person runs `./formblocks agents install` (with `--dry-run` first to see what would change); it writes the same entry into each program's own settings and copies the driving pack where that program looks for skills.

`./formblocks run mcp` is a bridge to the running engine when one answers on this computer, so the window shows every change; when none answers it works alone on the same data folder (headless). `--connect HOST:PORT` (or `auto`) insists on a running engine and never falls back; `--headless` never looks for one; `--settings-dir ''` gives a throwaway data folder for a trial. A program started from a tab of the window's agent dock is already connected over HTTP; see `sub-skills/agent-dock/SUB-SKILL.md`.

## The first calls

1. `formblocks_status`: `app`, `version`, `revision`, `placements` (the count in the whole model), `path` (the model's file, or null), `dirty` (unsaved changes), `commands`, `data_folder`, `engine` (`running` when the window's engine answers, `headless` when this server works alone), and `outside_agents`, the person's standing choice: `ask`, `allowed` or `blocked`.
2. `formblocks_list_commands`: every command with its name, title, summary, parameters, kind (`read`, `view`, `change`, `file` or `setting`) and its `cmd_` tool. This is the catalogue the window's palette shows.
3. `cmd_model_tree`, or `formblocks_get_doc` for everything: the submodels, their steps and placements, the selection and the revision. The revision rises with every change, undo and redo included, whoever made it.
4. `cmd_library_status`: whether a parts library is in use. Without one nothing can be placed, and only the person can fetch it.
5. `formblocks_folders`, before the first file you write.

## When a change waits

Reading and view commands never wait. A change, file or setting command (and undo and redo) from an outside agent waits for the person in the window, or is refused when nobody can be asked. `sub-skills/working-with-the-person/SUB-SKILL.md` says when the window asks, what each answer does, and what to do after a decline.

## Results and errors

- A command's result is `{ok, command, result, revision}`; undo and redo answer `{revision, labels, label}` with the titles of the steps taken back or put back.
- A change's result also carries `undo`, the label the person's Edit menu shows for it.
- A bad call is refused with one plain sentence: a missing or mistyped parameter, a placement id that does not exist, a part the library does not have, a place the overlap check refuses, an unknown tool. Fix the call; do not repeat it unchanged.
- A tool the server does not list does not exist. Use `formblocks_execute` with a name from `formblocks_list_commands`, never a guessed tool name.
