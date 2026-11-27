---
name: selection
description: Reads and sets the selection in a FormBlocks model, the set of placements the window highlights and that commands act on when no ids are given. Use when asked to select parts by id, colour or part number, to select all or invert, to show the person which parts you mean, or when a command answers that nothing is selected.
---

# Selection

The selection is a list of placement ids in the submodel being edited. The window outlines it, the details panel describes it, and every `part.*` command that takes `ids` acts on it when `ids` is left out.

Selection commands are `view` commands: they change what is shown, never the model, so they are not undo steps and never wait for the person's approval.

## The commands

| Command | Parameters | What it does |
| --- | --- | --- |
| `select.get` | none | Reads the selection: ids, count, how many colours, and the centre of their origins. |
| `select.set` | `ids` | Makes the selection exactly these; an empty list clears it. |
| `select.add` | `ids` | Adds to it. |
| `select.remove` | `ids` | Takes these out of it, leaving the rest. |
| `select.all` | none | Every visible placement of the submodel being edited. |
| `select.clear` | none | Nothing. |
| `select.invert` | none | Every visible placement that was not selected, letting go of the rest. |
| `select.by_colour` | `colour` | Every visible placement in that colour, or in the colours of the selection when left out. |
| `select.by_part` | `part` | Every visible placement of that part, or of the parts of the selection when left out. A printed part counts as a different part. |
| `select.by_part_colour` | `ids` | Every visible placement that matches one of the given placements, or of the selection, in both its part and its colour. |
| `select.attached` | `ids` | The given placements, or the selection, and every visible placement joined to them through seated connectors, however far the chain goes; a use of a submodel joins nothing. |

`select.by_colour`, `select.by_part`, `select.by_part_colour` and `select.attached` also take `add` (true): the matches are added to the selection instead of replacing it. In a model of two stacked red and blue 2 x 4 bricks, a red 2 x 2 plate on its own and a red 2 x 4 brick elsewhere, `select.attached` for the lower brick answered both stacked bricks and nothing else, and `select.by_colour` for red answered the three red parts.

## Rules

- Only placements of the submodel being edited can be selected. Selecting one in another submodel is refused; `submodel.enter` or `submodel.leave` first (`sub-skills/submodels/SUB-SKILL.md`).
- Hidden placements cannot be selected, and `select.all`, `select.by_colour` and `select.by_part` pass over them.
- A placed or duplicated part becomes the selection, so after `part.place` the new part is selected.
- Undo brings back the selection that went with the change it takes back.
- The selection is never written into a file.

## When to use it

- Prefer explicit `ids` on every change. The person can change the selection in the window at any moment, so a change that relies on it can land on parts you did not mean.
- Use the selection to show the person something: `select.set` with the ids of the parts you are about to change, then say so, and the window outlines them.
- Use the kind commands to gather ids: `select.by_part` with `3001`, then `select.get`, answers every 2 x 4 brick in the submodel being edited, ready for `part.recolour` or `part.move`.
- Use a parts list row: its `ids` are the placements that hold that part and colour, ready for `select.set` when the answer's `selectable` is true (`sub-skills/parts-list/SUB-SKILL.md`).

## What the person does in the window

So you can follow what they tell you (`spec/SPEC.md` 6.1):

- A click selects one part; a click on empty space or the ground clears the selection. Shift+click adds a part; Ctrl+click (Cmd on macOS) adds it or takes it away.
- A drag that starts on empty space draws a selection box. Left to right selects the parts wholly inside it, right to left every part it touches. Shift with the box adds; Ctrl adds the parts not yet selected or, when all are, takes them away. Esc while drawing drops the box.
- A drag that starts on a part moves it, or the selection it belongs to (`sub-skills/moving-parts/SUB-SKILL.md`).
- Q goes through the pick modes a click uses (one part, same colour, same part, same part and colour, attached), and the Select menu has the same four kinds; each reaches the engine as the matching `select.*` command.
- Ctrl+A selects all, Ctrl+I inverts, Esc clears. Rows of the Model, Steps and Parts tabs select their parts too.

The box needs the view, so it has no command: an agent selects by ids or by kind. Every selection the person makes reaches the engine as `select.*` commands, so `select.get` always answers what the window shows.
