# Manual: Placing and Editing

The full text with every case is in `docs/MANUAL.md`, "Placing, snapping and the grid", "Moving, turning and deleting" and "Selecting". This page is the guide, with what changed since.

## Placing a part

1. Pick a part in the palette. A ghost in the current colour follows the pointer; the status bar says what to do.
2. Click, or press Space, to drop it. It goes into the step shown and becomes the selection.
3. Another copy waits under the pointer (Preferences, General, **Another copy waits after a drop**); Esc or a right click stops.

You can orbit, pan and zoom, turn the ghost (R, T, Y) and change colour while holding a part. Dragging a part from the palette into the view places it where you let go.

## Where it seats

With **Snap** on (S), the ghost seats on studs, on the ground's stud lattice, or across a gap on the highest surface under its whole footprint; violet marks show the joins. FormBlocks also seats **clips on bars**, **hinge halves** of the same family (click hinge, plate hinge, arm hinge, brick hinge, swivel plate), **pins in pin holes and axles through axle holes**, **turntables** and **ball joints**. Snapping never turns a part: turn it first. A part within 12 degrees of upright is squared up to seat.

## The grid

| Step | Across | Up |
|---|---|---|
| **Stud** | 20 LDU | 8 LDU |
| **Plate** | 10 LDU | 8 LDU |
| **Fine** | 1 LDU | 1 LDU |
| **Free** (since 0.24.0) | no rounding; nudges of 1 LDU | no rounding |

G and Shift+G step through them, or click the step in the status bar. There is no 5 LDU (quarter stud) step yet.

## The status bar switches

**Snap**, the grid step, the **angle step**, **Overlap** (the overlap check on real shapes, O), **Nested** (pairs that rest one in the other, such as a rim in a tyre), **Marks** (outlines on overlapping parts), **Floor** (off: a turn is never lifted onto the ground), **Limits** (off: a ball joint turns freely, since 0.26.0), **Grid** (show the ground grid) and **Absolute or Relative** axes (Shift+M: Relative turns and moves along the last part's own axes).

## Moving and turning

- **Drag** a part to move it (Alt drags copies); **arrow keys** nudge by the grid step, Shift with Up and Down moves up and down, Alt moves by 1 LDU.
- **Details** takes an exact X, Y and Z, a turn in degrees about X, Y or Z, and since 0.26.0 a **Pivot** row in LDU.
- **R**, **T**, **Y** turn a quarter turn about the three axes (Shift reverses); Alt with them turns by the angle step; **A** changes the angle step (90, 45, 22.5, 15, 5, 1 degrees).
- The **pivot dial** shows on any selection; drag its ring to turn. **J** is the pivot tool: three rings, a click sets the pivot, the dot moves it, and since 0.26.0 three arrows at the dot move it along X, up or Z alone (G changes the step while dragging). Type digits for an exact angle. A pivot you set stays with the part through moves, saves and copies; **Reset Pivot** (Shift+J) forgets it.
- **M** shows move handles. **L** is the join tool: click a connector, then the one to join it to; Left and Right choose the way round. Shift+L shows connection points.
- **Mirror Copy** (right-click menu) copies the selection mirrored, with Left parts swapped for their Right counterparts.

## Build Tools (Shift+B)

**Array** (a row, a grid or a ring), **Stack** (copies seated on each other's studs), **Chain** (copies joined by a pair of the part's own connectors, curled by Bend), **Wall** (running or stacked bond) and **Check** (counts the groups that hold together and selects floating parts). Every copy shows as a ghost first; blocked ones in the warning colour. One build is one undo step.

## Selecting

Click, Shift+click to add, Ctrl+click to toggle, drag a box (left to right: wholly inside; right to left: touching). Ctrl+A selects all, Ctrl+I inverts, Esc steps back. The **Select** menu picks **Same Colour**, **Same Part**, **Same Part and Colour** or **Attached**; Q cycles the pick mode. B is the brush, I the sampler, C the stamp, V back to select.

## Copying, deleting, hiding

Ctrl+C, Ctrl+X and Ctrl+V copy, cut and paste parts as LDraw lines; Ctrl+D holds copies under the pointer; Ctrl+Shift+D duplicates in place. Delete removes the selection. H hides it, Alt+H hides everything else, Shift+H shows all; K is the hide tool. The right-click menu holds these and more.

## Related

[[User-Manual]] · [[Manual-Shortcuts]] · [[Connections-and-Snapping]]
