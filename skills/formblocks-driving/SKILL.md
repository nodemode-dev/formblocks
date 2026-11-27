---
name: formblocks-driving
description: "Operates a running FormBlocks through its MCP server (./formblocks mcp, or the engine's /mcp route from a dock tab) to build brick models from the LDraw parts library: find parts and colours, place and seat them with snapping, check overlaps, move, turn and recolour them, work with steps and submodels, save .fblk and export .ldr, undo and redo, and run any command of the catalogue by name. Use when asked to build or change a model in FormBlocks, place or stack bricks, search parts, save or export a model, run a FormBlocks command, register the formblocks MCP server with an agent program, or work from a tab of FormBlocks's agent dock. Covers the first call (formblocks_status), the six fixed tools and the cmd_ tool made for each command, the person's approval of changes, results and refusals. Not for changing FormBlocks's source code, installing or building it (formblocks-harness)."
license: Apache-2.0
metadata:
  product: FormBlocks
  pack-version: "0.2.0"
  audience: operating agent
---

# Driving FormBlocks

FormBlocks keeps one open model in its engine: submodels holding placements of LDraw parts (part, colour, position, rotation) in building steps. The window, the command line and every agent change it through the same command catalogue, so what an agent does through MCP the person sees in the window at once, and either can undo it. This pack gives the order of operations and the traps; tool names and arguments come from the live server.

## Route first

| Task | Load |
| --- | --- |
| Registering the server, the first call, the person's approval, results and refusals | `sub-skills/connect-and-status/SUB-SKILL.md` |
| Search words, categories, part numbers, moved parts, parts of other systems | `sub-skills/finding-parts/SUB-SKILL.md` |
| Colour codes, colour names, finishes, colour 16 inside submodels, recolouring | `sub-skills/colours/SUB-SKILL.md` |
| Studs and anti-studs, seating on a part or the ground, part.place, part.fit, on, seated, refused placements | `sub-skills/placing-and-snapping/SUB-SKILL.md` |
| Planning a build, walls in overlapping courses, corners, openings, plates and tiles, roofs of slopes | `sub-skills/building-in-order/SUB-SKILL.md` |
| Moving, turning, duplicating, recolouring, hiding, showing and deleting placements, undo and redo | `sub-skills/changing-parts/SUB-SKILL.md` |
| Reading and setting the selection, selecting by colour or part, showing the person which parts | `sub-skills/selection/SUB-SKILL.md` |
| Packing repeated units into submodels, placing uses, editing inside one, unpacking, renaming, deleting | `sub-skills/submodels/SUB-SKILL.md` |
| Building steps: what a sensible step is, adding, naming, moving and deleting steps, the step shown | `sub-skills/steps/SUB-SKILL.md` |
| New, open, save, save as, LDraw export, inserting a model, what `.fblk`, `.ldr`, `.mpd` and `.dat` keep | `sub-skills/files/SUB-SKILL.md` |
| Checking a build: the overlap check, floating parts, reading the model back, counting parts | `sub-skills/checking-a-model/SUB-SKILL.md` |
| Library status, no library installed, a folder the person already has, the fetch that only the person can consent to | `sub-skills/parts-library/SUB-SKILL.md` |
| The window asking the person, Allow once and Always allow, saves outside the model's folder, declines, shared undo | `sub-skills/working-with-the-person/SUB-SKILL.md` |
| Finding parts, placing and seating them, checking overlaps, changing, saving, undo and redo | `sub-skills/building-models/SUB-SKILL.md` |
| Working from a tab of the agent dock, beside a person in the open window | `sub-skills/agent-dock/SUB-SKILL.md` |

## Core loop

0. `formblocks_status` first: the version, the model's revision, placement count and file, whether the window's engine is running, and the person's standing choice for outside agents (ask, allowed or blocked). Plan only what it allows.
1. Discover: `formblocks_list_commands` (with an optional `filter`), or `scripts/list_tools.py` for every tool with its arguments. Never invent a tool or an argument; `references/command-catalogue.md` is the catalogue as `agents sync` last wrote it, and the live list wins.
2. Read: `cmd_model_tree` gives the submodel being edited with its steps and every placement's id, part, colour, position and rotation; `formblocks_get_doc` gives the whole model.
3. Act with the command's own tool (`cmd_part_place` for `part.place`: the id with `.` and `-` turned into `_`), or with `formblocks_execute` and `{command, params}` for any command.
4. Check every result: a refusal comes back as an error with one sentence. Read it before the next step; a declined change is not retried.
5. Verify by reading again, and with `cmd_overlap_check`; take back a mistake with `formblocks_undo`.

## The tools

| Tool | What it does |
| --- | --- |
| `formblocks_status` | What this FormBlocks is and the state it is in. Read only; call it first. |
| `formblocks_list_commands` | The command catalogue: name, title, summary, typed parameters, kind and the `cmd_` tool. Read only. |
| `formblocks_get_doc` | The whole model, the view and the revision. Read only. |
| `formblocks_execute` | Runs any command by name: `{command: "part.place", params: {part: "3001", colour: 4, position: [0, -24, 0]}}`. |
| `formblocks_undo`, `formblocks_redo` | Take back or put back changes, one step per command; optional `steps`. |
| `cmd_*` | One tool per command, its parameters as the schema. Each says its kind: read, view (selection, step shown, submodel being edited; no undo step), change (one undo step) or file (open, new, save; never undone). |

## Traps

- A change or file command from outside the window waits until the person allows it there. Reading and view commands never wait.
- Ids are the engine's (`p1`, `p2`): read them from the answer that made them or from `cmd_model_tree`, never count positions.
- Positions are LDU with -Y up: a brick standing on the ground is at Y = -24.
- Fetching the parts library is the person's alone; no tool starts it. With no library, say so and stop.
- `model.open` and `model.new` refuse while there are unsaved changes; `discard: true` throws them away. Ask first.
- Undo is shared: it takes back the person's last change as readily as yours.

## Scripts and reference

`scripts/list_tools.py` starts the server and prints each tool with a read or write tag and its arguments (exit 2 when the launcher is not found). `references/command-catalogue.md` is written from the catalogue by `./formblocks agents sync`; never edit it by hand.
