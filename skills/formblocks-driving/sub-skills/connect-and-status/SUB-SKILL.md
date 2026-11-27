---
name: connect-and-status
description: Connects an agent program to FormBlocks's MCP server, makes the first calls and explains when a change waits for the person. Use when registering the formblocks server, when a call is refused or waits, and to read status, the command list and the document.
---

# Connect and status

## Registering the server

The server is the launcher's `mcp` command: `[checkout]/formblocks mcp` on stdio, where `[checkout]` is the folder FormBlocks was cloned or installed into (`formblocks.bat mcp` on Windows). The checkout already carries the registration for agent programs started inside it: `.mcp.json`, `.codex/config.toml` and `.cursor/mcp.json` name the server `formblocks`. To register it for an agent program everywhere, the person runs `./formblocks agents install` (with `--dry-run` first to see what would change); it writes the same entry into each program's own settings.

`./formblocks mcp` is a bridge to the running engine when one answers on this computer, so the window shows every change; when none answers it works alone on the same data folder (headless). `--connect HOST:PORT` (or `auto`) insists on a running engine and never falls back; `--headless` never looks for one; `--settings-dir ''` gives a throwaway data folder for a trial. A program started from a tab of the window's agent dock is already connected over HTTP; see `sub-skills/agent-dock/SUB-SKILL.md`.

## The first calls

1. `formblocks_status`: `app`, `version`, `revision`, `placements` (the count in the whole model), `path` (the model's file, or null), `dirty` (unsaved changes), `commands`, `data_folder`, `engine` (`running` when the window's engine answers, `headless` when this server works alone), and `outside_agents`, the person's standing choice: `ask`, `allowed` or `blocked`.
2. `formblocks_list_commands`: every command with its name, title, summary, parameters, kind (`read`, `view`, `change` or `file`) and its `cmd_` tool. This is the catalogue the window's palette shows.
3. `cmd_model_tree`, or `formblocks_get_doc` for everything: the submodels, their steps and placements, the selection and the revision. The revision rises with every change, undo and redo included, whoever made it.
4. `cmd_library_status`: whether a parts library is in use. Without one nothing can be placed, and only the person can fetch it.

## When a change waits

Reading and view commands never wait. A change or file command (and undo and redo) from an outside agent is gated by the person:

| `outside_agents` | `engine` | What happens to a change |
| --- | --- | --- |
| `ask` | `running` | The window asks the person; the call waits up to two minutes for the answer. |
| `allowed`, or this program allowed before | either | It runs at once. |
| `blocked` | either | Refused: nothing was changed. |
| `ask` | `headless` | Refused: the app is not open, so nobody can allow it. Ask the person to start FormBlocks, then try again. |

A refusal says which of these it was. When the person declines, do not send the same change again another way; say what you wanted to do and let them choose.

## Results and errors

- A command's result is `{ok, command, result, revision}`; undo and redo answer `{revision, labels, label}` with the titles of the steps taken back or put back.
- A change's result also carries `undo`, the label the person's Edit menu shows for it.
- A bad call is refused with one plain sentence: a missing or mistyped parameter, a placement id that does not exist, a part the library does not have, a place the overlap check refuses, an unknown tool. Fix the call; do not repeat it unchanged.
- A tool the server does not list does not exist. Use `formblocks_execute` with a name from `formblocks_list_commands`, never a guessed tool name.
