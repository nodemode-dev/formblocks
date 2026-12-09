---
name: manual-director
description: "Runs a FormBlocks instruction manual from the first question to the delivered booklet: intake, the pipeline order, the ledger, and what needs the person's approval. Use when starting a manual, when the request is broad (make instructions for this), or when unsure which phase comes next."
---

# Manual director

## Intake: settle these before touching the model

Ask only what the request and the model leave open, in one message, and take a sensible default for the rest:

| Question | Default when not said |
| --- | --- |
| Which model: the open one, or a file to open | the open model |
| Who builds it: young children, older children, adults | older children (6 to 12), see `step-design` |
| Page size | A4 outside North America, Letter inside it, landscape; say which you took |
| Output | HTML and PDF in a folder the person names, or a scratch folder you say |
| May the steps be changed | ask; never reorder or re-split a person's steps without a yes |
| Part pictures in the parts boxes | yes, which means the scratch-model round trip of `parts-callouts` and a saved model |

## The pipeline

1. Survey. `formblocks_status`, `cmd_library_status`, `cmd_model_info`, `cmd_plan_get`, `cmd_bin_list`, `cmd_submodel_list`, `cmd_step_list` for every submodel. Note the step shown, the camera (`cmd_camera_get`) and the submodel being edited, to put back at the end. An empty model starts with `planning-session` and `parts-bin`, then is built before any manual.
2. Steps. If the model has one step, or steps that break the rules of `step-design`, propose a step plan to the person (step number, what it adds, part count) and apply it only after a yes. Name steps that start a new section (`step.rename`): names become section headings.
3. Sub-assemblies. Decide which submodels are callouts (`submodel-callouts`); propose packing a repeated group into a submodel only with a yes.
4. Cameras. For each step whose new parts would be hidden from the corner view, keep a camera with the step (`step.camera_set`, `step-pictures`); the turn callouts follow from them.
5. Parts. `bin.list`; when the bin is empty or `short` or `outside` has rows, propose `bin.fill` (`parts-bin`) so the pick list matches the model.
6. Save. Save the model (`model.save` or `model.save_as` to a `.fblk`) so the collection works from a known state and the part pictures can return to it.
7. Collect. `scripts/collect_manual.py --out FOLDER` (add `--callouts --model PATH.fblk` for part pictures, `--views SUBMODEL:STEP=VIEW` or `--turns SUBMODEL:STEP=TURN` to override a step).
8. Compose. `scripts/compose_manual.py FOLDER --paper a4` (`--portrait` for portrait pages).
9. Check. `checking-the-manual`, then `build-along` in its rebuild form when the person wants proof.
10. Restore and report. Put back the step shown and the camera, then report the files, the page count, the step count, the part total and anything not done.

## The ledger

Keep it in your notes and report it at the end, with numbers, not adjectives:

- steps per submodel, and parts per step (smallest, largest)
- bill of materials: rows and total parts
- sum of the parts boxes, which must equal that total
- pictures written, and how many you read back and looked at
- pages written, paper size, PDF written or not and why
- every change made to the model, each with the person's approval

## Approval

As an outside agent, every change to the model asks the person in the window: step changes, step cameras, the plan and the parts bin, packing, `model.new` and `model.open` for part pictures, saving. Tell the person before the first one what is coming and why. A declined change is not retried; work around it (for example, skip part pictures) and say so.
