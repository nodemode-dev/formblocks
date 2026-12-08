# The manual folder and manifest.json

`scripts/collect_manual.py` writes one folder; `scripts/compose_manual.py` reads it. An agent may also write or correct the manifest by hand (a step's `turn`, a section name) and compose again.

## Files

| File | What |
| --- | --- |
| `manifest.json` | Everything below |
| `{submodel}-step-{nn}.png` | One picture per step of each submodel; `{submodel}` is the submodel's file name without its extension, made safe for a file name |
| `cover.png` | The whole model, nothing faded |
| `{submodel}-done.png` | Each sub-assembly finished, drawn alone, for the parts box of the step that attaches it |
| `part-{number}-{colour}.png` | One picture per part and colour, only with `--callouts` |
| `parts-scratch.fblk` | The scratch model that drew the sub-assemblies and parts alone; safe to delete |
| `manual.html`, `manual.pdf` | Written by the composer |

## manifest.json

```json
{
  "format": "formblocks-manual",
  "version": 1,
  "title": "Red House",
  "author": "",
  "ages": "6-12",
  "main": "house.ldr",
  "total": 212,
  "cover": "cover.png",
  "submodels": {
    "house.ldr": {
      "title": "Red House",
      "uses": 1,
      "picture": null,
      "steps": [
        {
          "number": 1,
          "name": "The base",
          "picture": "house-step-01.png",
          "view": "corner",
          "turn": null,
          "parts": [
            {"part": "3001.dat", "number": "3001", "description": "Brick 2 x 4", "colour": 4, "colourName": "Red", "colourValue": "#B40000", "count": 2, "submodel": false, "missing": false}
          ]
        }
      ]
    }
  },
  "bom": [
    {"part": "3001.dat", "number": "3001", "description": "Brick 2 x 4", "colour": 4, "colourName": "Red", "colourValue": "#B40000", "count": 24, "missing": false}
  ],
  "partPictures": {"3001.dat|4": "part-3001-4.png"}
}
```

- `submodels` holds the main model and every submodel with uses. `uses` is the number of uses in the whole model (1 for the main model).
- A step's `parts` are `parts.list` rows with `scope: "this_step"` and `submodels: "row"`. A row with `submodel: true` is a use of the submodel named in `part`; the composer draws that submodel's callout before the step and shows its last step's picture in the parts box.
- `view` is `corner`, a preset name, or `saved:{name}` for a saved view.
- `turn` is `null`, `quarter-left`, `quarter-right`, `half` or `over`.
- `bom` is `parts.list` with `scope: "model"` and `submodels: "expand"`.
- `partPictures` keys are `{part}|{colour}`.

## The sum rule the composer enforces

For each `{part}|{colour}` of `bom`: the sum, over every submodel S, of the counts in S's non-submodel rows, times the number of times S is built (1 for the main model, and for a submodel the sum over its parents P of the times P is built times the count of S's use rows in P), equals the `bom` count. The first row that differs stops the composer with both numbers.
