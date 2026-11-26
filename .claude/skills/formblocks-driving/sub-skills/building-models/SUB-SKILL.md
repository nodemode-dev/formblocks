---
name: building-models
description: Builds and changes models in a running FormBlocks through MCP - finding parts and colours, placing and seating parts with snapping, checking overlaps, moving, turning, recolouring, steps, submodels, saving and exporting, undo and redo. Use for parts.search, part.place, part.fit, overlap.check, model.save_as and any other catalogue command.
---

# Building models

Start with `formblocks_status` and `cmd_model_tree` (`sub-skills/connect-and-status/SUB-SKILL.md`), so you know the revision, the submodel being edited and the placement ids before you change anything.

## Units and axes

Positions are LDraw units (LDU) on the LDraw axes: X and Z across, Y up and down with -Y up. One stud is 20 LDU, a brick 24 LDU high, a plate 8. A part's position is its origin; for an ordinary brick or plate the origin is the centre of its top face, so a brick standing on the ground has Y = -24 and a plate Y = -8. Rotations are the nine numbers of an LDraw matrix, row by row; leave `rotation` out for none. A quarter turn about Y is `[0,0,1, 0,1,0, -1,0,0]`.

## Finding parts and colours

| Command | Tool | Use |
| --- | --- | --- |
| `parts.search` | `cmd_parts_search` | `text` such as `brick 2 x 4`; the best hit is first. `limit` 20 unless given. |
| `parts.show` | `cmd_parts_show` | One part's description, category, author and licence; a moved number names its new one. |
| `colours.list` | `cmd_colours_list` | The library's colours; `text` such as `dark blue`, or a `group`. 4 is red, 1 blue, 15 white, 0 black. |
| `library.status` | `cmd_library_status` | Whether a parts library is in use. With none, nothing can be placed: tell the person; only they can fetch it, in the window. |

## Placing

- `part.place {part, colour, position}`: with snapping on (the person's setting, or `snap` for this call) the part seats on free studs within reach of `position`, the ground's stud lattice included, or moves to the grid step; with snapping off it goes exactly to `position`. The answer has the new `placement` (its `id`), `seated` and the `joined` connector pairs.
- `part.place {part, colour, on: "p12"}` seats the part on placement `p12`'s free studs, nearest its middle first, with no coordinates: the simplest way to stack.
- `part.fit` takes the same `part`, `rotation`, `position` or `on` and answers where the part would go and what it would join, changing nothing. Use it before a place you are unsure of.
- With the overlap check on, a place that would overlap another part is refused with the part named; nothing changes.
- A part the library does not have is refused. Search first, place the number the search gives.

## Checking

- `overlap.check` lists every pair of overlapping placements with its depth in LDU; give `ids` to check only those. It works whatever the switch says. Parts seated on each other never count.
- `part.connectors {part}` shows a part's studs and anti-studs as FormBlocks derives them.

## Changing what is there

`part.move` (by `delta`, exact), `part.set_transform`, `part.rotate` (quarter turns), `part.recolour`, `part.duplicate`, `part.delete`, `part.hide`, `part.show`: each takes `ids`, or acts on the selection when `ids` is left out. `select.*` commands change only the selection. Steps: `step.break_after`, `step.move_parts`, `step.rename`, `step.goto`, `step.list`. Submodels: `submodel.create` packs placements, `submodel.dissolve` unpacks one use, `submodel.enter` and `submodel.leave` choose where new parts go.

## Files

`model.save_as {path}` with a full path: `.fblk` saves the project, `.ldr` or `.mpd` exports LDraw for any other LDraw program. `model.open {path}` opens one; `model.new` starts over. Both refuse while there are unsaved changes unless `discard` is true: ask the person before you discard anything. Saving and opening ask the person in the window first, like any change.

## Undo and redo

- Every change command is one undo step with a label (`Place 3001.dat`, `Move 3 parts`); view commands and file commands are not.
- `formblocks_undo` takes back the newest steps (`steps`, default 1); `formblocks_redo` puts them back. The history is the person's too: undo only what you made, by count.

## Recipes

- A wall of bricks: `parts.search` for `brick 2 x 4` (3001), `part.place` the first at `[0, -24, 0]`, then each next at `[80 * i, -24, 0]`; the next course `on` a brick below, or at `Y = -48` offset by 40 for a running bond. Finish with `overlap.check`: `count` 0.
- Save: `model.save_as` with a `.fblk` path, then with an `.ldr` path for an LDraw copy.
