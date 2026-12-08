---
name: step-pictures
description: Draws the picture of every instruction step of a FormBlocks model so a builder sees exactly what was added, with picture.save and picture.steps, faded earlier steps, a view chosen per step, saved views, and rotate callouts when the model must turn. Use for step images, choosing a camera for a step, new parts hidden behind old ones, or when the manual must show the model turned over.
---

# Step pictures

A step picture shows the model up to that step, with the step's own parts clearly new. FormBlocks draws it in the open window (`picture.save`), so the window must be open.

## The default

`picture.save` per step with `step` set to the step's number, `view: "corner"`, `background: "white"`, `ground: false`, `fade: true`, and the same `width` and `height` for every step (1200 by 900 suits a page; `scale: 2` for print). `fade` dims earlier steps so the new parts stand out, which is what the builder looks for. Never change the size between steps: the model should not jump on the page.

`picture.steps` does all steps of the submodel being edited in one call with the same options. Use it when every step takes the same view; use `picture.save` per step when some take another.

## When the corner view hides the new parts

The corner view looks down at the front left corner. Parts added at the back, on the right side, underneath or inside are hidden or ambiguous there. For such a step:

1. Find a view that shows them: a preset (`front`, `back`, `left`, `right`, `top`, `bottom`), or move the camera with `camera.orbit` and `camera.fit`.
2. Save it with `views.save` and a name such as `step 7 back`, then use `saved` with that name in `picture.save` for the step. A saved view is a change to the model (one undo step), so it asks the person; reuse one view for a run of steps.
3. Read the picture back and check that every part of the step's parts box can be seen.

## Rotate callouts

When the view changes between two steps by more than a small orbit, the builder must turn the model too. Mark it in the manifest (`turn` on the step: `half` for turning it round, `over` for turning it upside down, `quarter-left` or `quarter-right`) and the composer draws a rotate arrow before that step's picture. Turn back with another callout when the view returns. Avoid flipping back and forth: group the steps that need the other side.

## Checking a picture

Read the PNG back and look at it before trusting it: every new part visible and not hidden behind an earlier one, nothing cut off at the edge, the colours right, no part floating. A picture shows what counts cannot (a part on the wrong side), and the counts show what a picture hides (a part inside another).

## Sizes and files

Name step pictures `{submodel}-step-{nn}.png` with two digits, in one folder per manual. White backgrounds print cleanly; `transparent` suits a coloured page design. Keep each under 2048 pixels on its longest side unless the person wants poster prints.
