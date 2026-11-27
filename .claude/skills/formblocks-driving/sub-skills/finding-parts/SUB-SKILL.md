---
name: finding-parts
description: Finds the right LDraw part in FormBlocks before placing it, with search words, categories, part numbers, moved parts and the other brick systems to avoid. Use when looking up a brick, plate, tile or slope by size or name, when a part number is refused, or when a search answers the wrong scale.
---

# Finding parts

Every part is a file of the LDraw parts library on the person's computer, named by its number: `3001.dat` is the 2 x 4 brick. The model refers to the number only and never holds the part's shape. A part is placed by the number a search answers, never by a number remembered from elsewhere, because a library update can move or rename a part.

## What a part number is

- The file name without `.dat`: `3001`, `3023b`, `3068b`. Commands take either form, `3001` or `3001.dat`.
- Letters after the digits are part of the number. `3068b` (tile 2 x 2 with groove) and `3068` are different files; a letter often marks a later mould of the same shape.
- Some numbers carry a pattern suffix (`3001p01` and the like): a printed version of the plain part. Printed parts are left out of a search unless `printed` is true.
- A number with no file in the library is refused by `part.place` ("is not in the LDraw parts library in use").

## Searching

`parts.search` (`cmd_parts_search`, or `./formblocks cli parts search WORDS --lines`):

| Parameter | Use |
| --- | --- |
| `text` | Words of the description, a part number, keywords or a category. Word order does not matter; `2x4`, `2 x 4` and `2 by 4` are the same. |
| `category` | Limit to one category, such as `Brick`, `Plate`, `Tile`, `Slope`. |
| `printed` | `true` to include printed and stickered parts. |
| `limit`, `offset` | Paging: `limit` from 1 to 500 (20 when left out). |
| `list` | `favourites`, `recent` or `hidden`: the person's own lists in the parts palette. |

Ranking: an exact part number first, then numbers that start with the text, then parts whose description holds every word, then parts that match only by keyword or category; shorter descriptions first within a rank. So `brick 2 x 4` answers `3001` first and `plate 2 x 4` answers `3020` first.

Good search words name the shape and the size: `brick 1 x 2`, `plate 2 x 6`, `slope 45 2 x 2`, `slope 45 2 x 1`, `door frame`, `window 1 x 2 x 2`. Read the descriptions of the first hits rather than taking the first blindly: shorter descriptions rank first, so `tile 2 x 2` answers `Tile 2 x 2 Corner` before the plain tile, which `tile 2 x 2 with groove` finds (`3068b`). When nothing fits, use fewer words, or the library's own word for the shape: a roof is built from `slope` parts, and `roof` answers other things.

`parts.show` (`cmd_parts_show`) answers one part's description, category, keywords, author, licence and library update.

## Moved parts

A part the library has renumbered is kept as a stub whose description starts with `~Moved to`. Search answers it with `moved_to` and the new part's description, and `parts.show` answers `follows`:

```
./formblocks cli run parts.search text=3023 limit=2
-> 3023  "~Moved to 3023b"  moved_to 3023b  (Plate 1 x 2)
-> 3023b "Plate 1 x 2"
```

Place the number the move points to (`3023b`). A model that already names the old number keeps it and still draws and seats through the move.

## Other systems and scales

The library also holds parts of other brick systems at other scales, and a search for `brick 2 x 4` lists some of them among its first hits. Their descriptions start with a system word such as `Duplo`, `Quatro`, `Modulex`, `Primo` or `Scala`. Their studs do not mate with ordinary studs, so they never seat on ordinary bricks. Skip them unless the person asked for that system.

## Before placing an unfamiliar part

Run `part.connectors` with the number. It answers the studs and anti-studs FormBlocks finds, the body box, the footprint (`x0`, `x1`, `z0`, `z1`) and the bottom plane, in the part's own axes. That tells you where the origin is and how far the part reaches, which `references/coordinates-and-units.md` turns into a position. A part with no connectors at all (a sticker, a minifigure piece) never seats; it can only be put at an exact position.

## No library

`parts.search` and `part.place` both fail when no library is in use. Read `library.status` and follow `sub-skills/parts-library/SUB-SKILL.md`: the fetch is the person's to start, never yours.
