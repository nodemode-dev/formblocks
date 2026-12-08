---
name: submodel-callouts
description: Turns FormBlocks submodels into sub-assembly callouts in an instruction manual, built in their own numbered steps inside a callout box with a times-N count, then attached in a step of the parent, including nested submodels. Use for wheels, doors, figures or any group built off the model and attached whole, for repeated groups, or when a manual's counts double-count a submodel.
---

# Sub-assembly callouts

A submodel is a group the builder makes on the side and then attaches whole. In the booklet it appears in two places: a callout box with its own small numbered steps, and the parent step that attaches it.

## Which submodels are callouts

- A submodel with at least two parts and a clear name (a wheel, a door, a lamp post). One part is not a sub-assembly; unpack it into the parent's step (`submodel.dissolve`, with the person's yes).
- A submodel used N times is built once and marked `xN`: "build this N times". The builder needs N times the parts; the callout's parts boxes show the parts for one, and the `xN` says to multiply.
- A submodel used in several different parent steps is still built in one callout, placed before the first step that uses it, marked with the total N.

## Collecting a callout

A submodel entered in place is drawn with the rest of the model faded around it, which is wrong for a callout, and the engine has no command to draw a submodel alone. So callouts are drawn in a scratch model:

1. Save the person's model as `.fblk` (`model.save` or `model.save_as`).
2. `model.new`, `model.save_as` to `parts-scratch.fblk` in the manual's folder (so pictures there do not ask the person each time), `model.insert` the saved model, and `part.delete` the use of its main model that the insert placed.
3. For each submodel with uses: `part.place` one use of it at `[0, 0, 0]` with colour 16, `submodel.enter` with its `name`, then for each of its steps `step.goto`, `parts.list` with `scope: "this_step"` and `submodels: "row"`, and `picture.save` with that `step` at half the size of the main steps; `submodel.leave`; one more `picture.save` with `step: "all"` and `fade: false` as the finished sub-assembly; `part.delete` the use.
4. `model.open` the saved model with `discard: true`.

`scripts/collect_manual.py --model PATH.fblk` does exactly this. A submodel inside a submodel is drawn the same way and becomes a callout placed before the callout that uses it.

## In the parent's step

The parts box of the attaching step shows the sub-assembly as one row: its finished picture and `{uses in this step}x`, because `parts.list` with `submodels: "row"` lists a use as one row with `submodel: true`. Its parts are already in the callout's boxes; do not count them again.

## Nesting

Keep callouts at most two deep on a page. A third level reads better as its own page section before the callout that needs it. The composer lays out a callout's steps in a grid of up to six per box and continues on the next page when longer.
