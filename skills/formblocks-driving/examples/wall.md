# Example: a wall of twenty bricks

Four courses of five red 2 x 4 bricks in running bond: every second course is shifted half a brick, so each brick above a joint seats on two bricks below. 400 LDU long (20 studs), two studs thick, four bricks (96 LDU) high, one course per step.

## The plan

| Course | Step | Y | X of the five bricks |
| --- | --- | --- | --- |
| 1 | 1 | -24 | 0, 80, 160, 240, 320 |
| 2 | 2 | -48 | 40, 120, 200, 280, 360 |
| 3 | 3 | -72 | 0, 80, 160, 240, 320 |
| 4 | 4 | -96 | 40, 120, 200, 280, 360 |

Z is 0 for every brick. A 2 x 4 brick is 80 long, so X steps by 80 along a course; the shifted courses start at 40 and stick out half a brick at the right-hand end, which is the toothed end of a running bond. The part number comes from `parts.search` with `brick 2 x 4` (answer `3001`); colour 4 is red.

## Before you start

1. `formblocks_status`: note `dirty`. If it is true, ask the person whether to save their model first; `model.new` refuses while there are unsaved changes.
2. `library.status`: `found` must be true (`sub-skills/parts-library/SUB-SKILL.md`).

## The commands

From the root of the FormBlocks checkout, with the app running (or not: the command line then works on the same data folder):

```bash
./formblocks cli parts search "brick 2 x 4" --lines --limit 1
./formblocks cli run model.new
./formblocks cli run part.place part=3001 colour=4 'position=[0,-24,0]' step=1
./formblocks cli run part.place part=3001 colour=4 'position=[80,-24,0]' step=1
./formblocks cli run part.place part=3001 colour=4 'position=[160,-24,0]' step=1
./formblocks cli run part.place part=3001 colour=4 'position=[240,-24,0]' step=1
./formblocks cli run part.place part=3001 colour=4 'position=[320,-24,0]' step=1
./formblocks cli run part.place part=3001 colour=4 'position=[40,-48,0]' step=2
./formblocks cli run part.place part=3001 colour=4 'position=[120,-48,0]' step=2
./formblocks cli run part.place part=3001 colour=4 'position=[200,-48,0]' step=2
./formblocks cli run part.place part=3001 colour=4 'position=[280,-48,0]' step=2
./formblocks cli run part.place part=3001 colour=4 'position=[360,-48,0]' step=2
./formblocks cli run part.place part=3001 colour=4 'position=[0,-72,0]' step=3
./formblocks cli run part.place part=3001 colour=4 'position=[80,-72,0]' step=3
./formblocks cli run part.place part=3001 colour=4 'position=[160,-72,0]' step=3
./formblocks cli run part.place part=3001 colour=4 'position=[240,-72,0]' step=3
./formblocks cli run part.place part=3001 colour=4 'position=[320,-72,0]' step=3
./formblocks cli run part.place part=3001 colour=4 'position=[40,-96,0]' step=4
./formblocks cli run part.place part=3001 colour=4 'position=[120,-96,0]' step=4
./formblocks cli run part.place part=3001 colour=4 'position=[200,-96,0]' step=4
./formblocks cli run part.place part=3001 colour=4 'position=[280,-96,0]' step=4
./formblocks cli run part.place part=3001 colour=4 'position=[360,-96,0]' step=4
./formblocks cli run overlap.check
./formblocks cli run step.list
./formblocks cli run model.save_as path=/tmp/wall.fblk
```

`step=2` on the first brick of course 2 is one past the last step, so it starts step 2; the same holds for steps 3 and 4.

The last line writes to `/tmp` only while no app is running. With the app open, a save goes into the open model's folder or the agent folder: put the folder `formblocks_folders` answers under `output` in its place.

## The same through MCP

Each `run` line is one tool call. The first brick:

```json
{"name": "cmd_part_place", "arguments": {"part": "3001", "colour": 4, "position": [0, -24, 0], "step": 1}}
```

`cmd_model_new` takes no arguments, `cmd_overlap_check` and `cmd_step_list` none either, and `cmd_model_save_as` takes `path`, a full path in a folder `formblocks_folders` lists. From outside the window the first change waits for the person (`sub-skills/working-with-the-person/SUB-SKILL.md`). `scripts/build_wall.py` makes exactly these calls against a running app.

## What you should see

- Every `part.place` answers `"seated": true`. Course 1 joins the ground (8 pairs each, `ground` entries in `joined`); each brick of courses 2 to 4 joins two bricks below with 8 pairs, except the three that hang half over an end of the course below: the last brick of courses 2 and 4 and the first brick of course 3 join one brick with 4 pairs.
- The ids are `p1` to `p20` in a model started with `model.new`; read them from the answers rather than counting.
- `overlap.check` answers `"count": 0` with `"checked": 20`.
- `step.list` answers four steps of five placements each.
- `model.save_as` answers `"writtenKind": "fblk"` and `"dirty": false`.

## Variations

- Flush ends: make courses 2 and 4 a 2 x 2 brick (`3003`) at X = -20, four 2 x 4 bricks at X = 40, 120, 200 and 280, and a 2 x 2 brick at X = 340, so every course runs from X = -40 to 360. That is 22 bricks in all.
- Faster: place one brick, then `part.duplicate` it with `delta` `[80, 0, 0]`, four times, duplicating the newest copy each time.
- A thin wall: 1 x 4 bricks (`3010`) at Z = 10, the same X values.
