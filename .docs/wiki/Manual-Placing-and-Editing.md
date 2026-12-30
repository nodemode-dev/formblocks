# Manual: Placing and Editing

How to put bricks together, move them, and change them. The full text with every case is in `docs/MANUAL.md`.

## Placing a part

1. Click a part in **Parts**. A see-through copy of it follows the pointer, and a line at the top of the view says what to do next.
2. Click where it should go. It joins the step shown.
3. Another copy waits under the pointer, so you can place the next one. Esc or a right click stops.

Press **R** to turn it before you click, **T** to tip it. By finger, tap the part, then tap the place.

You can also drag a part from the palette into the view. To place only one at a time, turn off **Another copy waits after a drop** in Preferences, General.

## The bar for what is selected

Click a part and a bar appears at the top of the view with what you do most: **Colour**, **Turn**, **Tip**, **Up**, **Down**, **Duplicate**, **Join**, **Hide**, **Group** and **Delete**. **More** has everything else.

## Where it seats

With **Snap** on (S, or the status bar), a part jumps onto studs, or onto the grid of the ground. Small violet marks show where it joins. It can lie across a gap too.

These also snap together: clips on bars, the two halves of a hinge, pins in holes, axles through axle holes, turntables, and balls in sockets.

**A part will not snap?** Turn it first. Snapping never turns a part for you, it only straightens one that is almost upright.

**Two parts are hard to bring together?** Use the join tool: press **L**, click a connection on one part, then the one to join it to. Left and Right choose the way round. The click joins them.

## Moving a part

| To move it | Do this |
|---|---|
| Freely | Drag it. Hold Alt to drag a copy |
| Along one line | Press **M**, then drag an arrow |
| One step at a time | The arrow keys |
| Up or down | Shift+Up, Shift+Down, or **Up** and **Down** in the bar |
| By the smallest step | Hold Alt with the arrow keys: 1 LDU |
| To an exact place | Type X, Y or Z in **Details** and press Enter |

LDU is the small unit of LDraw: a stud is 20 LDU wide, a plate 8 LDU high and a brick 24.

**How far Up and Down go** is your choice: Preferences, **General**, **Nudge Up and Nudge Down move by**.

| Choice | Moves |
|---|---|
| **The grid step** | As the grid below says. This is the first choice |
| **One plate** | 8 LDU |
| **10 LDU, half a stud** | 10 LDU. Leaves parts between plate heights |
| **One brick** | 24 LDU |

## Turning a part

- **R** turns it a quarter turn, **T** tips it, **Y** rolls it. Shift turns the other way.
- A green ring shows round what you selected. Drag the ring to turn it. **J**, the turn tool, shows three rings, one for each direction.
- For finer turns, press **Angle** in the status bar and choose 90, 45, 22.5, 15, 5 or 1 degrees. The ring uses that step, and so does Alt with R, T or Y.
- For an exact angle, press **J**, type the number and press Enter.

**To turn a part round another point:**

1. Select the part and press **N** (**Pivot** in the rail).
2. Click a stud or any point on a part, or drag the dot or one of its arrows. Only the point moves, never the part.
3. Press N again, then turn the part. It remembers the point.

**Reset Pivot** (Shift+J) puts the point back in the middle.

## The grid

Press **Grid** in the status bar, or **G** for the next step.

| Step | Across | Up |
|---|---|---|
| **Stud** | One stud, 20 LDU | One plate, 8 LDU |
| **Plate** | Half a stud, 10 LDU | One plate, 8 LDU |
| **Quarter** | A quarter of a stud, 5 LDU | Half a plate, 4 LDU |
| **Fine** | 1 LDU | 1 LDU |
| **Free** | No steps | No steps |

## Building rules

**Building rules** in the status bar says what parts may do. Each rule has a sentence beside it.

| Rule | When it is on |
|---|---|
| **Overlap Check** (O) | Parts cannot be put inside each other. Off at first |
| **Overlap Marks** | Parts that cut into each other get an outline |
| **Floor** | The ground stops parts from going below it |
| **Ball Socket Limits** | A ball joint turns only as far as a real one |
| **Move Along the Part** (Shift+M) | Move and turn along the part itself, not along the model |
| **Ground Grid** | The grid shows on the ground |
| **Report Nested Pairs** | **Show Overlaps** also counts parts that belong inside others |

**Reset building rules** puts snap, grid, angle and all of these back.

## Build many parts at once

Press **Shift+B**, or **Build tools** in the rail. You see every copy before you press **Build**.

- **Repeat:** a row, a grid or a ring of what you selected.
- **Stack:** copies on top of each other.
- **Chain:** copies joined one to the next, for stairs and hinge chains.
- **Wall:** a brick wall as long and high as you like, staggered or stacked.
- **Check:** finds parts that float and are joined to nothing.

**Mirror Copy** in the **Edit** menu copies the selection as in a mirror.

## Selecting

| To select | Do this |
|---|---|
| One part | Click it |
| Several | Shift+click each, or drag a box from an empty place |
| Everything | Ctrl+A |
| All of one colour or kind | **Select** menu, or hold **Select** in the rail and choose what a click selects |
| Nothing | Esc |

A box drawn to the right takes parts that are wholly inside; one drawn to the left takes every part it touches.

**You keep choosing the wrong part, behind or in front?** Freeze it:

1. Select the parts that are in the way and press **U** (**Freeze Selection**). They turn an icy blue and stay in view.
2. Clicks and boxes now go past them. Other parts still stand on them and join them.
3. Press **Shift+U**, or **Unfreeze All** at the top of the view, when you are done. For one part, right-click it and choose **Unfreeze This Part**.

## Closing a linkage

Build the arms on their pins and hinges first. Then press **Alt+L** (**Align Hinges**), click a connector at the loose end and the connector it should meet. The joints between them turn until the two meet. Left and Right show the other ways it can fold.

## Hoses, ropes, bands, belts and chains

Press **Alt+F** or **Flexible Parts** in the tool rail.

- **A hose, axle, string or rope:** select the two parts it should join, or nothing, and press its name. Drag its points in the view. An end let go over a pin hole or a stud joins there. A click on the line adds a point.
- **A rubber band, belt, chain or tread:** select the wheels in the order the loop goes round them, then press its name. A chain needs a link: type its part number. It always gets a whole number of links, and the rest hangs as **Slack**.
- **A part along a curve:** type its number and press **Repeat a Part**.

Select one later and the same points and settings come back. A flexible part does not follow when you move the parts it joins: move its points too.

## Copying, colouring, deleting, hiding

- **Copy:** Ctrl+D holds copies under the pointer. Ctrl+Shift+D makes them on the spot. Ctrl+C and Ctrl+V work too, also between models.
- **Colour:** click a colour in **Colours** and the selected parts take it. **Paint** (B) colours parts you click.
- **Delete:** the Delete key.
- **Hide:** H hides what is selected, Shift+H shows everything again. Alt+H hides everything else.
- **Undo:** Ctrl+Z takes back any change.

## Related

[[User-Manual]] · [[Manual-Shortcuts]] · [[Manual-Workspace]] · [[Connections-and-Snapping]] (for developers)
