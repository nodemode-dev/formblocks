---
name: materials
description: Puts surface materials (oak, brick, marble, copper, denim, moss and about 3,000 more) on parts of a FormBlocks model or on the floor with material.list, material.put, material.clear and scene.set floor. Use when asked to make a part look like wood, stone, metal, cloth, glass or another material, for a wooden or tiled floor, to change how large a pattern is, or when a material looks blurred, is refused or is missing from an exported file.
---

# Materials

A material takes the place of plain plastic on a placement. The part keeps its colour code underneath, and the parts list, a building manual and other LDraw programs go by that code. So use a material for a look, and `part.recolour` when the piece itself should be another colour.

## Find one

`material.list` without parameters answers the 24 shelves with their counts. With `words` it searches names, the line about each and the shelves; every word has to be there, so begin with one:

```bash
./formblocks cli run material.list words="oak"
./formblocks cli run material.list shelf="Metal" words="copper" limit=20
```

Each row has its `id` (such as `form/basket_parquet_oak`), `about`, `shelf` and its average `colour`. Never guess an id: one that is not there is refused.

## Put it on

`material.put` with `ids` and `material`, one undo step for all of them:

| Parameter | Meaning | At first |
| --- | --- | --- |
| `material` | The id. Left out, the parts keep theirs and only the numbers change | |
| `size` | How far one tile of the pattern reaches, in LDU. A stud is 20 | 80 |
| `tint` | How much of the part's own colour is mixed in, 0 to 100 | 0 |
| `depth` | How deep the relief looks, 0 to 300 | 100 |

- Planks and bricks look right when one tile is about as large as the part or smaller; for a wall of many parts, 160 to 320 reads better than 80.
- Printed faces keep their print. A see-through part is solid while it wears a material.
- On a use of a submodel it reaches the parts inside that have none of their own.
- `material.clear` with `ids` gives the plain colour back.

## Lay it as a floor

`scene.set` with `floor` as a material id and `floor_size` in LDU; `none` takes the floor away. `plain` and `checker` are floors of one or two colours. See `sub-skills/lights-and-scene/SUB-SKILL.md`.

## What the person sees

At once, the material's small picture, which is soft from close by; a few seconds later the sharp one with its relief, the first time a material is used on this computer. `picture.save` and `picture.render` wait for it. No download is needed. FormMaterials, opened with Make Your Own in the Materials panel, is for recipes and presets of the person's own; only the person can download it, you cannot.

`.fblk`, `.ldr` and `.mpd` keep the ids. `.glb` carries the sharp picture and relief once a window has shown the material and the average colour where not; `.obj` always the average colour; `.stl` nothing. A building manual shows materials on its pages and the own colours in the parts box; `layout.picture.materials` `false` in `manual.look_set` shows the own colours everywhere.

After putting materials on, save one picture (`picture.save`) and look at the pattern's size before going on.
