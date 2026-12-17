# Manual: Steps, Submodels, Parts and Info

Full text: `docs/MANUAL.md`, "Submodels", "Steps", "The Parts tab and its CSV", "The Info tab" and "Planning a model and gathering its parts".

## Steps

A model is built in steps, like an instruction booklet; every submodel has its own.

- The **step strip** under the view: first, previous, next, last, "Step 2 of 3" and a chip per step. Home, End, comma and full stop do the same.
- New parts go into the step shown. **Ctrl+Enter** adds a step after it.
- **Shift+,** and **Shift+.** move the selected parts a step back or on; **Ctrl+Shift+Enter** moves them to a new step.
- The **Steps** tab lists the steps with their part counts: click to show, double-click (or F2) to name, Delete to remove, drag or Alt+Up and Alt+Down to reorder steps and move parts between them.
- Earlier steps are drawn faded, so the new parts stand out.

## Submodels

A submodel is a group built once and used many times (a wall, a wheel); a change inside shows in every use.

- **Pack** (Ctrl+G, or the Model menu) turns the selection into a submodel; **Unpack** (Ctrl+Shift+G) puts a use's parts back; **Make Independent** copies a use into its own submodel.
- Double-click a use, or press **Enter**, to edit it in place: the rest fades and a path such as "Main model › Base" shows. Esc or a double-click on empty space leaves it.
- The **Model** tab shows the model tree in step order and the list of submodels with their number of uses.

## The Parts tab

The shopping list: every part and colour, with counts.

- Scope: **Whole model**, **This submodel**, **Up to this step**, **This step only**; **Count each submodel as one row** switches how submodels count.
- Sort by **Number**, **Description**, **Colour** or **Count**; click a row to select its placements.
- Parts the library lacks are listed first as **Not in this library**.
- **Copy as text** (tab separated) and **Save as CSV** (columns Part, Description, Colour, Colour name, Count, with LDraw part and colour numbers, UTF-8).

## The Info tab

The model's **Name**, **Description**, **Author** and **Licence** (each change one undo step), its counts (placements, parts in all, different parts, colours, rows, submodels, steps, parts not in the library), its size and its file. **Show Overlaps** (Model menu) selects every overlapping pair and says the count.

## Planning

The palette's **This build** tab is the model's parts bin: parts gathered before building, kept in the `.fblk` file.

## Related

[[User-Manual]] · [[Manual-Manuals-Pictures-and-Play]] · [[Manual-Files]]
