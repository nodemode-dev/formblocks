---
name: parts-list
description: Reads and saves the parts list of a FormBlocks model with parts.list and parts.list_save, one row per LDraw part and colour with its count. Use when asked how many bricks a model needs, for a bill of materials, a shopping or inventory list, a CSV or spreadsheet of parts, parts missing from the library, or to select every placement of one part and colour.
---

# The parts list

`parts.list` (read) counts what a model needs: one row per part and colour, with the part's description, the colour's name and the count. `parts.list_save` (file) writes the same rows to a CSV or tab separated file. The window's Parts tab, beside Model and Steps in the right column, shows the same list from the same command, so what you read is what the person sees.

## Reading it

`cmd_parts_list`, or `./formblocks cli run parts.list`:

| Parameter | Values | Left out |
| --- | --- | --- |
| `scope` | `model` the whole model; `submodel` the submodel being edited; `step` that submodel up to the step shown; `this_step` the step shown alone | `model` |
| `submodels` | `expand` counts a submodel's parts once for each use; `row` counts each use of a submodel as one row of its own | `expand` |
| `group` | `part` sorts by part number, `colour` by colour | `part` |
| `sort` | `number`, `description`, `colour` or `count`: the column the rows follow, as the Parts tab's headings do. Colours go by their name (Black, Blue, Light Grey), ties by part number in natural order and then colour number, and parts the library lacks come first | `number` |
| `reverse` | `true` turns the order round | false |
| `text` | `true` adds `text`, the list as tab separated lines with a header row | false |

Any other value is refused with one sentence naming the choices ("scope is one of model, submodel, step, this_step.").

The answer:

```json
{"scope": "model", "submodels": "expand", "submodel": "t.ldr", "step": null,
 "selectable": true, "libraryReady": true, "count": 3, "pairs": 3, "missing": 1, "revision": 9,
 "rows": [{"key": "zz999|4|part", "number": "zz999", "description": "", "missing": true, "colour": 4, "colourName": "Red", "count": 1, "ids": ["p3"]},
          {"key": "3023b|15|part", "number": "3023b", "description": "Plate 1 x 2", "movedFrom": ["3023"], "missing": false, "colour": 15, "colourName": "White", "count": 1, "ids": ["p2"]}]}
```

- `count` is the number of parts, `pairs` the number of rows, `missing` how many parts the library does not have.
- Each row: `key` (stable while the model is open: number, colour and `part` or `use`), `part` and `number` (the LDraw part number), `description`, `movedFrom`, `missing`, `printed`, `submodel` (true for a row that is a use of a submodel, with `submodels: row`), `colour` (the LDraw colour number), `colourName`, `colourValue`, `count` and `ids`.
- Rows of parts missing from the library come first, whatever `group` says, with an empty description. Say so to the person: the model names a part their library does not have.
- A part the library has renumbered is counted under the number it moved to; `movedFrom` lists the numbers the model wrote. So `3023` in a file is counted as `3023b`.
- Hidden parts are counted like any other. A printed part is its own row, apart from the plain part.

## Selecting a row's parts

`ids` are the placements of the counted submodel that hold the row's parts: the parts themselves, or the uses of submodels that contain them. They can go to `select.set` only when `selectable` is true, which means the counted submodel is the one being edited. With a submodel entered and `scope: model`, `selectable` is false, and `select.set` with those ids is refused ("ids: p1 is not in Top.ldr, the submodel being edited."): use `scope: submodel`, or `submodel.leave` first. Hidden placements cannot be selected either (`sub-skills/selection/SUB-SKILL.md`).

## Saving it

`cmd_parts_list_save`, or `./formblocks cli run parts.list_save path=...`:

| Parameter | Use |
| --- | --- |
| `path` | Required. A full path ending in `.csv`, `.tsv` or `.txt`; any other ending is refused ("path must end in .csv, .tsv or .txt, not .xls."). |
| `separator` | `comma` or `tab`; from the ending when left out (`.tsv` is tab, `.csv` and `.txt` comma). |
| `scope`, `group`, `submodels` | As for `parts.list`. |

The file is UTF-8 with a byte order mark and CR LF line ends: a header row `Part,Description,Colour,Colour name,Count`, then one row per part and colour with the LDraw part number, description, LDraw colour number, colour name and count. A cell starting with `=`, `+`, `-` or `@` is written after an apostrophe, so a spreadsheet takes it as text. LDraw numbers only: there is no column in any other catalogue's numbers. The answer gives `written`, `separator`, `rows`, `count` and `bytes`. `parts.list_save` takes the same `scope`, `group`, `sort`, `reverse` and `submodels` as `parts.list` and writes the rows in the order `parts.list` returns them, which is also the order of the Parts tab and of its copied text.

It is a file command: from outside the window it waits for the person like a save (`sub-skills/working-with-the-person/SUB-SKILL.md`), and a path outside the folders `formblocks_folders` lists, or one that exists already, is refused before anything is asked. A model with no file yet has no folder of its own, so its list goes into the agent folder. Say where you will write before you call it. On the command line a relative path is read from the folder the command was run in.

## Without opening the model

`./formblocks cli parts list MODEL [--csv OUT] [--tab] [--by-colour]` reads a model file and prints its rows, or writes them, without opening it in the engine. It is the older reading: a moved part keeps the number the file wrote and its row says `movedTo`, and its CSV has no byte order mark. Use `parts.list` on the open model when the counts must match the Parts tab.

## Habits

- Answer "how many bricks" from `count`, and "how many kinds" from `pairs`, of `scope: model` with `submodels: expand`: that is what building the whole model needs.
- For one building step's parts, `step.goto` the step, then `scope: this_step` (`sub-skills/step-walking/SUB-SKILL.md`).
- `text: true` gives a block the person can paste into a spreadsheet without a file, and needs no approval.
- Read `revision`; when it has moved since, read the list again before acting on `ids`.
