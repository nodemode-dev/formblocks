# The window in short

The full walk through is `docs/MANUAL.md` in the repository. This page is the map: what the window has, where to find it, and the keys that matter most. Everything here was seen working in the running window.

## Where things are

- **Left:** the parts palette. Type to search; `brick 2 x 4` puts 3001 first.
- **Middle:** the 3D view, the step strip under it, and the status bar at the bottom with the switches **Snap**, the grid step, the **angle step**, **Overlap** and **Nested**.
- **Right:** three sections that fold to their headers. **Colours** at the top; the tabs **Model**, **Steps**, **Parts** and **Info** in the middle, which take whatever height the others leave; **Details** at the bottom. Drag a divider to change a height, double-click it to put it back, click a header to fold a section, and use Reset Right Column in Search Commands (Ctrl+K) to go back to the first layout. Heights and folds are kept from one start to the next.

## Tools, hiding and menus

- **Menu bar (since 0.20.0):** File, Edit, View, Select, Model, Step, Window and Help, each listing its commands in groups with their keys. Alt goes to the bar, F10 opens the first menu, Alt with a menu's first letter opens it (Alt+H stays with the hide command), and letters typed in an open menu jump to a row. Search Commands (Ctrl+K) finds any command, the window's and the engine's. On macOS in the desktop app the menus are in the system menu bar; on Linux and Windows FormBlocks draws its own titlebar with the menus and window buttons.
- **Tabs and Home (since 0.21.0):** a tab per open model (Ctrl+T, up to 24), each with its own undo; the house button or Ctrl+Shift+H opens Home with recent models, starters and examples. The arrow on Home's side panel hides and shows it; drag the panel's edge to resize it.
- **Top bar:** beside the file buttons sits a row of tool buttons: Stamp (C), Brush (B), Sampler (I), Move Handles (M), Pivot Tool (J), Hide Tool (K) and Next Pick Mode (Q). Below 1152 pixels wide the row folds into one Tools button with the same list.
- **Hide tool:** press K, then click parts or drag a box to hide what it touches; K, V or Esc stops. **Show all (n)** at the viewport's top right brings them all back. A `.fblk` file keeps what is hidden; `.ldr` and `.mpd` do not.
- **Right-click menu:** a right click without a drag opens actions for the part (copy, cut, paste here, duplicate, delete, hide, hide others, select attached, select same part and colour, take its colour, details) or, over empty space, for the view. Shift+F10 or the menu key opens it from the keyboard.
- **View menu:** the small button at the viewport's bottom right lists the corner and six preset views, fit, perspective or orthographic, your saved views with **Save this view**, and the snap, overlap and fade switches. Saved views are written in the `.fblk` file.
- **Keys:** Preferences, Keys, changes any command's key; a key already in use asks Swap or Cancel. On a Mac the window writes Cmd and Option.
- **Details:** type a turn in degrees about X, Y or Z, or choose a colour, each one undo step. **Recent** in the palette keeps a pinned part at the top.

## Turning parts

Select parts and a pivot dial shows: one ring about the up axis. Drag along it to turn in angle steps, Shift for whole degrees, Esc to put the parts back. Press **A** for the next angle step (90, 45, 22.5, 15, 5 or 1 degrees), **J** for the pivot tool with three rings and a click to set the pivot, and hold Alt with **R**, **T** or **Y** to turn by the angle step. With the pivot tool on (**J**), type a number of degrees into the box at the foot of the view and press Enter to turn by exactly that (a minus sign turns the other way). A turn never leaves a part under the ground. A hinge half turns about its hinge.

## Clips and hinges

A clip seats on a bar and slides along it in grid steps; two hinge halves of one family seat on one pivot line once the half is turned the right way round. The manual's "Clips, bars and hinges" lists the five hinge families and what is not built yet (ball joints, hinge limits, a pin that holds its angle).

## Pins and axles

A pin seats in the round hole of a beam, and a beam over an upright pin takes the hole's line; an axle goes through a pin hole or a cross-shaped hole such as a bush's. Turn the part first, since snapping never turns a part. A beam on a pin turns about the pin. The manual's "Pins and axles" says more.

## Overlaps and nested pairs

The overlap check compares the parts' real shapes: parts overlap when they cut more than 1 LDU into each other. A part resting in a hollow it fits, such as a rim in its tyre, is a nested pair: never a block, counted apart, and listed only when **Nested** is on. **Show Overlaps** in the Model menu selects the parts of every overlap and says the count in the status bar.

## The Info tab

The model's name, description, author and licence (editable, each change one undo step), its counts and size, its file, and the parts the library lacks.

## Later additions

Build Tools (Shift+B), Play Build (Shift+P), Make Building Manual (Ctrl+Shift+M) with its manual layout, the Realistic Viewport, Render Image, the Floor, Grid, Limits and Absolute or Relative switches in the status bar, Mirror Copy and Favourite folders came after the walk above; the manual pages ([[User-Manual]]) cover them.
