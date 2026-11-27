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
- The check is coarse: each part is stood in for by a box round its body, without its studs, shrunk by half an LDU. The empty space over a slope's face, inside an arch or under an overhang counts as solid, so a part tucked there is reported although it fits. Say so to the person rather than moving a part that is right.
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

## Counting parts today

Until the parts list commands arrive (below), count from `model.tree`: group its placements by `part` and `colour`. A use of a submodel is one placement there; count the submodel's own placements once per use to get what the build needs.

## Looking at the result

The person sees every change in the window as it lands. Ask them to look when a shape matters (a roof line, a face), and describe what you built in words: footprint in studs, height in bricks, colours, steps.

## Arriving in 0.3.0

These commands are being added to the catalogue in 0.3.0. Check `formblocks_list_commands` before using them: until the catalogue lists them, they do not exist. The plan called the first two `model.parts_list` and `model.export_parts_csv`; they take the ids `spec/SPEC.md` reserved for them, so look for these:

- `parts.list` (read): the parts a model needs, one row per part and colour with description, colour name and count, a submodel's parts counted once per use, parts missing from the library first. `scope` is `model`, `submodel` or `step` (up to the step shown); `group` sorts by `part` or `colour`.
- `parts.list_save` (file): the same rows written to a full path ending in `.csv`, `.tsv` or `.txt`. Like any file command from outside it waits for the person, and a path outside the model's folder asks every time.
- `part.place_at_ray` (change): places a part where a ray meets the model or the ground, as the window's pointer drops it. Its `origin`, `direction` and `rotation` are in the window's scene axes, +Y up, not the LDraw axes every other command uses; prefer `part.place` with a position or `on`.

Read each one's parameters from the catalogue when it appears; do not guess them from these lines.
