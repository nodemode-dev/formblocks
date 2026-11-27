---
name: checking-a-model
description: Checks a FormBlocks model after building or changing it (the overlap check, seated answers, the model tree, step and submodel lists, the open report) and counts its parts. Use before telling the person a build is done, when asked whether parts overlap or float, for a parts count or parts list, or to confirm what a model holds after opening it.
---

# Checking a model

Never report a build as done from memory of the commands you sent. Read the model back and check it.

## The overlap check

`overlap.check` (`cmd_overlap_check`) lists every pair of placements whose bodies overlap, with the depth of the overlap in LDU. Give `ids` to check only those placements against the rest; leave it out for the whole model. It works whatever the person's overlap switch says.

```json
{"checked": 28, "overlaps": [], "count": 0}
{"checked": 5, "overlaps": [{"submodel": "untitled.ldr", "a": "p1", "b": "p5", "depth": 23.0}], "count": 1}
```

- `count` 0 is the goal.
- Parts seated on each other never count, and parts that only touch face to face never count.
- The check is coarse: each part is stood in for by a box round its body, without its studs, shrunk by half an LDU, and a part whose outline changes with height (a slope, a windscreen, a round part) by a stack of slabs 4 LDU thick, so the open wedge over a slope's face is free. The space inside an arch, under a hinge or inside a hollow still counts as solid, so a part tucked there is reported although it fits. Say so to the person rather than moving a part that is right.
- A depth near a whole brick (24) or plate (8) usually means a part was placed on top of another at the same height: undo it or move it.

## Seated, or floating

The overlap check does not find a part floating in the air. That is what `seated` in each `part.place` answer is for: keep a note of any placement that answered `seated: false` and fix or explain each one. To recheck a part later, `part.fit` with its part, rotation and position answers whether that spot seats.

## Reading the model back

| Read | Answers |
| --- | --- |
| `model.tree` | One submodel's steps and placements, each with id, part, colour, position, rotation, step and hidden mark, and every submodel with its uses. Pass `submodel` to read one other than the one being edited. |
| `step.list` | The steps of a submodel and their placement ids, and the step shown. |
| `submodel.list` | Every submodel with its step count, placement count and uses; unused ones are marked. |
| `formblocks_get_doc` | Everything at once, with the revision. Large on a big model. |
| `formblocks_status` | The placement count of the whole model, `dirty`, the file and the revision. |
| `model.report` | After opening a file: the lines that could not be read, and the encoding. |

Check the counts against the plan: the number of placements, the number in each step, the parts in each colour.

## Counting parts

- `parts.list` counts what the model needs, one row per part and colour, a submodel's parts once per use, missing parts first; `parts.list_save` writes it as CSV. `sub-skills/parts-list/SUB-SKILL.md` gives the scopes and the answer.
- `model.info` (read) answers the model's name, author, file and library update, `counts` (`parts`, `differentParts`, `pairs`, `missing`, `submodels`, `steps`, `placements`), its `size` in LDU, studs, bricks and millimetres, and the parts list with it.
- `colours.used` (read) lists each colour of the model with its number, name and how many parts are in it, most used first; `known` false marks a colour the library does not define.

Check the counts against the plan: parts in each colour, kinds of part, the number of steps.

## Looking at the result

Numbers do not show a wall one stud off its line or a slope facing the wrong way. With the window open, save a picture and read it back (`sub-skills/pictures/SUB-SKILL.md`): that is how an agent sees its own build. Without the window, describe what you built in words (footprint in studs, height in bricks, colours, steps) and ask the person to look when a shape matters.
