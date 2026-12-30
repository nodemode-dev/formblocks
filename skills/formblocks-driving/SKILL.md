---
name: formblocks-driving
description: "Use when asked to build, stack, change, check, light, animate, picture or save a brick model in FormBlocks through its MCP tools or ./formblocks cli: a wall, a tower, a house, any LDraw model. Finds parts and colours in the LDraw parts library, seats bricks, clips, pins and hinges, builds walls, plates and slopes in order, makes hoses, ropes, belts and chains, moves, turns, copies and recolours parts, uses submodels, building steps and the parts list, checks overlaps and looks at its own build in saved pictures, sets lights and cameras, chains animations with camera paths into build videos, makes building manuals and adjusts their pages, shows a workspace to the person, and opens, saves and exports .fblk, .ldr, .mpd, .glb, .obj and .stl files. Covers Claude Code, Codex, Cursor and Antigravity in the agent dock or outside it, and the person's approval, which an agent never gives itself. Not for changing FormBlocks' source code or installing it (formblocks-harness)."
license: Apache-2.0
metadata:
  product: FormBlocks
  pack-version: "0.36.0"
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
| Clips on bars, hinge halves, hinge plates and bricks, swivel plates, sliding a clip, folding a hinge, part.connectors kinds | `sub-skills/clips-and-hinges/SUB-SKILL.md` |
| Planning a build, walls in overlapping courses, corners, openings, plates and tiles, roofs of slopes | `sub-skills/building-in-order/SUB-SKILL.md` |
| Agreeing a plan with the person before building (plan.set, plan.get) or gathering the parts first (bin.add, bin.fill, bin.list, the This build palette tab) | `planning-session` and `parts-bin` in the `formblocks-manual` pack |
| Moving, turning, duplicating, recolouring, glowing, hiding, showing, freezing and deleting placements, undo and redo | `sub-skills/changing-parts/SUB-SKILL.md` |
| Parts or the floor made of wood, stone, metal, cloth and other materials (material.list, material.put, material.clear) | `sub-skills/materials/SUB-SKILL.md` |
| Beams with holes, pins, friction pins, axles, bushes, a brick with a hole, joining beams, turning a beam on a pin | `sub-skills/pins-and-axles/SUB-SKILL.md` |
| Copying, cutting and pasting parts as LDraw lines, repeating a group at an offset, clipboard.copy, clipboard.cut, clipboard.paste | `sub-skills/clipboard/SUB-SKILL.md` |
| Turning parts by any angle, about a point, an axis or a hinge's axis, part.pivot, kept pivots (part.pivot_set, part.pivot_reset), the transform space, the floor switch, the angle step, a turn lifted or refused, Mirror Copy (part.mirror) | `sub-skills/turning-parts/SUB-SKILL.md` |
| Joining a chosen connector to another, placing a new part on a named stud or ball, part.join, part.place_joined, part.connector_at, the preview commands, the way round, ball joints and sockets, the join tool and connection points (view.connectors) | `sub-skills/joining-parts/SUB-SKILL.md` |
| Hoses, cables, strings, ropes, rubber bands, belts, chains, tank treads, a part repeated along a curve (flex.make, flex.set, flex.get, flex.plan) | `sub-skills/flexible-parts/SUB-SKILL.md` |
| Finishing and presenting a build end to end: check it holds together, order the steps, title picture, instructions and a video, or a manual with its video in one call | `sub-skills/presenting-a-build/SUB-SKILL.md` |
| Which workspace to show the person (Build, Scene, Animate, Manual), a panel or tool they cannot find, workspace.show, workspace.export, workspace.import | `sub-skills/workspaces/SUB-SKILL.md` |
| Lighting: ready-made setups, own lights, photographed environments, floors, how strongly glowing parts shine, shadows, exposure, a sky, lights that do nothing (lights.setup, lights.add, lights.set, lights.aim, scene.set, scene.state) | `sub-skills/lights-and-scene/SUB-SKILL.md` |
| Playing the build in one of 15 kinds (rain, exploded view, macro, flipbook and more), its length and hold, build videos, MP4 or frames (play.start, play.stop, play.frame, play.frames, play.kinds) | `sub-skills/play-build/SUB-SKILL.md` |
| Several animations in a row, only some steps or colours, camera moves, ready-made animations and presets (anim.save, anim.list, anim.preset_apply, anim.preset_save) | `sub-skills/animations/SUB-SKILL.md` |
| A new way for parts to arrive: copying and changing an animation type (anim.types, anim.type_save) | `sub-skills/animation-types/SUB-SKILL.md` |
| A camera that rings, spirals or flies from view to view (path.orbit, path.save, path.reverse) | `sub-skills/camera-paths/SUB-SKILL.md` |
| Making building instructions, a manual, booklet or instruction PDF in 14 styles or the person's own (manual.make, manual.styles, manual.style_save, manual.style_from_formdesign), FormDesign found, not found or opened | `sub-skills/building-manuals/SUB-SKILL.md` |
| What is on a manual's pages: another view or angle, larger pictures, moving the parts box or step number, one step's own view, detail magnifiers, notes with arrows (manual.preview, manual.look_set, manual.step_view, manual.detail_add, manual.note_add, manual.pick) | `sub-skills/manual-pages/SUB-SKILL.md` |
| Many parts at once: rows, grids, rings, stacks, chains, staircases, hinge chains, walls (build.array, build.stack, build.chain, build.wall and their previews), floating or unconnected parts (model.connections, select.floating, part.free_connectors) | `sub-skills/building-in-bulk/SUB-SKILL.md` |
| Moving or copying parts along a pointer ray as the window drags them, part.pick, the scene's axes, resting across a gap, what the person's drags and Ctrl+D do | `sub-skills/moving-parts/SUB-SKILL.md` |
| Reading and setting the selection, selecting by colour or part, showing the person which parts | `sub-skills/selection/SUB-SKILL.md` |
| Packing repeated units into submodels, placing uses, editing inside one, unpacking, renaming, deleting | `sub-skills/submodels/SUB-SKILL.md` |
| Building steps: what a sensible step is, adding, naming, moving and deleting steps, the step shown | `sub-skills/steps/SUB-SKILL.md` |
| Walking the steps: step.goto by number or first, previous, next, last, what each step adds, dimmed earlier steps, leaving the step shown right | `sub-skills/step-walking/SUB-SKILL.md` |
| New, open, save, save as, tabs with several models open, example models, LDraw export, inserting a model, what `.fblk`, `.ldr`, `.mpd` and `.dat` keep, GLB, OBJ and STL export, Send to FormShot, where files go on phones and tablets | `sub-skills/files/SUB-SKILL.md` |
| What a model is: its name, description, author, licence, counts, size, file facts, missing parts, and setting them (the Info tab) | `sub-skills/model-information/SUB-SKILL.md` |
| Checking a build: the overlap check, floating parts, reading the model back, counting parts | `sub-skills/checking-a-model/SUB-SKILL.md` |
| The parts list: counts per part and colour, scopes, missing and moved parts, selecting a row's parts, saving it as CSV | `sub-skills/parts-list/SUB-SKILL.md` |
| Where the camera is and moving it, preset and fitted views, orbit, pan, zoom, perspective and orthographic, saved views and cameras of the model with lens, tilt, shape and blur (camera.get, camera.view, views.save, views.goto, cameras.add, cameras.set), a step's own camera, how the viewport draws (view.display: wireframe, see-through, background, highlight) | `sub-skills/camera-and-views/SUB-SKILL.md` |
| What key does something in the window, changing, swapping or resetting a key, keys.list, keys.set, keys.reset | `sub-skills/window-keys/SUB-SKILL.md` |
| A picture of the model or of every step, a realistic render, and looking at your own build by saving a PNG and reading it back | `sub-skills/pictures/SUB-SKILL.md` |
| Library status, no library installed, a folder the person already has, the fetch that only the person can consent to | `sub-skills/parts-library/SUB-SKILL.md` |
| The window asking the person, Allow once and Always allow, saves outside the model's folder, declines, shared undo | `sub-skills/working-with-the-person/SUB-SKILL.md` |
| Claude Code, Codex, Cursor or Antigravity in a dock tab or outside the window, what each is given, the question and the fetch only the person answers | `sub-skills/agent-dock/SUB-SKILL.md` |

## Core loop

0. `formblocks_status` first: the version, the model's revision, placement count and file, whether the window's engine is running, and the person's standing choice for outside agents (ask, allowed or blocked). Plan only what it allows.
1. Discover: `formblocks_list_commands` (with an optional `filter`), or `scripts/list_tools.py` for every tool with its arguments. Never invent a tool or an argument; `references/command-catalogue.md` is the catalogue as `agents sync` last wrote it, and the live list wins.
2. Read: `cmd_model_tree` gives the submodel being edited with its steps and every placement's id, part, colour, position and rotation; `formblocks_get_doc` gives the whole model.
3. Act with the command's own tool (`cmd_part_place` for `part.place`: the id with `.` and `-` turned into `_`), or with `formblocks_execute` and `{command, params}` for any command.
4. Check every result: a refusal comes back as an error with one sentence. Read it before the next step; a declined change is not retried.
5. Verify by reading again, with `cmd_overlap_check` and `cmd_parts_list`, and, with the window open, by saving a picture and reading it back (`sub-skills/pictures/SUB-SKILL.md`); take back a mistake with `formblocks_undo`.

The command line runs the same commands: `./formblocks cli run part.place part=3001 colour=4 'position=[0,-24,0]'`. Every MCP call above has a `cli` form; `references/tool-naming.md` gives both.

## The tools

| Tool | What it does |
| --- | --- |
| `formblocks_status` | What this FormBlocks is and the state it is in. Read only; call it first. |
| `formblocks_list_commands` | The command catalogue: name, title, summary, typed parameters, kind and the `cmd_` tool. Read only. |
| `formblocks_get_doc` | The whole model, the view and the revision. Read only. |
| `formblocks_folders` | The only folders an outside agent may read model files from and write files to. Read only; call it before the first save, picture or video. |
| `formblocks_execute` | Runs any command by name: `{command: "part.place", params: {part: "3001", colour: 4, position: [0, -24, 0]}}`. |
| `formblocks_undo`, `formblocks_redo` | Take back or put back changes, one step per command; optional `steps`. |
| `cmd_*` | One tool per command, its parameters as the schema. Each says its kind: read, view (selection, step shown, submodel being edited; no undo step), change (one undo step), file (opens, starts or writes a file; never undone) or setting (something the person keeps for every model; never undone). |

## Traps

- A change, file or setting command from outside the window waits until the person allows it there. Reading and view commands never wait. Group small changes: `anim.save`, `manual.look_set`, `lights.set` and `scene.set` each take many values in one call.
- From outside the window one argument may hold at most 400 characters, because the person is shown all of it. For many parts, select them first with a `select.*` command, which never asks and has no such limit, then leave `ids` out.
- Ids are the engine's (`p1`, `p2`): read them from the answer that made them or from `cmd_model_tree`, never count positions.
- Positions are LDU with -Y up: a brick standing on the ground is at Y = -24.
- `"seated": false` in a `part.place` answer means the part joined nothing: with the overlap check off it may float or sit inside another part.
- New parts go into the step shown: give `step` on every `part.place` when building in steps.
- Fetching the parts library is the person's alone; no tool starts it. With no library, say so and stop.
- The window's question is the person's alone: never answer it, never change the standing choice (`sub-skills/agent-dock/SUB-SKILL.md`).
- `part.pick` and the `*_at_ray` commands take the scene's axes (+Y up, Z turned round); every other command takes LDraw's. Cameras, lights and paths answer both: copy the numbers at the top of the answer, not those under `scene`.
- `step.goto` moves where new parts go; end a walk with `to: "last"`.
- Pictures, renders, playing, videos and manuals need the window open; the engine cannot draw.
- `model.open` and `model.new` refuse while there are unsaved changes; `discard: true` throws them away. Ask first.
- Undo is shared: it takes back the person's last change as readily as yours.

## Worked examples

Command sequences checked line by line against a running engine. Each gives the plan, the commands, the MCP form and what every answer should say.

| Example | What it shows |
| --- | --- |
| `examples/wall.md` | A wall of twenty 2 x 4 bricks in running bond, one course per step. |
| `examples/house.md` | A small house: interlocked corners, a door under a lintel, a ceiling of plates, a gable roof of slopes. |
| `examples/table.md` | Legs stacked with `on`, a plate spanning them, tiles on top. |

## References

| File | Load when |
| --- | --- |
| `references/coordinates-and-units.md` | Working out a position, a height or a rotation: LDU, the axes with -Y up, origins, the ground lattice, quarter-turn matrices. |
| `references/tool-naming.md` | Turning a command id into a tool name or a `cli` line, or a name is refused as unknown. |
| `references/error-codes.md` | Any call fails: exit codes, JSON-RPC codes, the person's refusals, each command refusal and what to do. |
| `references/command-catalogue.md` | Every command's parameters at once. Written by `./formblocks agents sync`; never edit it by hand. The live `formblocks_list_commands` wins. |

## Scripts

Standard library only. Run them; there is no need to read them.

| Script | What it does |
| --- | --- |
| `scripts/list_tools.py` | Starts `./formblocks mcp` and prints every live tool with a read, write or destructive tag and its arguments; `--filter` narrows it. Exit 2 when the launcher is not found. |
| `scripts/build_wall.py` | Builds `examples/wall.md` in a running app through `./formblocks mcp --connect`, stopping at the first part that does not seat; `--save` writes a `.fblk`. Each change waits for the person in the window. Exit 0 built, 1 refused or failed, 2 no app. |

`evals/evals.json` holds the pack's evaluations and trigger tests, for whoever changes this pack; it is not needed to drive the app.
