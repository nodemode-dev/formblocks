---
name: building-in-order
description: Plans and builds brick structures in FormBlocks bottom up and strong, with walls in overlapping courses, interlocked corners, openings with a lintel, plates and tiles, and roofs of slopes. Use when asked to build a wall, a house, a tower, furniture or any structure of more than a few parts, or when a build comes out loose, floating or overlapping.
---

# Building in order

A model is strong and placeable when every part seats on something already there. That gives the order: from the ground up, one course (one brick height) at a time, finishing each course before the next. Snapping only seats a part on parts that exist, so a brick placed before its support is placed loose.

## Plan on the grid first

1. Decide the footprint in studs: how many wide (X) and deep (Z). Put the front of the build towards -Z, which is the front view.
2. Write down which stud cells each part covers; cell centres are at (10 + 20i, 10 + 20k).
3. Work out each origin from its cells and its height (`references/coordinates-and-units.md`): bricks of course n stand at Y = -24n.
4. Search for each part number once (`sub-skills/finding-parts/SUB-SKILL.md`) and reuse it.
5. Put each course in its own step (`sub-skills/steps/SUB-SKILL.md`): `step: 1` for the first, then one past the last to start each new one.

## Walls: overlap the courses

A wall of bricks stacked straight up, joint above joint, is a set of separate columns. Shift every second course by half a brick so each brick bridges the joint below it and seats on two bricks: the running bond.

- With 2 x 4 bricks (80 long), course 1 at X = 0, 80, 160, ...; course 2 at X = 40, 120, 200, ...; course 3 like course 1.
- Each brick of course 2 should answer `joined` pairs with two placements. One placement only means it sits over a joint, or over the end.
- The ends of a shifted course stick out half a brick. Leave them toothed, or fill the short gaps with half-length bricks (a 2 x 2 at the end of a 2 x 4 course, a 1 x 2 at the end of a 1 x 4 course).
- Thin walls (one stud thick) use 1 x N bricks; thick walls use 2 x N.

## Corners: let the walls take turns

Where two walls meet, let one wall run through the corner cell in one course and the other wall run through it in the next. The corner bricks then seat across both walls and tie them together. In a box of four walls: in odd courses the front and back walls run the full width and the side walls fit between them; in even courses the side walls run the full depth and the front and back fit between.

## Openings: frame and span

- Leave the cells of a door or window empty in the courses it passes through, keeping the bricks either side of it in running bond where the length allows.
- Close the top with one brick long enough to rest on both sides: a lintel. A 2 stud opening needs at least a 1 x 4 over it; it should answer `joined` pairs on both sides.
- Door and window frames from the library (`door frame`, `window 1 x 2 x 2`) are placed like bricks; read `part.connectors` for their footprint first.

## Plates and tiles

- A plate is a third of a brick high (8). Plates over a course tie bricks together across joints and make a floor or a ceiling. A plate on a course whose top is at Y = T goes at Y = T - 8.
- Long plates (2 x 6, 2 x 8) laid over the tops of walls hold the walls together better than another course of bricks.
- A tile is a plate with a smooth top and no studs. Nothing seats on a tile, so tiles go last, on top surfaces you want smooth (a table top, a floor, a path).
- Three plates are one brick high, so plates and bricks mix freely in a stack.

## Roofs of slopes

- A 45 degree slope brick 2 x 2 (`3039`) is a brick height high, with its two studs on its back row and its sloped face running down towards -Z. Unturned, it faces the front.
- A half turn about Y, `rotation` `[-1,0,0, 0,1,0, 0,0,-1]`, makes it face the back.
- Lay a flat layer of plates on the walls first, so every slope has studs under its whole footprint.
- A gable roof: a row of slopes facing front along the front edge and a row facing back along the back edge. Each further row steps in by one stud and up by one brick, standing on the studs of the row below and on filler bricks behind it. Close the ridge with plates or tiles over the last studs.
- The overlap check follows a slope's face in slabs 4 LDU thick, so a part held clear above the face is not refused, but one cutting into the face is. The slabs step by half a plate, so a part within a few LDU of the face can still be reported; tell the person why when it is.

## After each course

- Every part in it answered `seated: true`.
- `overlap.check` answers `count: 0` (it is cheap; run it per course on a large build).
- `step.list` shows the course in its own step.
- With the window open, a `picture.save` from the corner, read back, shows the course on its line and level (`sub-skills/pictures/SUB-SKILL.md`). Do this at least after the walls and after the roof.

The worked examples carry all of this out: `examples/wall.md`, `examples/house.md`, `examples/table.md`.
