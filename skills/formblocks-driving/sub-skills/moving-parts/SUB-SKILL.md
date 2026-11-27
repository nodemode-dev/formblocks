---
name: moving-parts
description: Moves and copies placed parts in FormBlocks the way the window's pointer does, with part.move_at_ray, part.duplicate_at_ray, part.place_at_ray and part.pick in the scene's axes, and explains what the person's drags, ghosts, Esc and Ctrl+D do. Use when asked to drag, pick up, carry, drop or copy parts onto other parts, to lay a plate across an open gap, when a pointer ray command is refused, or when the person says they dragged or copied something in the window.
---

# Moving parts like the pointer

The window moves parts with the pointer: a pull on a part shows a ghost of each moved part where it would go, and letting go puts them down as one undo step. Every place is worked out by the engine from the pointer's ray, and the same commands are open to an agent. For most agent work the plain commands are simpler and exact: `part.place` with `on` to stack, `part.move` by a delta on the grid, `part.set_transform` for one exact place (`sub-skills/changing-parts/SUB-SKILL.md`). Use the ray commands when you want the window's own seating from a point of view, such as dropping a part onto whatever lies under a point.

## The scene's axes

The ray commands, and only they, work in the window's scene axes, not LDraw's: +Y is up, and Z is turned round. A point (x, y, z) in LDraw is (x, -y, -z) in the scene. So a ray straight down onto the LDraw point (0, -24, 100) starts at scene `[0, 300, -100]` with `direction` `[0, -1, 0]`. Every answer gives the placement's LDraw `position` as well as the scene pose.

`part.fit` also takes `origin` and `direction`, but in LDraw axes like every other command: a ray straight down there is `direction` `[0, 1, 0]`. Do not carry a ray from one kind of command to the other.

## The commands

| Command | Kind | What it does |
| --- | --- | --- |
| `part.pick` | read | `origin`, `direction` (scene): the placement of the submodel being edited that the ray meets first on its real triangles, answered as `hit` with `on`, the `point` and the face's `normal`; `on` is `ground` when the ray meets no part but the ground (`ground: false` leaves that out), and `hit` is null when it meets nothing. Hidden parts are passed through. |
| `part.move_at_ray` | change | `grab` (the placement held), `origin`, `direction` (scene), optional `rotation` (scene), `held`, `ids`, `snap`. Puts the grabbed placement where the ray takes it, seated, on the grid or refused, and moves the others in `ids` (the selection when `grab` is in it) by the same amount, keeping their places relative to it. One undo step ("Move 1 part"). |
| `part.duplicate_at_ray` | change | The same parameters. Drops copies instead, with the originals' colours and relative places; the copies go into the step shown and become the selection. One undo step ("Duplicate 1 part"). The answer lists the new ids and `from`. |
| `part.place_at_ray` | change | `part`, `colour`, `origin`, `direction`, optional `rotation`, `held`, `step`, `snap`: places a new library part where the ray puts it. |

`held` is the index of the part's connector it is held by, from `part.connectors`; left out, the anti-stud nearest the middle of its underside. The window sends the index its drag preview answered, so the drop lands exactly as the ghost showed; an agent can leave it out.

The answer carries `placements` (the new LDraw poses) and `preview`: `snapped`, `blocked`, `on` (the placement it seats on), `joined`, `lifted`, `lead` and `moves`, one scene pose per moved part.

## Where the parts land

- Seated on free connectors within reach when snapping is on; otherwise on the surface under the ray, or the ground, on the grid step.
- Resting on what is under the whole footprint: when the place at the ray would cut into another part, the part rests instead on the lowest top under its whole footprint where it fits. So a plate dropped over the open middle of two walls, or four, lies across their tops, seated on their studs, rather than falling to the ground between them. Checked: a 2 x 8 plate dropped straight down at the gap between two 2 x 4 bricks at x = -60 and 60 landed at (0, -32, 0), on both.
- The part whose lowest point is lowest leads, and the others follow it, so a stack carried by its top brick stands on what is under the pointer. Nothing moved this way ends below the ground: the whole lot is lifted until its lowest point is on it (`lifted` says by how much).
- The moved parts never seat on each other. With the overlap check on, a place that overlaps is `blocked` and the drop changes nothing.

## Refusals

| Refusal | Cause |
| --- | --- |
| "grab: p5 is a use of a submodel, which has no connectors to seat by; move it with part.move." | Uses of submodels move only by `part.move` or `part.set_transform`. |
| "grab: there is no placement p9 in the open model." | A wrong or stale id; read `model.tree`. |
| "direction: the pointer ray meets no part and never reaches the ground, so there is nowhere to put the selection." | The ray points at the sky, often a ray in LDraw axes sent to a scene command. |

## What the person does in the window

So you can follow what they tell you:

- A pull of six pixels on a part drags it; on a selected part it drags the whole selection. Shift at the press adds the part first; Ctrl drags with snapping off; Alt drops copies and leaves the originals.
- While dragging, the parts stay where they are and a ghost shows where each would go, in the warning colour where it is blocked. R, T and Y turn the dragged parts a quarter turn. Esc, or losing the pointer, puts nothing down and adds no undo step.
- Ctrl+D holds copies of the selection under the pointer; a click or Space drops them (another set then waits), Esc stops.
- A drag that starts on empty space draws a selection box instead (`sub-skills/selection/SUB-SKILL.md`).

Each drop is one undo step in the shared history, so the person's drag can be the newest change when you undo: read `labels` in the undo answer.
