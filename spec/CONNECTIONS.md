# Connections in FormBlocks

FormBlocks' own model of where parts connect and how a dragged part seats on another. The LDraw library describes shapes only and records nothing about connections, so every rule here is our own design, derived from the geometry of official library files and from the LDraw specifications summarised in `spec/LDRAW.md`. No other program's connection data, format or documentation was read or used. Statements taken from LDraw documents or measured in a library file carry a source key in square brackets, listed under "Sources" at the foot; everything without a key is our own design.

Version 0.1.0. Written for Phase 5 of the development plan. The code lives in `backend/app/connect/`.

## Scope of this pass

- Two connector kinds: `stud` and `anti_stud`. Pins, axles, clips, bars, hinges, ball joints and flexible parts are later kinds, added as modules without changing the service (see "Adding a kind").
- Snapping while a part is dragged, a grid when nothing snaps, an overrides file for parts the derivation gets wrong, and a coarse collision check that can be switched off.
- All coordinates are LDraw coordinates in LDU, with -Y up [LDRAW]. The conversion to the window's scene happens only in the engine's render output [LDRAW]; nothing in this document is in scene coordinates.

## Terms

- Part: a file in the library's `parts` folder that a model places [LDRAW].
- Placement: one part in a model, with its colour and its 4 by 4 transform `P` from part coordinates to model coordinates.
- Part coordinates: the part file's own axes. For a part with studs the origin is centred on the topmost stud group, the studs point up (-y) and the bottom of the studs is at y = 0 [LIB].
- Footprint: the rectangle the part covers on its underside, in x and z.
- Bottom plane: the plane y = `yb` through the part's lowest geometry, where `yb` is the greatest y of any vertex (because +y is down).

## What a connector is

A connector is one place on a part where another part can attach, in the part's own coordinates:

```json
{
  "kind": "stud",
  "position": [30, 0, 10],
  "axis": [0, -1, 0],
  "ref": null,
  "length": 0,
  "source": "stud.dat"
}
```

| Field | Meaning |
| --- | --- |
| `kind` | The registered kind's name, lower case with `_`. This pass registers `stud` and `anti_stud`. |
| `position` | A point on the mating plane, in LDU, part coordinates. |
| `axis` | A unit vector pointing out of the part, the way the connector faces: from a stud's base to its tip; from a receptacle out through its opening. |
| `ref` | A unit vector at right angles to `axis` for kinds whose turn about the axis matters (a cross axle, a clip). `null` for studs and anti-studs, which are round. |
| `length` | The distance along `axis` over which a partner may sit, for kinds that slide (an axle, a bar). 0 for studs and anti-studs. |
| `source` | Where it came from: the primitive file name, `grid`, `tube:<file>` or `override`. Shown when a person inspects a part; never used by the snapping rule. |

Rules:

- Positions are rounded to 0.001 LDU and axes are normalised when a connector is made, so the same part always gives the same numbers.
- A part's connectors are kept in one list sorted by `kind`, then `y`, then `z`, then `x`. Sorting makes the list stable, so two runs and two machines give the same order.
- To get a placed connector in model coordinates: `position_model = P * position` (as a point), `axis_model = normalise(R * axis)` where `R` is the 3 by 3 part of `P`.
- Two connectors mate when their kinds are a registered pair, their model positions are within 0.5 LDU of each other, and their model axes point in opposite directions within 5 degrees (`dot <= -cos 5 degrees`). The tolerances are wide enough for the three-decimal rounding of official files and narrow enough that a neighbouring stud, 20 LDU away, can never qualify.

## The first two kinds

### `stud`

- A round peg of radius 6 and height 4 standing on a surface [LDRAW, PART].
- `position`: the centre of the stud's base circle, which lies in the surface the stud stands on. For `stud.dat` that is its own origin, `(0, 0, 0)`, since its cylinder runs from y = 0 to y = -4 [PART].
- `axis`: from the base to the tip, which is `(0, -1, 0)` in the stud primitive's own axes [PART].
- Mates with: `anti_stud`.

### `anti_stud`

- A place on an underside that takes one stud: the space between walls, tubes and bars where a stud of radius 6 fits, or the inside of a tube of inner radius 6 [LDRAW, PART].
- `position`: the centre of the opening, in the plane the partner's top surface touches when seated, so a seated stud's base and the anti-stud's position are the same point.
- `axis`: out through the opening, `(0, 1, 0)` for an upright part, the opposite of the stud's.
- Mates with: `stud`.

So when a 2 x 4 brick sits squarely on another, each of its anti-studs at y = 24 meets a stud of the lower brick at y = 0 of that brick, and the upper brick's origin is 24 LDU above the lower's: brick height [LDRAW].

### Why not "stud fits stud" by name

The snapping rule never compares file names, colours or part categories. It compares only kinds, positions and axes. That is what lets the same rule seat a plate on a brick, a brick on a plate, a tile on a slope's studs, and later a kind no one has written yet.
