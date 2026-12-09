---
name: build-along
description: Builds a FormBlocks model alongside its instruction manual, either guiding the person step by step in the window while they build, or rebuilding the model in a fresh model from the manual alone to prove the manual is complete. Use when asked to build along, walk the person through the instructions, follow a manual, or test that instructions work.
---

# Building alongside a manual

## With the person

The person builds (in the window, or with real parts on the table) and you keep pace.

1. Show where you are: `step.goto` with `index` k draws steps 1 to k, so the window matches the page.
2. Say what the step needs, from its parts box: "Step 4: 2x Plate 1 x 2 in Red (3023), 1x Brick 1 x 2 in Black (3004)". Then say where in one sentence, from the picture: "on the front edge, one stud in from the left".
3. Wait for the person to say they are done. Never move on by yourself.
4. Before a step with a rotate callout, say it first: "Turn the model round so the back faces you."
5. Before a sub-assembly, say how many to build ("Build this wheel 4 times") and walk its own steps the same way, then the step that attaches it.
6. At the end, `step.goto` with `to: "last"`, so the whole model shows.

Use the model's own steps and parts lists; never read a count from memory.

## Rebuilding to prove the manual

A manual is complete when a builder with only the booklet and the bill of materials ends with the model. Test it:

1. Save the person's model (with their yes) and note its parts list: `parts.list` with `scope: "model"`.
2. `model.new`, then for each page of the manual in order, using only `manifest.json` and the pictures (not `model.tree` of the original): place the parts of each parts box where the step picture shows them, in a step of the same number, seating them with `part.place` and `on` or `part.fit`. Read the PNG of each step to decide where parts go.
3. After every step, `picture.save` the rebuild with the same view and compare it with the manual's picture by eye.
4. At the end, `parts.list` with `scope: "model"` of the rebuild must equal the original's, row for row, and `overlap.check` must find nothing.
5. Report each step where the picture left a doubt about a part's place: that step needs another view or a smaller step.
6. Open the person's model again with `model.open`.

The rebuild asks the person at every change when you are an outside agent; tell them first how many changes it will take, or do it only when they ask for the proof.
