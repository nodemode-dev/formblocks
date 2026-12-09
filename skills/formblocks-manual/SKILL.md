---
name: formblocks-manual
description: "Use when asked to make a building instruction manual, build instructions, step-by-step booklet, assembly guide or printable instructions for a brick model in FormBlocks, or to build a model alongside such a manual. Plans real numbered steps a builder can follow, a parts callout for every step with counts, part numbers, colour names and part pictures, sub-assembly callouts for submodels with a times-N count, rotate-the-model callouts, a full bill of materials, and page layout to a printable HTML and PDF booklet, then checks it by rebuilding the model from the manual alone. Drives the running app through its MCP tools or ./formblocks cli (step.list, step.goto, parts.list with scope this_step, picture.steps, submodel.enter, views.save). Not for placing parts in general (formblocks-driving) or for changing FormBlocks' source code (formblocks-harness)."
license: Apache-2.0
metadata:
  product: FormBlocks
  pack-version: "0.9.0"
  audience: operating agent
---

# Instruction manuals in FormBlocks

A real instruction booklet is a contract with the builder: every step shows exactly what to add, the parts box above it lists exactly those parts with their counts and colours, the counts of every box add up to the bill of materials at the back, and someone with only the booklet and the bag of parts ends with the model. FormBlocks already keeps everything a booklet is made from: building steps per submodel, a parts list that can be scoped to the step shown, pictures of each step drawn by the window, saved views, and submodels that become sub-assemblies. This pack turns those into a booklet and proves it by building from it.

It sits on top of `formblocks-driving`: the order of calls, the person's approval, finding parts and the picture commands are that pack's. Read its `SKILL.md` core loop first when it is available.

## Route first

| Task | Load |
| --- | --- |
| Starting a manual: what to ask, the pipeline, the ledger, what needs the person's approval | `sub-skills/manual-director/SUB-SKILL.md` |
| Splitting a model into steps a builder can follow: parts per step by age, build order, one idea per step, reordering and naming steps | `sub-skills/step-design/SUB-SKILL.md` |
| The parts box of each step and the bill of materials: counts, numbers, colour names, part pictures, sorting | `sub-skills/parts-callouts/SUB-SKILL.md` |
| The picture of each step: views, fading earlier steps, when the model turns, rotate callouts, picture size | `sub-skills/step-pictures/SUB-SKILL.md` |
| Sub-assemblies: building a submodel in a callout, times-N, attaching it, nested submodels | `sub-skills/submodel-callouts/SUB-SKILL.md` |
| Pages: cover, step pages, callout boxes, page numbers, the bill of materials pages, HTML and PDF | `sub-skills/page-layout/SUB-SKILL.md` |
| Building alongside the manual with the person, or rebuilding the model from it to prove it | `sub-skills/build-along/SUB-SKILL.md` |
| Checking a finished manual before handing it over | `sub-skills/checking-the-manual/SUB-SKILL.md` |

## Core loop

1. `formblocks_status`, then `cmd_library_status`: a manual needs the window open (pictures) and a parts library in use. Only the person can fetch the library.
2. Read the model: `cmd_submodel_list`, then `cmd_step_list` for the main model and for each submodel. A model of one step is not yet a manual; design the steps first (`step-design`).
3. Collect: `scripts/collect_manual.py` walks every step of every submodel, saving a picture and the step's own parts list, plus the bill of materials, into one folder with a `manifest.json` (`references/manifest-format.md`).
4. Compose: `scripts/compose_manual.py` turns the folder into `manual.html`, and into `manual.pdf` when a Chrome or Chromium is found.
5. Check: `sub-skills/checking-the-manual/SUB-SKILL.md`. Read some step pictures back and look at them; a manual nobody looked at is a draft.

Every change to the model (renaming, moving or reordering steps, packing submodels, saving) waits for the person when you are an outside agent. Reading, walking steps, pictures into your own folder and camera moves do not change the model. Restore the step shown and the camera you found when you finish, so the person's window is as they left it.

## Rules that make it a real manual

- A step adds parts; it never moves or removes one placed before. If the model needs a part moved later, the steps are in the wrong order.
- The parts box of a step lists the step's own parts only (`parts.list` with `scope: "this_step"`), with counts like `2x`, the part number and the colour by name. The boxes of all steps add up to the bill of materials, part for part and colour for colour.
- A submodel used N times is built once in a callout marked `xN`, then attached in a step of its parent whose parts box shows the sub-assembly picture and `xN`.
- The camera turns only when it must, and then the page says so with a rotate callout.
- Part numbers and colour names are the library's own; never invent a number or a name. Nothing in the booklet names a brand or another program.

## Scripts

| Script | What it does |
| --- | --- |
| `scripts/collect_manual.py` | Through `./formblocks mcp`: per step of the main model, `step.goto`, `parts.list` (this step, submodel uses as rows), `picture.save`; a cover picture; the bill of materials; and, with the model saved at `--model`, each sub-assembly and (`--callouts`) each part drawn alone in a scratch model. Writes `manifest.json`. Standard library only. |
| `scripts/compose_manual.py` | Writes a printable `manual.html` (A4 or Letter) from the folder with the page styles of `scripts/manual.css`, and a PDF with a local Chrome or Chromium when one is found. Standard library only. |

`evals/evals.json` holds five evaluations of this pack, with what a grader should see. Both scripts refuse to guess: a step with no parts, a count that does not add up or a picture that was not written stops them with a sentence.
