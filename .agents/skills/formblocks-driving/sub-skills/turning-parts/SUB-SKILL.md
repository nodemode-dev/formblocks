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
| `about` | The point to turn about, in LDU. Left out, the pivot `part.pivot` answers: the middle of the box round the placements' real shapes, with X and Z over the studs they stand on when they stand on any. |

Giving both `quarter_turns` and `angle`, or neither, or neither axis, is refused with a sentence that names the parameter. A quarter turn leaves a part where its studs can seat again; any other angle does not seat anything, and a turn never seats a part. Four quarter turns give back the same numbers exactly; other angles are settled to six places.

```bash
./formblocks cli run part.rotate 'ids=["p1"]' axis=y angle=45
./formblocks cli run part.rotate 'ids=["p1","p2"]' axis=y quarter_turns=1 'about=[0,0,0]'
```

The answer lists each turned placement with its new `position`, `rotation` and `matrix`, the `about` point, the `angle` and `axis` used, and `lifted`, how far the turned parts were raised.

## Two rules the engine keeps

- A turn never leaves a part below the ground. When the turned parts would end lower than the ground, the whole turned group is lifted straight up until it rests on it, and `lifted` says how far, measured on the part's real shape. A 1 x 1 round brick (3062b) on the ground tipped about x by 30 degrees answered `lifted` about 2.1, and by 180 degrees 0, since upside down it stands on its stud. A part on a hinge or a ball is never lifted off it: the turn is refused at the ground instead.
- With the person's overlap check on, a turn that would push a turned part into a part that does not turn is refused and nothing turns: "ids: the turn would overlap p1 with p2 by 3.0 LDU with the overlap check on, so nothing was turned." With the check off the turn happens and `overlap.check` reports it afterwards.

A turn of a whole number of full circles changes nothing and adds no undo step.

## part.pivot

`part.pivot` (read) says what the person's pivot dial turns about: for `ids` or the selection, `kind` `centre` with the centre of the box and the three axes in LDraw's axes (`about`, `axes`) and in the window's scene axes (`scene`), and `reach`, how far the box extends from the point. When the parts stand on studs (of other parts or the ground), the centre's X and Z are the middle of those studs and only its height is the box's, so a quarter turn about y keeps them on their studs: a 1 x 1 brick with a clip (60476) on a brick at x 10, z 10 answers `about` [10, -38, 10], not the box's z of about 3. For one part joined by a hinge, a pin, an axle or a bar it answers that joint's own point and axis alone, and the axis's `joint` says which: `hinge`, `pin`, `axle` or `bar`, the word the window's status bar uses. For parts hanging on one ball joint it answers `kind` `ball`, the ball's centre with x, y and z. With a pointer ray (`origin`, `direction`, scene axes) it answers the point the ray meets on a part, or the connector within 8 LDU of it; with `at` (LDraw axes) it answers that point, `kind` `point`, as when the person drags the pivot dot. Use it to find the point and axis for a turn; it changes nothing.

## The angle step, the person's setting

`angle.step` (`step`: 90, 45, 22.5, 15, 5 or 1) sets the step the dial, Alt with R, T or Y, and Ctrl+Shift with an arrow turn by; `angle.next` and `angle.prev` (since 0.13.0) step it forward and back as A and Shift+A do. It is the person's setting like the grid step, so ask before changing it. `part.rotate` does not use it: give the angle you want.

A part on a turntable (`3403`, `3404`, `3680`, `3679` and their kin) turns about the turntable's middle: `part.pivot` answers its axis with `joint` `turntable`.

## Kept pivots, transform space, floor and mirror (0.24.0)

- `part.pivot_set` `at` (LDraw point), `ids`: keeps the pivot with the last of the ids, in its own axes, so it moves and turns with the part, is saved in the file, and is kept by duplicates, pastes and Mirror Copy. `part.pivot` then answers `kind` `point` with `kept` true, and `part.rotate` with no `about` turns about it. `part.pivot_reset` forgets it. One undo step each.
- With several parts, `part.pivot` and `part.rotate` use the last of the ids: put the part to turn about last.
- `transform.space` `space` (`absolute` or `relative`) and `transform.toggle`: relative answers the last part's own axes as x, y and z, for turning a tipped part along itself. It is the person's setting; ask first.
- `floor.set` `on` and `floor.toggle`: off, turns are never lifted onto the ground and the ground never stops a hinge or ball, which is what a person wants when a ball joint's rings turn yellow at the ground. The person's setting; ask first.
- `grid.step` `free`: no rounding at all, for exact positions; nudges move 1 LDU.
- `part.mirror` `ids`, `across` (`x` or `z`): copies mirrored across the last part's pivot, swapping Left and Right parts for their library counterparts; `not_mirrored` names handed parts with no counterpart, which were copied turned instead. Tell the person about each.

## What the person sees

Selected parts show a green pivot ring lying flat about the up axis; pressing on it and dragging turns them in angle steps, Shift for whole degrees, Esc to put them back. J shows three rings and a click on a part sets the pivot on its nearest connector. A dot in the middle of the dial, dragged with the left or middle button, moves the pivot; with J on, a middle click on a part sets it. A key turn is Alt with R, T or Y; Ctrl+Shift with an arrow also turns by the angle step. A and Shift+A go to the next and previous angle step, and a click on the step in the status bar opens a list. With J on, the person can type an angle on the dial. An agent's turn shows in the window at once.

## Traps

- `part.rotate`'s `axis` is LDraw's, with -Y up. A pointer ray's axes are the scene's (`sub-skills/moving-parts/SUB-SKILL.md`).
- After a turn other than a quarter turn nothing is seated: check with `overlap.check`, and turn the part back or move it if the person wants it joined. To bring a turned part onto a connector in one step, use `part.join` (`sub-skills/joining-parts/SUB-SKILL.md`), which turns it as little as joining needs.
