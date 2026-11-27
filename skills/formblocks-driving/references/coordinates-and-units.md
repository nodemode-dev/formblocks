# Coordinates, units and quarter turns

## Contents

- Units
- The axes
- Where a part's origin is
- Standing a part on the ground
- Stacking
- Quarter turns as matrices
- Working out a position by hand

## Units

Every length FormBlocks takes or answers is in LDU, the LDraw unit (about 0.4 mm). The numbers are the same ones an `.ldr` file holds, so a position read from a file, typed in a panel, given to `part.place` or read back from `model.tree` means the same place.

| Measure | LDU |
| --- | --- |
| Stud pitch (centre of one stud to the next) | 20 |
| Brick height | 24 |
| Plate height (a third of a brick) | 8 |
| Stud height (the knob on top) | 4 |
| Largest position accepted on any axis | 1000000 |

Two plates are 16, three plates are a brick. A 2 x 4 brick is 80 by 40 across and 24 high, not counting its studs.

## The axes

- X runs left and right, Z runs front and back, Y runs up and down.
- -Y is up. A part higher in the model has a more negative Y. The ground is the plane Y = 0 and everything standing on it has Y below 0.
- The front of the model faces -Z: the front view looks from the -Z side towards +Z.
- The axes are right-handed.
- The window draws with +Y up and Z turned round: an LDraw point (x, y, z) is (x, -y, -z) in the window's scene. Every command takes and answers LDraw axes except the pointer commands (`part.pick`, `part.place_at_ray`, `part.move_at_ray`, `part.duplicate_at_ray`), whose rays and rotations are in the scene's axes; their answers also give each placement's LDraw position. `part.fit`'s `origin` and `direction` are a pointer ray too and in the scene's axes, while its `position` and `rotation` stay in LDraw axes. Flip signs only for rays and for those four commands' rotations (`sub-skills/moving-parts/SUB-SKILL.md`).

## Where a part's origin is

A placement's `position` is where the part's own origin goes. For an ordinary part from the library (brick, plate, tile, slope) the origin is in the middle of the stud grid on its top surface, at the foot of the studs: the studs stand above it (Y from 0 to -4 in the part's own axes) and the body hangs below it (Y from 0 to 24 for a brick, 0 to 8 for a plate or tile).

`part.connectors` with a part number answers its footprint (`x0`, `x1`, `z0`, `z1`), its bottom plane (`bottom`, 24 for a brick, 8 for a plate) and the place of every stud and anti-stud in the part's own axes. Read it before placing a part whose shape you do not know: a 45 degree slope 2 x 2 (3039), for example, has its origin over its back row of studs and its sloped face running out to Z = -30.

## Standing a part on the ground

- A brick standing on the ground has its origin at Y = -24; a plate or tile at Y = -8; a 2 x 2 slope at Y = -24.
- The ground offers a stud at every point (10 + 20i, 0, 10 + 20k). A part seats on the ground when its anti-studs land on those points.
- So across, an origin sits on a multiple of 20 when the part is an even number of studs long on that axis (2, 4, 6) and on 10 plus a multiple of 20 when it is odd (1, 3). A 2 x 4 brick at (0, -24, 0) seats; a 1 x 1 brick seats at (10, -24, 10) or (-30, -24, 30); a 1 x 4 brick lying along X seats at (0, -24, 10).
- A position within 15 LDU of a seat is pulled into the seat when snapping is on, so a small rounding slip does no harm. Further off, the part is put on the grid step instead and the answer says `seated: false`.

## Stacking

- Each brick course is 24 lower in Y than the one below: courses stand at Y = -24, -48, -72, -96.
- A plate on top of a brick course whose top is at Y = -96 goes at Y = -104 (one plate, 8, higher).
- In general: origin Y of the new part = top of what it stands on minus the new part's own `bottom`.

## Quarter turns as matrices

`rotation` is the nine numbers of the 3 by 3 matrix of an LDraw type 1 line, row by row. Leave it out for no turn.

| Turn | `rotation` |
| --- | --- |
| None | `[1,0,0, 0,1,0, 0,0,1]` |
| A quarter turn about Y (a part long along X now runs along Z) | `[0,0,1, 0,1,0, -1,0,0]` |
| The other quarter turn about Y | `[0,0,-1, 0,1,0, 1,0,0]` |
| A half turn about Y (a slope facing front now faces back) | `[-1,0,0, 0,1,0, 0,0,-1]` |

A part turned a quarter turn about Y swaps its X and Z extents: a 1 x 4 brick turned this way covers 20 across X and 80 along Z, so its origin sits on 10 plus a multiple of 20 in X and on a multiple of 20 in Z.

To turn parts that are already placed, use `part.rotate` with `axis` (`x`, `y` or `z`) and `quarter_turns`; it turns them about the centre of their origins, or about `about` when given, and works out the new matrices itself. Tipping (about X) and rolling (about Z) are possible the same way; snapping never turns a part on its own.

## Working out a position by hand

1. Decide which stud cells the part should cover, as cell centres (10 + 20i, 10 + 20k).
2. The origin across is the middle of those cells.
3. The origin's Y is the top of what it stands on (0 for the ground) minus the part's `bottom`.
4. Place it, and check `seated: true` in the answer.
