---
name: model-information
description: Reads and changes a FormBlocks model's own information, its name, description, author, licence, counts, size, file facts and missing parts, with model.info, model.set_info and submodel.rename, the facts the window shows in its Info tab. Use when asked what a model is, how big it is, how many parts, colours or steps it has, which parts the library lacks, who made it, what licence line it carries, or to set its title, author, licence or name.
---

# Model information

The window's Info tab (the fourth tab of the right column) shows these facts and lets the person edit four of them. The engine counts every value; an agent reads and writes the same ones.

## Reading: model.info

`model.info` (`cmd_model_info`, read) answers:

| Key | What it holds |
| --- | --- |
| `name`, `title`, `author`, `licence` | The main model's `Name:` line, its description (the title line an LDraw file starts with), its author, and the licence line, empty when none. |
| `path`, `kind`, `builtWith`, `library` | The file it came from or was saved to, its kind (`fblk`, `ldr`, `mpd`), the library update it was last saved with (`null` for an LDraw file that did not come from FormBlocks), and the update in use. |
| `counts` | `placements`, `parts` (through every use of a submodel), `differentParts`, `colours`, `pairs` (part and colour rows), `submodels`, `steps` of the main model, `missing` (parts the library lacks) and `overlaps` (as `overlap.check` counts them, nested pairs left out). |
| `size` | `ldu`, `studs`, `bricks`, `plates`, `mm` and the `box`; an LDU is 0.4 mm. |
| `missingParts` | Each part the library lacks: `part`, `file` and `count`. |
| `licences` | The licence lines `model.set_info` accepts. |
| `partsList`, `csv` | The parts list rows and its CSV text. Pass `table` false to leave them out; the answer is large on a big model. |

On the library's sample car, `model.info` with `table` false answered 61 placements, 26 different parts, 7 colours, 32 rows, 8 steps, 0 overlaps and a size of 4.5 by 10.8 studs and 5.17 bricks high, which a hand count of the file matched.

## Changing it

| Command | Parameters | What it changes |
| --- | --- | --- |
| `model.set_info` | `title`, `author`, `licence` | The description, the author and the licence line. Any of them may be left out. `licence` is empty or one of the lines in `licences`; another is refused with the list. |
| `submodel.rename` | `name`, `new_name` | The main model's name when `name` is it, and every use of it. `.ldr` is added when `new_name` has no extension. |

Each is a change command: one undo step labelled "Change model information" or "Rename ...", approved by the person when it comes from outside the window. A model that was never saved keeps its changes only in memory until `model.save_as`.

## Habits

- Read `counts` and `missingParts` before telling the person a build is complete; a part in `missingParts` is drawn as a marked box and counted in the parts list as "Not in this library".
- `overlaps` here is the same as `count` in `overlap.check`; for the pairs themselves call `overlap.check`.
- Set the licence line only when the person says which; it describes the model, never the parts, which keep their own licences.
- The window shows a changed value in place at once, because the tab is rewritten from the engine's answer.
