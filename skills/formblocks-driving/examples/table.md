# Example: a table

A small reddish brown table: four legs of two 1 x 1 bricks each, a 4 x 4 plate as the top, and four 2 x 2 tiles in tan over it for a smooth surface. 13 placements in 3 steps. It shows stacking with `on`, a plate spanning several supports, and tiles going last.

## The plan

| Step | What | Parts |
| --- | --- | --- |
| 1 | Legs, lower bricks | 1 x 1 brick at (X, Z) = (-30, -30), (-30, 30), (30, -30), (30, 30), Y = -24 |
| 1 | Legs, upper bricks | 1 x 1 brick `on` each lower brick (Y = -48) |
| 2 | Top | 4 x 4 plate at (0, -56, 0) |
| 3 | Surface | 2 x 2 tile at (X, Z) = (-20, -20), (-20, 20), (20, -20), (20, 20), Y = -64 |

The legs stand in the four corner cells of a 4 x 4 footprint (cell centres at -30, -10, 10, 30). Two bricks make the legs 48 high, so the plate's origin is at Y = -48 - 8 = -56 and the tiles' at -56 - 8 = -64.

Parts: `3005` Brick 1 x 1, `3031` Plate 4 x 4, `3068b` Tile 2 x 2 with Groove (search `tile 2 x 2 with groove`; plain `tile 2 x 2` answers a corner tile first). Colours: 70 Reddish Brown, 19 Tan.

## The commands

From the root of the FormBlocks checkout, after checking `formblocks_status` for unsaved changes:

```bash
./formblocks cli run model.new
./formblocks cli run part.place part=3005 colour=70 'position=[-30,-24,-30]' step=1
./formblocks cli run part.place part=3005 colour=70 'position=[-30,-24,30]' step=1
./formblocks cli run part.place part=3005 colour=70 'position=[30,-24,-30]' step=1
./formblocks cli run part.place part=3005 colour=70 'position=[30,-24,30]' step=1
./formblocks cli run part.place part=3005 colour=70 on=p1 step=1
./formblocks cli run part.place part=3005 colour=70 on=p2 step=1
./formblocks cli run part.place part=3005 colour=70 on=p3 step=1
./formblocks cli run part.place part=3005 colour=70 on=p4 step=1
./formblocks cli run part.place part=3031 colour=70 'position=[0,-56,0]' step=2
./formblocks cli run part.place part=3068b colour=19 'position=[-20,-64,-20]' step=3
./formblocks cli run part.place part=3068b colour=19 'position=[-20,-64,20]' step=3
./formblocks cli run part.place part=3068b colour=19 'position=[20,-64,-20]' step=3
./formblocks cli run part.place part=3068b colour=19 'position=[20,-64,20]' step=3
./formblocks cli run overlap.check
./formblocks cli run model.save_as path=/tmp/table.fblk
```

`on=p1` assumes the first brick answered id `p1`, as it does in a model started with `model.new`. In any other model, use the ids the four lower bricks answered. With the app open, save into a folder `formblocks_folders` lists instead of `/tmp`.

## What you should see

- The four lower bricks join the ground; each upper brick, placed `on` a lower one, answers a position 24 higher at the same X and Z and joins it with one pair.
- The plate answers `"seated": true` with 4 pairs: one stud of each leg.
- Each tile joins 4 studs of the plate. Nothing can be seated on the tiles: they have no studs.
- `overlap.check` answers `"count": 0` with `"checked": 13`.

## Variations

- Taller legs: a third brick on each leg, the plate at Y = -80 and the tiles at Y = -88.
- Four chairs: build one chair, pack it with `submodel.create`, and `part.duplicate` the use (`sub-skills/submodels/SUB-SKILL.md`).
