---
name: animation-types
description: Makes animation types of the person's own for FormBlocks with anim.type_save, by copying a kind or type and changing its recipe (order, grouping, pace, where parts come from, spin, size, see-through, easing), and lists or deletes them with anim.types and anim.type_delete. Use when no ready-made type fits, when asked for parts that fly in from the left, spin, tumble, bounce, fade or arrive by colour or layer in a certain way, or to change how an existing animation type moves.
---

# Animation types of the person's own

A type says how parts arrive; an animation (`sub-skills/animations/SUB-SKILL.md`) says which parts, when, and where the camera is. Types are kept on this computer for every model, and an animation carries a copy of the ones it uses, so it plays anywhere.

## See what exists first

`anim.types` answers `kinds` (the 15 of Play Build, each with the recipe nearest to it), `types` (11 more built in, and the person's own) and `normal`, a plain recipe with every field. The 11: Snowfall, Magnet, Domino, Curtain, Whirl, Float in, Fold down, Shuffle, Wave, Blueprint, Assembly line. One of them is often what the person means.

## Copy and change

Start from the nearest one and give only what differs:

```bash
./formblocks cli run anim.type_save copy_of=rain name="Slow rain" 'recipe={"each":2,"from":{"up":500}}'
```

The answer's `clip_type` (`custom:slow-rain-...`) or the name goes into a clip's `type`. To change it later, send the same call with `{"type": {"id": "..."}}` and the new `recipe` fields.

## The recipe

| Field | Values | What it does |
| --- | --- | --- |
| `order` | `build`, `bottom-up`, `top-down`, `inside-out`, `outside-in`, `left-right`, `front-back`, `colour`, `random` | Who comes first |
| `group` | `part`, `step`, `layer`, `colour` | What arrives together |
| `each` | seconds | How long one part or group takes |
| `overlap` | 0 to 0.95 | How much of that the next one overlaps |
| `pause` | seconds | Between groups |
| `from` | `across`, `up`, `toward` in LDU; `space` `view` or `model` | Where a part comes from. A brick is 24 LDU high, a stud 20 wide |
| `outward`, `scatter` | LDU | Away from the middle; a random spread |
| `spiral` | turns | Round the model on the way in |
| `spin`, `tip` | degrees | The part's own turn and tilt, undone as it lands |
| `size`, `opacity` | 1 is its own | What it starts with; 0 grows or fades in from nothing |
| `ease` | `linear`, `in`, `out`, `in-out`, `bounce`, `spring`, `back` | How it lands |
| `edges` | `part`, `accent` | Lit edges while it moves |
| `dim` | 0 to 1 | How far earlier groups fade |
| `ghost` | true, false | Faint outlines of parts still to come |

Words to fields: "from the left" is `from.across` negative; "tumbling" is `spin` 360 with `tip` 90; "gently" is `ease` `out` with a longer `each`; "all at once per step" is `group` `step`; "appears out of nothing" is `opacity` 0 or `size` 0.

## Rules

- `anim.type_save` and `anim.type_delete` are of kind `setting`: no undo step, and an outside agent waits for the person. Built-in types cannot be changed or deleted; copy them.
- A clip's `length` brings parts closer together rather than making each move faster; `each` decides how fast one part moves.
- Look before calling it done: save an animation with the type as its one clip, then `play.frame` at 0.3 and 0.6. Parts far outside the picture mean `from`, `outward` or `scatter` is too large for this model.
