---
name: flexible-parts
description: Makes and reshapes parts that bend in a FormBlocks model with flex.make, flex.set, flex.get and flex.plan. Covers hoses, ribbed hoses, flexible axles, strings, ropes, rubber bands and flat belts round pulleys, crossed belts, chains and treads round sprockets with a whole number of links, slack, a part repeated along a curve, and an outline of one's own. Use when asked for a hose, a cable, a rope, a winch line, a rubber band, a belt drive, a chain drive or a tank tread, or to change how one runs.
---

# Flexible parts

A flexible part is a recipe the engine draws: a path, and what runs along it. You change the recipe with `flex.set`; the shape is made again. Two families:

| Path | Kinds | You give |
| --- | --- | --- |
| A curve through points | `hose`, `ribbed`, `axle`, `string`, `rope`, `outline`, `repeat` | `points`, or `ids` of the parts it runs between |
| A closed loop round wheels | `band`, `belt`, `chain` | `ids` of round parts in the order the loop passes them, or `wheels` |

## A hose or a rope

Points are in LDraw axes (-Y up), LDU, in the submodel being edited:

```bash
./formblocks cli run flex.make kind=hose colour=0 'points=[{"at":[0,-24,0],"pull":[0,-40,0]},{"at":[120,-24,0],"pull":[0,40,0]}]'
```

`pull` is the handle: which way the curve leaves the point, and how strongly. It holds for both sides, so at the last point it points away from where the curve comes from. Leave it out for a point in the middle and the curve finds its own way. `pull_in` gives the arriving side a handle of its own, for a kink.

To make an end leave a hole or a stud properly, read the connector with `part.connectors`: its `position` is the point, its `axis` the direction for `pull`.

- `tension` 0 to 1 straightens. `length` in LDU holds the length: the curve bends more. `hang` true lets it hang like a rope; `string` and `rope` do so by themselves unless a point has a `pull`.
- Sizes: `radius` (4 for a hose, 1.5 for a string), `inner` and `pitch` for the ribs, `lay` for a rope's twist.

## A band, a belt, a chain

```bash
./formblocks cli run flex.make kind=band colour=4 'ids=["p1","p2"]'
./formblocks cli run flex.make kind=chain colour=0 'ids=["p4","p9"]' part=3711a
```

The middle, the axle and the radius come from each part; a gear's radius from its number of teeth. A part that is not round is refused: give `wheels` with `at`, `radius` and, for one the loop passes on its other side, `side` -1, and `axis`. `cross` true makes a figure eight.

A chain answers `count` and `least`. It always closes: `count` above `least` becomes slack, `sag` says which run hangs. Never work out links yourself. If the links look wrong, look at a picture first, then correct `pitch`, `along` (the link's axis that runs along the chain), `up` (the axis that points away from the wheels) or `anchor`.

## Changing one

`flex.get` answers the recipe in the model's axes and the length; with changes given it answers what they would make. `flex.plan` does so for a part not made yet. `flex.set` takes only what changes, but `points` and `wheels` are replaced whole.

## Traps

- It does not follow. When a wheel or an end's part moves, call `flex.set` with `ids` or new `points`.
- Links are ordinary parts in a submodel named after the chain. `flex.set` lays them again and drops changes made inside by hand. `submodel.dissolve` turns the chain into plain parts.
- A smooth shape is a part named `fbflex-...` that FormBlocks made. Never place that name by hand and never look for it in the library; make it with `flex.make`.
- From outside the window an argument over 400 characters is refused, so begin with a few points and let the curve do the rest.
- With the overlap check on, moving a hose into another part is refused as for any part; making one is not checked. Look at a picture.
