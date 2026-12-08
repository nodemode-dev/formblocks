---
name: parts-callouts
description: Builds the parts box of each instruction step and the bill of materials of a FormBlocks model from parts.list, with counts, part numbers, library descriptions, colour names and part pictures, and proves the boxes add up. Use for a step's parts list, the parts needed per step, an inventory or bill of materials page, part pictures for a manual, or counts that do not match.
---

# Parts callouts and the bill of materials

## A step's parts box

1. `cmd_step_goto` with `index` k (in the submodel being edited).
2. `cmd_parts_list` with `scope: "this_step"` and `submodels: "row"`. Each row has `number`, `description`, `colour`, `colourName`, `colourValue`, `count`, `missing` and `submodel` (true for a use of a submodel, which is drawn as the sub-assembly's picture with `xN`, see `submodel-callouts`).
3. The box shows, per row: the part's picture, then `{count}x`. Below the box or on hover in HTML: the number and the colour name. Order rows as the engine gives them unless the person asks otherwise; a common choice for young builders is large parts first, which is `sort: "count"` reversed.

`scope: "this_step"` counts the step shown alone. `scope: "step"` counts steps 1 to the one shown, which is the cumulative list, not a parts box.

## The bill of materials

`cmd_parts_list` with `scope: "model"` (and the default `submodels: "expand"`, so a submodel used three times counts its parts three times) gives one row per part and colour for the whole model. It goes on the last pages, grouped by colour (`group: "colour"`) or sorted by number, each row with the picture, the count, the number, the description and the colour name. `parts.list_save` writes the same table as CSV for the person's own inventory tools.

## The sums must agree

For every part and colour: the sum of its counts over every parts box of the main model, plus each submodel's boxes times that submodel's number of uses in the model, equals its count in the bill of materials. `scripts/compose_manual.py` checks this from the manifest and stops with the first row that differs. A difference means a part in no step, a step counted twice, or a submodel use counted both as a row and as its parts.

## Part pictures

The engine draws only the open model, so a picture of one part needs a model holding just that part. Do it on a saved model only, and tell the person first, because it opens a new model and opens theirs again:

1. Save the model (`model.save`, or `model.save_as` to a `.fblk`) and note the path.
2. `model.new`, then `model.save_as` to `parts-scratch.fblk` in the manual's folder. A picture written outside the open model's folder asks the person every time, and a new model has no folder, so without this save every part would ask; with it, only the save asks once. Then, for each part and colour of the bill of materials: `part.place` at `[0, 0, 0]` with that colour, `picture.save` with `view: "corner"`, `width` and `height` 240, `background: "white"`, `ground: false`, then `part.delete`.
3. `model.open` the saved path.

`scripts/collect_manual.py --callouts --model PATH` does exactly this and names the pictures `part-{number}-{colour}.png`. Without part pictures the boxes show a colour swatch from `colourValue` and the number; say so in the report.

## Traps

- A part missing from the library (`missing: true`) has no picture and maybe no description. List it first and mark it; never guess what it is.
- A moved part number is counted under the number it moved to, so a model saved with an old number shows the new one. That is right for a builder today.
- Colour 16 inside a submodel takes the colour of its use; the parts list already resolves it. Never print "Main Colour".
