# Example: a small house with a door and a roof of slopes

A house 6 studs wide and 4 deep, with white walls one stud thick and four bricks high, a door 2 studs wide and 3 bricks high in the front wall, a ceiling of two grey plates, and a red gable roof of six 45 degree slopes capped with a plate. 28 placements in 7 steps. The front faces -Z.

## The plan

Seen from above, the stud cells have centres X = -50, -30, -10, 10, 30, 50 and Z = -30, -10, 10, 30. The front wall is the row Z = -30, the back wall Z = 30, the side walls the columns X = -50 and X = 50. The door takes the front cells X = -10 and 10 in courses 1 to 3.

The corners interlock: in courses 1 and 3 the front and back walls run the full width and the side walls fit between; in courses 2 and 4 the side walls run the full depth and the front and back fit between. The 1 x 4 over the door in course 4 is the lintel.

| Step | What | Parts |
| --- | --- | --- |
| 1 | Course 1 (Y = -24) | front: 1 x 2 at X = -40 and 40; back: 1 x 6 at X = 0; sides: 1 x 2 turned at X = -50 and 50 |
| 2 | Course 2 (Y = -48) | sides: 1 x 4 turned at X = -50 and 50; back: 1 x 4; front: 1 x 1 at X = -30 and 30 |
| 3 | Course 3 (Y = -72) | as course 1 |
| 4 | Course 4 (Y = -96) | sides: 1 x 4 turned; back: 1 x 4; front: 1 x 4 over the door |
| 5 | Ceiling (Y = -104) | two plates 2 x 6 at Z = -20 and 20 |
| 6 | Roof (Y = -128) | three slopes facing front at Z = -10, three turned to face back at Z = 10 |
| 7 | Ridge (Y = -136) | one plate 2 x 6 at Z = 0 |

Parts, each found with `parts.search`: `3005` Brick 1 x 1, `3004` Brick 1 x 2, `3010` Brick 1 x 4, `3009` Brick 1 x 6, `3795` Plate 2 x 6, `3039` Slope Brick 45 2 x 2. Colours: 15 White, 72 Dark Bluish Grey, 4 Red.

Two rotations: `[0,0,1,0,1,0,-1,0,0]` turns a brick a quarter turn about Y so it runs along Z (the side walls); `[-1,0,0,0,1,0,0,0,-1]` turns a slope half way round so it faces the back.

## Before you start

1. `formblocks_status`: if `dirty` is true, ask the person whether to save first.
2. `library.status`: `found` must be true.

## The commands

From the root of the FormBlocks checkout:

```bash
./formblocks cli run model.new
./formblocks cli run part.place part=3004 colour=15 'position=[-40,-24,-30]' step=1
./formblocks cli run part.place part=3004 colour=15 'position=[40,-24,-30]' step=1
./formblocks cli run part.place part=3009 colour=15 'position=[0,-24,30]' step=1
./formblocks cli run part.place part=3004 colour=15 'position=[-50,-24,0]' 'rotation=[0,0,1,0,1,0,-1,0,0]' step=1
./formblocks cli run part.place part=3004 colour=15 'position=[50,-24,0]' 'rotation=[0,0,1,0,1,0,-1,0,0]' step=1
./formblocks cli run part.place part=3010 colour=15 'position=[-50,-48,0]' 'rotation=[0,0,1,0,1,0,-1,0,0]' step=2
./formblocks cli run part.place part=3010 colour=15 'position=[50,-48,0]' 'rotation=[0,0,1,0,1,0,-1,0,0]' step=2
./formblocks cli run part.place part=3010 colour=15 'position=[0,-48,30]' step=2
./formblocks cli run part.place part=3005 colour=15 'position=[-30,-48,-30]' step=2
./formblocks cli run part.place part=3005 colour=15 'position=[30,-48,-30]' step=2
./formblocks cli run part.place part=3004 colour=15 'position=[-40,-72,-30]' step=3
./formblocks cli run part.place part=3004 colour=15 'position=[40,-72,-30]' step=3
./formblocks cli run part.place part=3009 colour=15 'position=[0,-72,30]' step=3
./formblocks cli run part.place part=3004 colour=15 'position=[-50,-72,0]' 'rotation=[0,0,1,0,1,0,-1,0,0]' step=3
./formblocks cli run part.place part=3004 colour=15 'position=[50,-72,0]' 'rotation=[0,0,1,0,1,0,-1,0,0]' step=3
./formblocks cli run part.place part=3010 colour=15 'position=[-50,-96,0]' 'rotation=[0,0,1,0,1,0,-1,0,0]' step=4
./formblocks cli run part.place part=3010 colour=15 'position=[50,-96,0]' 'rotation=[0,0,1,0,1,0,-1,0,0]' step=4
./formblocks cli run part.place part=3010 colour=15 'position=[0,-96,30]' step=4
./formblocks cli run part.place part=3010 colour=15 'position=[0,-96,-30]' step=4
./formblocks cli run part.place part=3795 colour=72 'position=[0,-104,-20]' step=5
./formblocks cli run part.place part=3795 colour=72 'position=[0,-104,20]' step=5
./formblocks cli run part.place part=3039 colour=4 'position=[-40,-128,-10]' step=6
./formblocks cli run part.place part=3039 colour=4 'position=[0,-128,-10]' step=6
./formblocks cli run part.place part=3039 colour=4 'position=[40,-128,-10]' step=6
./formblocks cli run part.place part=3039 colour=4 'position=[-40,-128,10]' 'rotation=[-1,0,0,0,1,0,0,0,-1]' step=6
./formblocks cli run part.place part=3039 colour=4 'position=[0,-128,10]' 'rotation=[-1,0,0,0,1,0,0,0,-1]' step=6
./formblocks cli run part.place part=3039 colour=4 'position=[40,-128,10]' 'rotation=[-1,0,0,0,1,0,0,0,-1]' step=6
./formblocks cli run part.place part=3795 colour=4 'position=[0,-136,0]' step=7
./formblocks cli run step.rename step=1 name=Walls
./formblocks cli run step.rename step=4 name="Door lintel"
./formblocks cli run step.rename step=6 name=Roof
./formblocks cli run overlap.check
./formblocks cli run step.list
./formblocks cli run model.save_as path=/tmp/house.fblk
./formblocks cli run model.save_as path=/tmp/house.ldr
```

Through MCP each line is one `cmd_` call with the same parameters: `cmd_part_place` with `{"part": "3004", "colour": 15, "position": [-50, -24, 0], "rotation": [0,0,1,0,1,0,-1,0,0], "step": 1}`, and so on. With the app open, save into a folder `formblocks_folders` lists instead of `/tmp`.

## What you should see

- Every `part.place` answers `"seated": true`. Course 1 joins the ground; each later wall brick joins the bricks under it; the 1 x 1 bricks beside the door join one stud each; the lintel joins the bricks on both sides of the door.
- The plates of step 5 join 8 studs each, the slopes 4 each, and the ridge plate 12.
- `overlap.check` answers `"count": 0` with `"checked": 28`.
- `step.list` answers 7 steps of 5, 5, 5, 4, 2, 6 and 1 placements, steps 1, 4 and 6 named.
- The `.fblk` save answers `"dirty": false`; the `.ldr` export answers `"writtenKind": "ldr"` and leaves the model's file as the `.fblk`.

## Why it is built this way

- One course per step, bottom up: every part seats on something already placed.
- Interlocked corners and a full-width lintel tie the walls together (`sub-skills/building-in-order/SUB-SKILL.md`).
- The ceiling plates give the slopes studs under their whole footprint; the rear row of each slope carries the two studs the ridge plate seats on.
- Each slope 2 x 2 is 24 high with its origin over its back row of studs, so the front row stands at Z = -10 (its face running out to Z = -40, flush with the front wall) and the turned back row at Z = 10.
