---
name: submodels
description: Groups placements of a FormBlocks model into named submodels that can be used many times, and edits, renames, unpacks or deletes them. Use when a build repeats a unit (a leg, a window, a wall section), when asked to group, pack, unpack or rename parts of a model, to work inside a submodel, or when placing a use of one.
---

# Submodels

A model is a tree: the main model at the top, holding placements of parts and uses of submodels, each submodel holding its own placements and steps. All uses of a submodel are linked: a change inside it shows in every use. In a saved file each submodel is a `0 FILE` block named after it, with `.ldr` added.

## The commands

| Command | Kind | Parameters | What it does |
| --- | --- | --- | --- |
| `submodel.list` | read | none | Every submodel with title, step count, placement count and uses; one with no uses is unused. |
| `submodel.create` | change | `ids`, `name` | Packs placements of one submodel into a new submodel named `name` and puts one use in their place. |
| `submodel.dissolve` | change | `id` | Unpacks a use: its parts come back into the parent at the same places, in the use's step. The submodel goes when its last use is unpacked. |
| `submodel.independent` | change | `id`, `new_name` | Copies the submodel of one use under a new name for that use alone, so it can change without touching the others. |
| `submodel.rename` | change | `name`, `new_name` | Renames a submodel and every use of it. |
| `submodel.delete` | change | `name`, `with_uses` | Deletes a submodel that is not the main model; one still in use is kept unless `with_uses` is true, which deletes its uses too. |
| `submodel.enter` | view | `id` or `name` | Edits a submodel in place: new parts, steps and the selection then act inside it. |
| `submodel.leave` | view | none | Goes back to the submodel above. |

## Building a repeated unit

1. Build one unit in the main model, seated as usual.
2. `submodel.create` with its ids and a name such as `Leg`. Names must be unique and may not hold `& # | ?`; `.ldr` is added for you, so the submodel is `Leg.ldr`.
3. The answer gives the use's id and `position`. The submodel's origin is the middle of the unit's footprint at its lowest placement's origin, moved to the grid, so the use's position is not at the ground: read it, do not assume it.
4. Make more uses with `part.duplicate` of the use and a `delta` on the grid. That keeps every copy at the same height as the first.
5. Or place a use by name: `part.place` with `part` set to the submodel's name (`Leg`) and a `position`. A use is placed exactly where sent: `on` and snapping seat library parts only, so take the height from the first use's position.
6. Give the use colour `16` to let parts inside drawn in 16 take each use's colour; parts with their own colour keep it.

## Working inside one

- `submodel.enter` with `name` (or with `id` of a use in the submodel being edited). `model.tree` with no `submodel` then answers the submodel's own placements, in its own coordinates.
- Placements inside a submodel are in its own coordinates, relative to its origin, not to the main model.
- `submodel.leave` when done. Read `editing` in the answer: the path from the main model to where you are.
- Commands that take `submodel` (`part.place`, `model.tree`, `step.list`, `step.rename`, `step.delete`) act in that submodel without entering it, which is safer for an agent because it does not depend on what the window has entered.

## Rules

- A submodel can never contain a use of itself, however deep; such a place is refused.
- Packing needs placements of one submodel; ids from two are refused.
- A submodel whose last use was deleted stays in the model, unused, until deleted.
- The main model cannot be deleted.
- A use has no studs of its own to seat by: the pointer commands refuse to carry it (`part.move_at_ray` answers "move it with part.move"), and in the window a pull on a use does not move it. Move uses with `part.move` or `part.set_transform`.
- The parts list counts a submodel's parts once per use; `submodels: row` lists each use as one row of its own instead (`sub-skills/parts-list/SUB-SKILL.md`).
