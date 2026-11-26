---
name: formblocks-driving
description: "Operates a running FormBlocks through its MCP server (./formblocks mcp, or the engine's /mcp route from a dock tab) to read, add, remove and clear notes, undo and redo, and run any command of the catalogue by name. Use when asked to add a note, list or tidy the notes, run a FormBlocks command, register the formblocks MCP server with an agent program, or work from a tab of FormBlocks's agent dock. Covers the first call (formblocks_status), the six fixed tools and the cmd_ tool made for each command, the person's approval of changes, results and refusals. Not for changing FormBlocks's source code, installing or building it (formblocks-harness)."
license: Apache-2.0
metadata:
  product: FormBlocks
  pack-version: "0.1.0"
  audience: operating agent
---

# Driving FormBlocks

FormBlocks keeps one document, a list of notes, in its engine. The window, the command line and every agent change it through the same command catalogue, so what an agent does through MCP the person sees in the window at once, and either can undo it. This pack gives the order of operations and the traps; tool names and arguments come from the live server.

## Route first

| Task | Load |
| --- | --- |
| Registering the server, the first call, the person's approval, results and refusals | `sub-skills/connect-and-status/SUB-SKILL.md` |
| Adding, removing and clearing notes, running a command by name, undo and redo | `sub-skills/notes-and-commands/SUB-SKILL.md` |
| Working from a tab of the agent dock, beside a person in the open window | `sub-skills/agent-dock/SUB-SKILL.md` |

## Core loop

0. `formblocks_status` first: the version, the document's revision and note count, whether the window's engine is running, and the person's standing choice for outside agents (ask, allowed or blocked). Plan only what it allows.
1. Discover: `formblocks_list_commands` (with an optional `filter`), or `scripts/list_tools.py` for every tool with its arguments. Never invent a tool or an argument; `references/command-catalogue.md` is the catalogue as `agents sync` last wrote it, and the live list wins.
2. Read: `formblocks_get_doc` gives `{notes: [{id, text}], revision}`.
3. Act with the command's own tool (`cmd_note_add`, `cmd_note_remove`, `cmd_note_clear`: the id with `.` and `-` turned into `_`), or with `formblocks_execute` and `{command, params}` for any command.
4. Check every result: a refusal comes back as an error with one sentence. Read it before the next step; a declined change is not retried.
5. Verify by reading the document again; take back a mistake with `formblocks_undo`.

## The tools

| Tool | What it does |
| --- | --- |
| `formblocks_status` | What this FormBlocks is and the state it is in. Read only; call it first. |
| `formblocks_list_commands` | The command catalogue: name, title, summary, typed parameters, read-only flag and the `cmd_` tool. Read only. |
| `formblocks_get_doc` | The notes and the revision. Read only. |
| `formblocks_execute` | Runs any command by name: `{command: "note.add", params: {text: "..."}}`. |
| `formblocks_undo`, `formblocks_redo` | Take back or put back changes, one step per command; optional `steps`. |
| `cmd_note_add`, `cmd_note_remove`, `cmd_note_clear` | One tool per command, its parameters as the schema: `{text}`, `{id}`, nothing. |

## Traps

- A change from outside the window waits until the person allows it there. Reading never waits.
- Ids are the engine's (`n1`, `n2`): read them from `formblocks_get_doc`, never count positions.
- `note.clear` removes every note in one step; say so before you send it. One `formblocks_undo` brings them all back.
- Undo is shared: it takes back the person's last change as readily as yours.

## Scripts and reference

`scripts/list_tools.py` starts the server and prints each tool with a read or write tag and its arguments (exit 2 when the launcher is not found). `references/command-catalogue.md` is written from the catalogue by `./formblocks agents sync`; never edit it by hand.
