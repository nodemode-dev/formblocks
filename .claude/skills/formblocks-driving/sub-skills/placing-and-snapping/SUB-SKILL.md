---
name: placing-and-snapping
description: Places parts in FormBlocks and seats them stud to anti-stud, on another part or on the ground, with part.place, part.fit and the on parameter. Use when putting a brick down, stacking one part on another, working out a position, reading seated and joined in an answer, or when a placement is refused or lands somewhere unexpected.
---

# Placing and snapping

Read `references/coordinates-and-units.md` first if positions in LDU with -Y up are new to you.

## Studs and anti-studs

- A stud is the round knob on top of a part, 4 LDU high, on a 20 LDU grid.
- An anti-stud is a place on a part's underside that takes one stud: the gaps between the walls and tubes of a brick, or the inside of a tube.
- A part is seated when its anti-studs sit on another part's studs (or its studs in another part's anti-studs). Seating is how real bricks hold together, so a model built of seated parts is one that could be built.
- FormBlocks finds these connectors from each part's own geometry; `part.connectors` lists them for any part. Studs and anti-studs are the ordinary joins; clips on bars and hinge halves seat too (`sub-skills/clips-and-hinges/SUB-SKILL.md`). Pins and axles seat in holes (`sub-skills/pins-and-axles/SUB-SKILL.md`); ball joints do not seat yet.

## The ground

The ground is the plane Y = 0 and acts as an endless plate: it offers a stud at every point (10 + 20i, 0, 10 + 20k). A part with anti-studs underneath, set down on the ground with snapping on, seats on that lattice, so parts placed side by side line up stud for stud.

## Three ways to say where

| How | Call | When |
| --- | --- | --- |
| A position | `part.place {part, colour, position}` | You know the place: walls, rows, anything planned on the stud grid. |
| On a placement | `part.place {part, colour, on: "p12"}` | Stack on one part without working out numbers; it takes the free studs nearest that part's middle first. |
| A trial | `part.fit` with the same `part`, `rotation`, and `position` or `on` | See where it would go and what it would join, changing nothing. |

`part.place` also takes `rotation` (the nine numbers; none when left out), `step` (the step to put it in; one past the last starts a new step), `submodel` (where it goes; the one being edited when left out) and `snap` (for this call only).

## What snapping does with a position

With snapping on (the person's setting, on at the first start; `snap: true` forces it for one call):

1. FormBlocks looks for free studs and anti-studs of other parts, and of the ground, within 15 LDU of where your part's connectors would be.
2. Among the possible seats it takes the one that joins the most connector pairs, then the one nearest your position, then a fixed order, so the same call always gives the same seat.
3. A seat that would leave a stud standing under a wall of your part (half a stud off the grid, say) is refused, as real bricks would not go there.
4. With no seat in reach, the part goes to the nearest grid step instead (20 LDU across and 8 up at the Stud step, the first setting) and is not seated.

With snapping off (`snap: false`), the part goes exactly to the position, seated or not.

Snapping never turns a part round. To seat crosswise, give the turned `rotation`. Since 0.13.0 it does square up a part that is a little off: when a `rotation` within 12 degrees of upright seats nothing as given, the engine stands it upright (keeping its turn about y), and squares it to the model's axes if that is needed, and the answer's `rotation` is the squared one. A 1 x 1 brick tipped 8 degrees about x over a stud answered `seated` true with the identity rotation; tipped 20 degrees it did not seat. To bring a part onto a chosen connector whatever its turn, use `part.join` (`sub-skills/joining-parts/SUB-SKILL.md`).

Snapping, the grid step and the overlap check are the person's settings: `snap.set` (`on`), `grid.step` (`stud`, `plate` or `fine`) and `overlap.set` (`on`) change them for every later placement, in the window too. `snap.toggle`, `overlap.toggle`, `grid.next` and `grid.prev` (since 0.13.0, a step back) flip or step the same settings from the engine's own state, which is what the window's keys use, so two quick presses end where they began; prefer the `set` forms, which say the end state. Pass `snap` on one call instead, and change a setting only when the person asks.

A fourth way to say where is a pointer ray, as the window drops the ghost: `part.place_at_ray`, in the scene's axes. It also rests a part on what lies under its whole footprint, so a plate dropped over an open gap lies across the parts either side. `sub-skills/moving-parts/SUB-SKILL.md` covers it.

## Reading the answer

The result of a `part.place`, trimmed:

```json
{"placement": {"id": "p3", "part": "3001.dat", "colour": 4, "position": [40.0, -48.0, 0.0], "step": 1},
 "seated": true,
 "joined": [{"held": 0, "placement": "p1", "connector": 13}, {"held": 2, "placement": "p2", "connector": 11}],
 "marks": [[10.0, -24.0, -10.0], [50.0, -24.0, -10.0]]}
```

- `placement.id` is the id to use from now on. Keep it.
- `placement.position` is where it really went, which may differ from what you sent.
- `seated` true means it joined at least one pair. `joined` lists the pairs: which of your part's connectors (`held`) met which placement's connector, or a `ground` lattice point.
- A brick bridging two bricks below shows pairs with both, which is what you want in a wall.

Check `seated` on every place. `seated: false` with the overlap check off means the part may be floating or inside another part: undo it (`formblocks_undo`) and fix the position, unless a loose part is what you meant.

## When a placement is refused

| Refusal | Cause |
| --- | --- |
| "is not in the LDraw parts library in use" | Wrong number. Search first (`sub-skills/finding-parts/SUB-SKILL.md`). |
| "give a position, a placement to seat on (on), or a pointer ray" | Neither `position` nor `on` was given. |
| "would overlap ... with the overlap check on" | The person turned the overlap check on and the place is taken. |
| "has no free connector that ... can seat on" | Every stud of the `on` target is taken. |
| "is hidden, and hidden parts offer no connectors" | Show the target first, or give a position. |
| "must stay within 1000000 LDU of the origin" | A sign or unit slip. |

The full list is `references/error-codes.md`.

## The overlap check

The overlap check is the person's switch, off at the first start. With it on, `part.place` refuses a place where the part's real shape would cut more than 1 LDU into another part's (a part resting in a hollow it fits is not refused, and a nested pair never is); with it off, parts may share space without a word. Either way `overlap.check` reports overlaps on demand (`sub-skills/checking-a-model/SUB-SKILL.md`). The switch, like snapping and the grid step, is the person's setting: ask before you change it, and prefer `overlap.check` after placing, which changes nothing.

## Habits that save undo steps

- Plan positions on the stud grid before placing: odd-length parts centre on 10 plus a multiple of 20, even-length parts on a multiple of 20.
- Try a doubtful place with `part.fit` first.
- Place lower parts before upper ones: a part seats only on what is already there.
- Use `on` for quick stacking, a position for anything that must line up.
