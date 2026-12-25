---
name: steps
description: Breaks a FormBlocks model into building steps that a person can follow, and adds, names, moves, deletes and shows steps. Use when asked to make building instructions or steps, to put parts in a step, to split, rename or reorder steps, to walk through a model step by step, or when new parts land in the wrong step.
---

# Steps

Each submodel has its own building steps, numbered from 1. Every placement is in exactly one step. Showing step k draws steps 1 to k and hides the later ones, which is how a person walks through the build. In a saved file, steps are separated by `0 STEP` lines and a step's name is a line of FormBlocks' own at its start, so names survive an LDraw export.

## The commands

| Command | Kind | Parameters | What it does |
| --- | --- | --- | --- |
| `step.list` | read | `submodel` | Each step's number, name and placement ids, and which step is shown. |
| `step.goto` | view | `index` or `to` | Shows step `index` of the submodel being edited, or the `first`, `previous`, `next` or `last` step. New parts go into the step shown. Walking a model step by step is `sub-skills/step-walking/SUB-SKILL.md`. |
| `step.break_after` | change | `id` | Starts a new step after placement `id`, moving the placements after it in its step into the new step. With no `id`, adds an empty step after the step shown and shows it. |
| `step.move_parts` | change | `ids`, `step` or `by`, `before` | Moves placements into another step of their submodel; one past the last starts a new step at the end. With `before`, a placement of that step, they go just before it. With `by` in place of `step`, 1 moves each placement one step on from its own and -1 one step back, stopping at step 1. |
| `step.move_to_new` | change | `ids` | Puts the placements into a new step right after the step shown, and shows it. With the step shown being 2 of 3, the placement went into a new step 3 and the old step 3 became 4. |
| `step.reorder` | change | `step`, `to`, `submodel` | Moves a whole step, with its parts, to another place in the order; the steps between close up and are renumbered. With three steps of one brick each, `step=3 to=1` answered the old third step first. A `to` outside the steps ("to must be from 1 to 3 in untitled.ldr.") or equal to `step` ("step 1 is already number 1; nothing moved.") is refused. |
| `step.rename` | change | `step`, `name`, `submodel` | Names a step; an empty name clears it. |
| `step.delete` | change | `step`, `submodel` | Deletes a step; its placements move to the start of the next step, or to the end of the step before when it was the last. A submodel keeps at least one step. |

`part.place` takes `step` too: the step to put the part in, or one past the last to start a new step with it. Without `step` the part goes into the step shown.

## The trap: the step shown

`step.goto` changes where new parts go. After `step.goto` with `index` 1, every later `part.place` without `step` lands in step 1, however many steps there are. When building, give `step` on every `part.place`, or `step.goto` the last step before you continue. `step.list` answers `shown`.

## What makes a sensible step

A person follows instructions one step at a time, so a step should be one small, clear action:

- One course of bricks per step for walls; one layer of plates per step.
- Parts that support others come in an earlier step than what they support. A part must never be shown floating because its support is in a later step.
- Few parts per step: about 3 to 12 for a small model. Split a long course into two steps rather than make one of 30 parts.
- Repeated units built as submodels have their own steps; the use goes into one step of the parent (`sub-skills/submodels/SUB-SKILL.md`).
- Name steps that start something new: `Walls`, `Door lintel`, `Roof`. A name is optional; do not name every step.
- Keep the last step the whole model, so `step.goto` with the last index shows everything.

## Building straight into steps

Start with `model.new` (one empty step). Place course 1 with `step: 1`; place the first part of course 2 with `step: 2` (one past the last, so a new step starts); the rest of course 2 with `step: 2`; and so on. The examples in `examples/` do exactly this.

## Fixing steps afterwards

- A model built all in one step: `step.break_after` with the id of the last part of each course, in order from the bottom, splits it.
- A part in the wrong step: `step.move_parts`.
- Check with `step.list` that each step's parts stand on parts of the same or earlier steps.
