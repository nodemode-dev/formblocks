---
name: colours
description: Chooses and changes colours in FormBlocks by LDraw colour code, from the library's own colour table. Use when the person names a colour, when placing or recolouring parts, when a colour code is refused, or when deciding what colour 16 does inside a submodel.
---

# Colours

FormBlocks offers exactly the colours of the library's colour definitions file and adds none of its own. Every command takes a colour as its LDraw code, a whole number: `colour: 4` is red. Names are for finding a code, not for passing to a command.

## Finding a code

`colours.list` (`cmd_colours_list`, or `./formblocks cli colours WORDS`):

| Parameter | Use |
| --- | --- |
| `text` | Name words in any order: `dark blue`, `bluish grey`, `trans clear`. |
| `group` | One finish: `solid`, `transparent`, `chrome`, `pearl`, `metallic`, `rubber` or `material`. |
| `hue` | One hue family, written as the answer writes it: `reds`, `oranges`, `yellows`, `greens`, `blues`, `purples`, `pinks`, `browns`, `greys`. |

Each answer row has `code`, `label` (the name with spaces), `value` (the hex colour), `edge`, `alpha` (below 255 for transparent colours), `group` and `hue`. Pick by `label`, pass the `code`.

Codes that come up most, checked against the library's table:

| Code | Name | Code | Name |
| --- | --- | --- | --- |
| 0 | Black | 19 | Tan |
| 1 | Blue | 25 | Orange |
| 2 | Green | 28 | Dark Tan |
| 4 | Red | 70 | Reddish Brown |
| 14 | Yellow | 71 | Light Bluish Grey |
| 15 | White | 72 | Dark Bluish Grey |
| 320 | Dark Red | 47 | Trans Clear |

Read the table again when in doubt; a library update can add colours, and the person's library may be a different update from the one these were read from.

## The two special codes

- 16 is "the colour of whatever uses it". A part inside a submodel drawn in 16 takes the colour of each use of that submodel. Do not give 16 to a part of the main model: it has nothing to inherit from.
- 24 is the edge colour of the part's own colour. It is never offered as a swatch and has no use for a placement.

## Colouring parts

- `part.place` takes `colour` and it is required: the part is placed in it.
- `part.recolour` with `ids` and `colour` recolours placements as one undo step. Parts already in that colour are left alone; if every part already has it, nothing changes.
- Recolouring a use of a submodel in colour 16 passes the new colour to the parts inside that are in 16; parts with their own colour keep it.
- `select.by_colour` selects every visible placement in a colour, then `part.recolour` without `ids` acts on that selection.
- `colours.used` (read) lists the colours the model uses, most used first, each with `code`, `name`, `value`, `count` and `known` (false for a code the library does not define): the quickest way to check a build's colours.
- `colours.favourite` (view) with `colour` stars a colour in the person's palette (Starred); `on` true or false sets it, and left out it turns the star the other way. It answered `{colour: 4, on: true, favourite_colours: [4]}` and, run again, `on` false and an empty list. `colours.list` rows carry `favourite`, true for a starred colour. It is the person's setting and changes no part.
- `colours.current` (view) chooses the colour the person's next part from the palette gets. It is the person's setting and recolours nothing; an agent passes `colour` on each `part.place` instead and leaves it alone.

## Choosing colours for a build

- One colour per role reads well: walls in one colour, roof in another, plates and trims in a grey.
- Transparent colours (`group` `transparent`) suit windows and lights; chrome, pearl and metallic suit trims.
- Ask the person when they name a colour that matches several codes (there are many greys and blues). Show the labels, not just the codes.

## Edge cases

- A model opened from a file may use a code the library does not define. It keeps that number and saves it unchanged; it is drawn in a neutral grey.
- A negative code is refused ("colour must be a colour code from 0").
