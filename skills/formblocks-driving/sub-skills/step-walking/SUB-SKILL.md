---
name: step-walking
description: Walks through a FormBlocks model's building steps with step.goto by number or by first, previous, next and last, reading each step's parts and pictures, and leaves the step shown where it belongs. Use when asked to go through the instructions step by step, show step 3, go to the next or last step, check that every step builds on the ones before, or describe what each step adds.
---

# Walking the steps

Showing step k draws steps 1 to k of the submodel being edited and hides every later part. In the window the parts of earlier steps are dimmed so the parts the step adds stand out; the person can switch that to plain with Dim Earlier Steps beside New Step, a choice of the window that no command changes. Opening a model shows its last step, so the whole model is visible.

## step.goto

`cmd_step_goto`, a `view` command: no undo step, never waits for the person.

| Call | Shows |
| --- | --- |
| `{"index": 3}` | Step 3. A number outside the steps is refused: "index must be from 1 to 2 in untitled.ldr." |
| `{"to": "first"}`, `{"to": "last"}` | The first or the last step. |
| `{"to": "next"}`, `{"to": "previous"}` | One step on or back. `next` stays at the last step and `previous` at the first, without an error. |

Give exactly one of `index` and `to`: both or neither is refused, and so is any other word for `to`. The answer is the submodel's steps, each with `number`, `name` and `placements`, and `shown`, the step now shown.

## The trap: new parts go into the step shown

`step.goto` also decides where `part.place` puts a part given no `step`. After a walk that ends on step 2, the next part lands in step 2. End every walk with `{"to": "last"}`, or give `step` on every `part.place` (`sub-skills/steps/SUB-SKILL.md`).

## Walking a whole model

1. `step.goto {"to": "first"}`.
2. Read what the step adds: `parts.list` with `scope: this_step` (`sub-skills/parts-list/SUB-SKILL.md`), or the step's `placements` in the answer with `model.tree` for their parts and places.
3. With the window open, look at it: `picture.save` with `step: "shown"` and a path of your own (`sub-skills/pictures/SUB-SKILL.md`). `picture.steps` draws every step at once instead.
4. `step.goto {"to": "next"}`. Stop when `shown` no longer rises; that was the last step.
5. `step.goto {"to": "last"}` to leave the model whole and new parts going into the last step.

Each `step.goto` moves the step the person sees in the window too. Say that you are walking the steps before you start, and put the step back as you found it, or on the last, when you finish.

## What to check on each step

- Every part of step k stands on parts of steps 1 to k or on the ground. A part shown floating at its step because its support comes later is a mistake: `step.move_parts` it to a later step, or its support to an earlier one.
- The step adds a few parts that belong together (a course, a layer, one unit), not 30 unrelated ones.
- A use of a submodel is one placement of its parent's step; its own steps are walked by `submodel.enter` first, then the same loop, then `submodel.leave`.

## Other ways in

- `step.list` reads every step and `shown` without changing anything: use it when you only need the numbers.
- The person walks with the step strip under the view, comma and full stop for previous and next, Home and End for first and last, and the mouse's back and forward buttons.
