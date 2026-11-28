---
name: turning-parts
description: Turns placed parts in FormBlocks by any angle with part.rotate (angle in degrees or quarter turns, about x, y or z or any axis_vector, about a point), reads what a turn would turn about with part.pivot, and explains the angle step, the pivot dial and J that the person uses in the window. Use when asked to turn, tilt, tip, roll, angle or swivel parts, to turn by 45 or 22.5 degrees, to turn about a stud, a corner or a hinge, when a turn lifts a part or is refused, or when the person talks about the pivot dial or the angle step.
---

# Turning parts

A turn is one `part.rotate` and one undo step, whoever asks for it: the person's key, a drag on the pivot dial, or an agent.

## What part.rotate takes

| Parameter | Meaning |
| --- | --- |
| `ids` | Placement ids such as `["p1","p2"]`; the selection when left out, which may be the person's, so pass `ids`. |
| `axis` | `x`, `y` or `z`, LDraw's axes, `y` being up and down. Give this or `axis_vector`. |
| `axis_vector` | Any direction as `[x, y, z]` in LDraw axes, such as a hinge's axis, in place of `axis`. |
| `quarter_turns` | Whole quarter turns, right-handed about the positive axis; negative goes the other way. Give this or `angle`. |
| `angle` | Degrees, right-handed about the axis; negative goes the other way. |
| `about` | The point to turn about, in LDU. Left out, the centre of the box round the placements' real shapes. |

Giving both `quarter_turns` and `angle`, or neither, or neither axis, is refused with a sentence that names the parameter. A quarter turn leaves a part where its studs can seat again; any other angle does not seat anything, and a turn never seats a part. Four quarter turns give back the same numbers exactly; other angles are settled to six places.

```bash
./formblocks cli run part.rotate 'ids=["p1"]' axis=y angle=45
./formblocks cli run part.rotate 'ids=["p1","p2"]' axis=y quarter_turns=1 'about=[0,0,0]'
```

The answer lists each turned placement with its new `position`, `rotation` and `matrix`, the `about` point, the `angle` and `axis` used, and `lifted`, how far the turned parts were raised.

## Two rules the engine keeps

- A turn never leaves a part below the ground. When the turned parts would end lower than the ground, the whole turned group is lifted straight up until it rests on it, and `lifted` says how far. A 2 x 4 brick standing on the ground, turned 45 degrees about y and then 90 about x, answered `lifted` 28.426 on the second turn.
- With the person's overlap check on, a turn that would push a turned part into a part that does not turn is refused and nothing turns: "ids: the turn would overlap p1 with p2 by 3.0 LDU with the overlap check on, so nothing was turned." With the check off the turn happens and `overlap.check` reports it afterwards.

A turn of a whole number of full circles changes nothing and adds no undo step.

## part.pivot

`part.pivot` (read) says what the person's pivot dial turns about: for `ids` or the selection, `kind` `centre` with the centre of the box and the three axes in LDraw's axes (`about`, `axes`) and in the window's scene axes (`scene`), and `reach`, how far the box extends from the point. For one part joined by a hinge, a pin, an axle or a bar it answers that joint's own point and axis alone, and the axis's `joint` says which: `hinge`, `pin`, `axle` or `bar`, the word the window's status bar uses. With a pointer ray (`origin`, `direction`, scene axes) it answers the point the ray meets on a part, or the connector within 8 LDU of it. Use it to find the axis for an `axis_vector` turn; it changes nothing.

## The angle step, the person's setting

`angle.step` (`step`: 90, 45, 22.5, 15, 5 or 1) sets the step the dial and Alt with R, T or Y turn by; it is the person's setting like the grid step, so ask before changing it. `part.rotate` does not use it: give the angle you want.

## What the person sees

Selected parts show a green pivot ring lying flat about the up axis; pressing on it and dragging turns them in angle steps, Shift for whole degrees, Esc to put them back. J shows three rings and a click on a part sets the pivot on its nearest connector. A key turn is Alt with R, T or Y; A goes to the next angle step. An agent's turn shows in the window at once. Typing an angle on the dial is not built; send `part.rotate` instead.

## Traps

- `part.rotate`'s `axis` is LDraw's, with -Y up. A pointer ray's axes are the scene's (`sub-skills/moving-parts/SUB-SKILL.md`).
- After a turn other than a quarter turn nothing is seated: check with `overlap.check`, and turn the part back or move it if the person wants it joined.
