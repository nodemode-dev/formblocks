---
name: checking-the-manual
description: "Checks a finished FormBlocks instruction manual before it is handed over, with numbers and by looking at the pages: step numbering, parts per step, counts against the bill of materials, every new part visible, sub-assembly multipliers, pictures read back, and the person's window restored. Use before delivering a manual, when a count looks wrong, or when asked whether instructions are right."
---

# Checking the manual

Run every check and report each with a number or a yes or no. A failed check is fixed in the model or the manifest and the manual is collected or composed again; never fix a count by editing the HTML.

| Check | How | Pass |
| --- | --- | --- |
| Steps run on | `manifest.json`: per submodel, step numbers | 1 to n, no gap, no repeat |
| No empty step | each step's `parts` | at least one row |
| Step size | rows and counts against `step-design`'s limits for the age band | within the limit, or the reason written down |
| Counts add up | `compose_manual.py` stops when they do not | it wrote the manual |
| The model is complete | the bill of materials against `parts.list` `scope: "model"` of the saved model | equal row for row |
| New parts visible | read back at least the first, the last and every step with a saved view or a rotate callout, and one in four of the rest | every part of the box can be seen in its picture |
| Nothing floats | for each step, the parts of the step joined to what is under them (`seated` when placed, or `part.fit` of the part as it is) | no part rests on air when its step is shown |
| Sub-assemblies | every submodel with uses has a callout with `xN` equal to its uses | yes |
| Pages | open the PDF or HTML and look at a step page and the bill of materials | nothing overlaps or is cut off |
| Window restored | `step.list` `shown` and `camera.get` against what you noted at the start | as the person left them |

For a manual in the app's own styles there is no manifest. Check these instead, and the rest of the table as it stands:

| Check | How | Pass |
| --- | --- | --- |
| Every step has a page | `outline` of `manual.preview` against `manual.layout` | each manual step once |
| Every part is in | `parts` in `manual.make`'s answer against `parts.list` `scope: "model"` `count` | equal |
| Nothing left out by the layout | with a manual layout, `auto_steps` against the number of `steps` in `manual.layout` | equal, or you merged steps on purpose |
| Details and notes | read back every page that has one | the ring is on the right part, the words are right, nothing covers a new part |
| FormDesign | `formdesign.warnings` of the answer | empty, or passed on to the person |

Then report: files written, pages, steps per submodel, part total, the pictures you looked at, the checks that failed and what you did, and anything left for the person (a step that needs their judgement, part pictures skipped because they declined the tab for them).
