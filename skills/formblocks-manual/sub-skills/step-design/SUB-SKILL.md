---
name: step-design
description: Splits a FormBlocks model into instruction steps a builder can follow and checks steps that exist, with parts-per-step limits by age, the build order, one idea per step, and the step commands to apply a plan. Use when a model has one step, too many parts in a step, parts that float when their step is shown, or the person asks for better or simpler steps.
---

# Step design

A step is what a builder does between two looks at the page: find the parts in the box, put them where the picture shows, check. It is good when that takes a few seconds and the picture leaves no doubt where each part goes.

## Parts per step

| Builder | New parts per step | New part kinds per step |
| --- | --- | --- |
| Young children (4 to 6) | 1 to 3 | 1 or 2 |
| Older children (6 to 12) | 1 to 6 | up to 4 |
| Adults | 1 to 12 | up to 6 |

Count identical parts placed in an obvious pattern (a row of four 1 x 2 plates, a mirrored pair) as one decision, so such a step may run to twice the limit. Never put more than 16 parts in one step at any age.

## Build order

1. Bottom up. A part's step comes after every part it rests on or hangs from. Check with the connections: every part placed in step k must be joined (`seated`, `joined` in `part.fit`, or the overlap-free resting the window shows) to a part of a step at or before k, or to the ground in step 1. A part that floats when its step is shown is a wrong order, not a picture problem.
2. Inside before outside. Parts that would be hidden by a later part (a technic pin inside a wall, a tile under a roof) come in steps where they can still be seen.
3. One idea per step. A step finishes one thing the builder can name: a course of a wall, a window frame, one wheel. When a step would mix two, split it.
4. Mirror pairs together. Left and right versions of the same feature go in the same step, or in consecutive steps with the same view.
5. Sub-assemblies first. A group built off the model and attached whole (a wheel, a door, a figure) is a submodel, built in its own steps before the step that attaches it (`submodel-callouts`).
6. Never move a placed part. If the model only works when a part is placed, then something is slid under it, re-order the steps.

## Reading the steps that exist

`cmd_step_list` for the submodel: each step's number, name and placement ids. For each step, `cmd_step_goto` with `index`, then `cmd_parts_list` with `scope: "this_step"` gives what it adds. Report steps that are empty, over the limit, or that add parts resting on parts of later steps.

## Applying a plan

Agree the plan with the person first. Then, with the plan as lists of placement ids:

- `step.move_parts` with `ids` and `step` moves placements into a step; one past the last starts a new step.
- `step.break_after` with `id` splits a step after a placement.
- `step.reorder` with `step` and `to` moves a whole step.
- `step.rename` names a step; a name starts a section heading in the booklet.
- `step.delete` removes an empty step.

Re-read `cmd_step_list` after each batch: numbers shift when steps are added, deleted or moved, and a plan written against old numbers lands parts in the wrong step. Give every `part.place` a `step` while building, or new parts go into the step shown.
