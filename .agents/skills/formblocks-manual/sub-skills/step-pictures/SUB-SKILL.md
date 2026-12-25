---
name: step-pictures
description: Draws the picture of every instruction step of a FormBlocks model so a builder sees exactly what was added, with picture.save in full colour, a camera kept per step (step.camera_set, view step), earlier parts that hide a join drawn see-through (step.covering, picture see), and rotate callouts worked out from camera changes. Use for step images, choosing a camera for a step, new parts hidden behind old ones, or when the manual must show the model turned over.
---

# Step pictures

A step picture shows the model up to that step, every part in its real colour, so the builder can match the picture to the bricks in front of them. FormBlocks draws it in the open window (`picture.save`), so the window must be open.

## The default

`picture.save` per step with `step` set to the step's number, `view: "step"` when the step has its own camera and `"corner"` otherwise, `background: "white"`, `ground: false`, `fade: false`, and the same `width` and `height` for every step (1200 by 900 suits a page; `scale: 2` for print). Never change the size between steps: the model should not jump on the page.

Full colour is the default because a faded model hides colours the builder must check; the new parts are already marked by the parts box above the picture. `fade: true` (the collector's `--fade`) dims earlier steps for a person who wants that look.

## A camera per step

`step.camera_set` keeps a camera with a step (in the window: frame the view, then Shift+C). `step.goto` then shows the step from it, and `picture.save` with `view: "step"` draws from it. Give a step its own camera when the corner view hides the new parts: parts at the back, on the right, underneath or inside. `step.camera_clear` removes it. A camera is a change to the model (one undo step), so it asks the person. Read the picture back and check that every part of the step's parts box can be seen. In the app's own manual a step can also have a view that belongs to the manual only (`manual.step_view`, `styled-manual`), which leaves the camera of the step alone.

## See-through joins

When an earlier part stands between the camera and where a new part joins, the builder cannot see the join. `step.covering` with the step number answers those earlier placements (from the step's camera, or the corner view); pass them as `see` to `picture.save` and they are drawn see-through, the rest solid. The collector does this for every step unless `--no-see`. A step where `see` is long usually wants a better camera instead.

## Rotate callouts

When the view changes between two steps, the builder must turn the model too. The collector compares each step's camera direction with the step before and writes `turn` on the step: `quarter-left` or `quarter-right` for a turn of more than 45 degrees, `half` beyond 135, `over` when the camera goes from above to below. `--turns SUBMODEL:STEP=TURN` overrides it, and the composer draws a rotate arrow before that step's picture. Avoid flipping back and forth: group the steps that need the other side and give them one camera.

## Checking a picture

Read the PNG back and look at it before trusting it: every new part visible and not hidden behind an earlier one, nothing cut off at the edge, the colours right, no part floating. A picture shows what counts cannot (a part on the wrong side), and the counts show what a picture hides (a part inside another).

## Sizes and files

Name step pictures `{submodel}-step-{nn}.png` with two digits, in one folder per manual. White backgrounds print cleanly; `transparent` suits a coloured page design. Keep each under 2048 pixels on its longest side unless the person wants poster prints.
