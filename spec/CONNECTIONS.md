# Connections in FormBlocks

FormBlocks' own model of where parts connect and how a dragged part seats on another. The LDraw library describes shapes only and records nothing about connections, so every rule here is our own design, derived from the geometry of official library files and from the LDraw specifications summarised in `spec/LDRAW.md`. No other program's connection data, format or documentation was read or used. Statements taken from LDraw documents or measured in a library file carry a source key in square brackets, listed under "Sources" at the foot; everything without a key is our own design.

Version 0.1.0. Written for Phase 5 of the development plan. The code lives in `backend/app/connect/`. Clips, bars and hinges were added in 0.5.0 (see "Clips and bars", "Hinges" and "Snapping clips and hinges"), pins and axles in 0.6.0 (see "Pins and axles").

## Scope of this pass

- Two connector kinds in 0.1.0: `stud` and `anti_stud`. 0.5.0 adds two modules: the clip module (`clip` and `bar`) and the hinge module (three pairs of hinge halves). 0.6.0 adds the pin module (`pin`, `pin_friction` and `pin_hole`) and the axle module (`axle` and `axle_hole`). 0.13.0 adds the ball module (`ball` and `ball_socket`, "Ball joints"). Flexible parts are later kinds, added as modules without changing the service (see "Adding a kind" and "Left for later").
- Snapping while a part is dragged, a grid when nothing snaps, an overrides file for parts the derivation gets wrong, and the overlap check (the coarse check `spec/NAMES.md` names), which can be switched off.
- All coordinates are LDraw coordinates in LDU, with -Y up [LDRAW]. The conversion to the window's scene happens only in the engine's mesh output [LDRAW]; nothing in this document is in scene coordinates.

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
| `kind` | The registered kind's name, lower case with `_`. 0.1.0 registered `stud` and `anti_stud`; 0.5.0 adds `clip`, `bar` and the six hinge halves. |
| `position` | A point on the mating plane, in LDU, part coordinates. For a clip, a bar or a hinge half, a point on the line it turns or slides about (see "Clips and bars" and "Hinges"). |
| `axis` | A unit vector pointing out of the part, the way the connector faces: from a stud's base to its tip; from a receptacle out through its opening. For a clip, a bar or a hinge half it is the direction of a line, and its sign carries no meaning. |
| `ref` | A unit vector at right angles to `axis` for kinds whose turn about the axis matters (a cross axle, a clip). `null` for studs and anti-studs, which are round. |
| `length` | The distance along `axis` over which a partner may sit, for kinds that slide (an axle, a bar). 0 for studs and anti-studs. |
| `source` | Where it came from: the primitive file name, `grid`, `tube:<file>` or `override`. Shown when a person inspects a part; never used by the snapping rule. |

Rules:

- Positions are rounded to 0.001 LDU and axes are normalised when a connector is made, so the same part always gives the same numbers.
- A part's connectors are kept in one list sorted by `kind`, then `y`, then `z`, then `x`. Sorting makes the list stable, so two runs and two machines give the same order.
- To get a placed connector in model coordinates: `position_model = P * position` (as a point), `axis_model = normalise(R * axis)` where `R` is the 3 by 3 part of `P`.
- Two connectors mate when their kinds are a registered pair, their model positions are within 0.5 LDU of each other, and their model axes point in opposite directions within 5 degrees (`dot <= -cos 5 degrees`). The tolerances are wide enough for the three-decimal rounding of official files and narrow enough that a neighbouring stud, 20 LDU away, can never qualify. Clips, bars and hinge halves keep the two tolerances but compare lines, not facings, and a clip meets a bar anywhere along it: see "Snapping clips and hinges".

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

## Deriving studs

### The walk

Studs come from the part's own sub-file tree:

1. Start at the part file with the identity transform `M`.
2. For each type 1 line, compute the child transform `M' = M L` and normalise the referenced name (lower case, `\` read as `/`, then keep only the last path segment, so `48\stud.dat` and `8\stud.dat` count as `stud.dat`) [LDRAW].
3. If the name is in the stud list below, the reference is a stud: record `position = M' (0, 0, 0)` and `axis = normalise(R' (0, -1, 0))`, where `R'` is the 3 by 3 part of `M'`, and do not descend into it.
4. Otherwise descend into the file and continue. The walk goes through sub-parts, primitives, stud groups and other parts alike, because a part may be made of other parts (a moved file such as `3023.dat` is one line pointing to `3023b.dat`) [PART].
5. A stud is kept only if it is unscaled: each column of `R'` has length 1 within 0.01. A stud scaled up or down is a decoration or a different size and would not fit an anti-stud. A mirrored stud (`det R' < 0`) is kept, because a round peg is the same in a mirror.
6. Two studs closer than 0.5 LDU are one stud (a part that draws the same stud twice).

The walk is the same walk the flattener makes [LDRAW], so it runs once per part and its result is cached with the mesh.

### Which primitives count

A stud is a peg of radius 6 and height 4 that stands up from a surface. The list is a list of exact file names, kept as data in the `stud` module, not a pattern, because many files whose names begin with `stud` are underside parts [PRIM, PART].

Counted, each read and found to have a radius 6 outline from y = 0 to y = -4 unless marked [PRIM, PART]:

| Files | Why they count |
| --- | --- |
| `stud.dat`, `studa.dat`, `stud26.dat`, `studp01.dat`, `studel.dat` | Regular solid studs, with or without base edge, logo-free, with a dot, with a contact |
| `stud-logo.dat`, `stud-logo2.dat` to `stud-logo5.dat` | Regular studs with the maker's logo (the first read; the rest by their description) |
| `stud2.dat`, `stud2a.dat`, `stud2-logo.dat` to `stud2-logo5.dat` | Open studs: outer radius 6, so they take an anti-stud the same way (`stud2.dat` read) |
| `stud6.dat`, `stud6a.dat`, `stud9.dat`, `stud10.dat`, `stud13.dat`, `stud15.dat`, `stud17.dat`, `stud17a.dat` | Studs truncated at the side or opened for round and octagonal parts: still radius 6 where they exist, and they hold a part in real use (`stud6.dat`, `stud9.dat`, `stud10.dat`, `stud13.dat`, `stud15.dat`, `stud17.dat` read) |
| `studh.dat`, `studhl.dat`, `studhr.dat` | Studs with a small hole at the edge: radius 6 (`studh.dat` read) |

Stud groups (`stug-*.dat`, `stug2-*.dat` and the like) are not in the list: they are lists of the files above and the walk reaches those [PART].

Not counted, with the reason:

| Files | Why not |
| --- | --- |
| `stud3.dat`, `stud3a.dat` | A solid bar of radius 4 on the underside of 1 x N parts; it holds studs, it is not one [PART] |
| `stud4.dat` and every `stud4*`, `*-*stud4*`, `stud16*`, `stud18a.dat`, `stud21a.dat`, `stud22a.dat` | Underside tubes; anti-stud sources, see below [PRIM, PART] |
| `studx.dat`, `stud12.dat`, `stud23.dat`, `stud23d.dat` | Cross-shaped and square underside receptacles [PRIM, PART] |
| `stud2s.dat`, `stud2s2.dat`, `stud2s2e.dat` | Sliced and extension pieces of open tubes, 1 LDU tall, not studs [PART] |
| `ridge*.dat`, `filstud*.dat` | Ribs and fillers inside cavities [PRIM, PART] |
| `stud5.dat`, `stud24.dat`, `stud20.dat`, `stud7*.dat`, `stud8*.dat`, `stud11.dat`, `stud27*.dat`, `stud28*.dat`, `stud14.dat`, `stud25.dat`, `primotop.dat`, `primobot.dat`, `mstud*.dat`, `zstud.dat` | Studs of other systems and scales; they do not fit a regular anti-stud. Each may become its own kind later [PRIM] |
| `stud19.dat`, `studline.dat` | In the library but not in the Primitives Reference, and not read; left out until someone reads them [LDRAW] |
| Any name not in the counted list | Unknown files are never guessed to be studs |

### Where it will be wrong

- A stud drawn without a stud primitive (raw triangles) is not found. The overrides file adds it.
- A stud that is present in the geometry but blocked in real use (hidden inside the part, or under another feature) is still found. The overrides file removes it.
- Studs on parts that are not meant to take an anti-stud there, such as the studs on some decorated or printed elements, are found as ordinary studs. That errs on the side of snapping.

## Deriving anti-studs

Anti-studs come from two rules whose results are joined, with any two closer than 0.5 LDU counted once.

### Rule T: tube primitives

During the same walk, a reference to an underside tube is a receptacle at the tube's free end, because the tube's inner radius, 6, is a stud's radius [LDRAW, PART].

- Counted, read: `stud4.dat`, `stud4a.dat`, `stud4o.dat`, `stud16.dat`. Counted by their reference descriptions as ring underside studs of the same size: `stud4od.dat`, `stud4oda.dat`, `stud4h.dat`, `stud4s.dat`, `stud4s2.dat`, the eleven fillet tubes of the 2026-10 library (`stud4f1n.dat`, `stud4f1s.dat`, `stud4f1w.dat`, `stud4f2n.dat`, `stud4f2s.dat`, `stud4f2w.dat`, `stud4f3n.dat`, `stud4f3s.dat`, `stud4f4n.dat`, `stud4f4s.dat`, `stud4f5n.dat`, named from the primitive folder's file names and first lines only; the list is exact, so a fillet tube added by a later release counts only once it is added here and to the kind's data file), `stud16a.dat`, `stud16od.dat`, `stud21a.dat`, `stud22a.dat` [PRIM]. Not counted: fractions of a tube (`1-4stud4.dat` and the like), which cannot hold a stud alone; `stud18a.dat` ("Snap"), `stud23.dat` and `stud23d.dat` (square), until read and placed in a real part; and `stud3.dat` (solid bar).
- In the tube primitive's own axes the tube runs from y = -4 (the closed ring, the end that meets the partner) to y = 0 (the end against the part's ceiling) [PART]. Parts stretch it along y to the depth of the cavity: `s\3001s01.dat` scales it by -5, `s\3039s01.dat` by -3 [PART].
- Record `position = M' (0, -4, 0)` and `axis = normalise(R' (0, -1, 0))`.
- Keep it only if the tube is not scaled across: the first and third columns of `R'` have length 1 within 0.01. The second column may have any length.
- For an upright part (axis within 5 degrees of `(0, 1, 0)`): if the free end lies above the bottom plane by more than 0.5 and at most 4 LDU, move the position down to the bottom plane, since a partner rests on the part's lowest face and its stud, 4 tall, still reaches the tube; if it lies higher than that, drop it.

### Rule G: the open underside as a grid

Bricks and plates are open boxes: walls round the footprint, a ceiling 4 LDU above the bottom on a plate and 20 above on a brick, and studs of a partner enter from below [LDRAW, PART]. The receptacles sit at the centres of the footprint's 20 by 20 cells. The rule, on the flattened part with every triangle in part coordinates:

1. Bottom plane: `yb` = the greatest y of any vertex.
2. Footprint: among vertices with `y >= yb - 8` (the lowest plate height), take the least and greatest x and z: `x0, x1, z0, z1`. Using only the lowest 8 LDU keeps an overhang higher up from widening the footprint.
3. The footprint must be whole cells: `(x1 - x0) / 20` and `(z1 - z0) / 20` each within 0.025 of a whole number `nx`, `nz` (0.5 LDU over a cell). If not, rule G gives nothing for this part.
4. Candidates: `c = (x0 + 10 + 20 i, yb, z0 + 10 + 20 k)` for `i < nx`, `k < nz`.
5. Open: `c` is not inside any triangle that lies in the bottom plane (all three vertices within 0.05 of `yb`), tested in x and z. A covered point is a solid bottom.
6. Clear: five vertical segments, from `y = yb - 0.05` to `y = yb - 3.9`, at `(cx, cz)`, `(cx +- 3, cz)` and `(cx, cz +- 3)`, cross no triangle. 3.9 is a stud's height less a little, so the 4 LDU deep cavity of a plate passes; radius 3 stays clear of holder ridges, which stand about 1 LDU off walls that are 6 from the centre [PART], and of the 16-sided approximation of tubes and bars.
7. Enclosed: four horizontal rays from `(cx, yb - 2, cz)` in +x, -x, +z and -z each hit a triangle of the part. A point in open air outside the part, such as the missing corner of an L-shaped plate, fails because a ray going outward meets nothing.
8. Every candidate that passes 5, 6 and 7 is an anti-stud with `position = c` and `axis = (0, 1, 0)`.

### Rule G on the body the studs belong to

Decided in 0.6.0. A plate that carries a clip, a handle or a hinge finger on its side has that feature in its lowest 8 LDU, so step 2 measures an outline wider than the plate, the outline is not whole cells, and rule G gave nothing: such a plate had no anti-stud and could not seat on studs from above. The receptacles belong to the body the studs stand on, not to the whole outline, so when rule G on the outline gives no anti-stud, it runs once more on the body:

1. The body's studs: the part's `stud` connectors whose axis is within 5 degrees of `(0, -1, 0)`, from the walk, after settling.
2. The body footprint: from the least stud x less 10 to the greatest plus 10, and the same in z. Every one of those studs must lie on a cell centre of it (its offset from the first cell centre within 0.5 LDU of a multiple of 20), and the footprint must lie inside the outline of step 2 grown by 0.5 LDU and differ from it by more than 0.5 LDU on at least one edge (a body as wide as the outline is the outline, already tried); otherwise the body rule gives nothing.
3. The body's bottom plane: the greatest y of the vertices strictly inside the body footprint (more than 0.5 LDU in from each edge). A side feature that reaches lower than the body, as the clip of `6019.dat` does by 2 LDU, does not move it.
4. The body's walls: among the vertices from that plane up 8 LDU and within the body footprint grown by 0.5, the least and greatest x and z must lie within 0.5 LDU of the footprint's edges, so the studs' rectangle is the part's own underside and not a smaller patch of it.
5. Steps 4 to 8 then run on the body footprint and its bottom plane exactly as on an outline. The anti-studs found carry `source` `grid`, as any rule G anti-stud does.

Why the studs: they are the one feature of a plate the derivation already knows to sit on the 20 LDU grid, and the side features never carry them. A part with no upward stud (a tile with a clip) gets nothing from this rule.

What it changes: only parts whose outline rule G found no anti-stud, and of those only parts with upward studs, can gain anti-studs. A part whose outline gives even one rule G anti-stud is never looked at again, so every brick, plate, tile and slope of the worked examples keeps its connectors to the last digit, and so does the brick-on-brick table. The survey of the 2026-10 library in `backend/app/connect/HASHOUT_LOG.md` lists every part that gained or lost.

### Where it will be wrong

- Footprints that are not whole cells (round and curved parts with no square outline, wedges, parts with side lugs in the lowest 8 LDU): rule G on the outline gives nothing. Since 0.6.0 rule G on the body speaks for such a part when it has upward studs whose rectangle is its underside; a part without upward studs (a tile with a clip), or whose studs do not lie on one grid of cells, still gets only rule T. The overrides file fills in.
- A side feature that reaches lower than the body keeps the outline's bottom plane for everything but rule G: the clip of `6019.dat` hangs 2 LDU below its plate, so the blocked-stud test looks at y = 10 and never finds a stud under that plate blocked, and on the ground the plate seats on the lattice with its clip 2 LDU into the ground. With the overlap check on, the solids refuse a seat where the clip cuts into another part.
- Undersides with several levels (a brick with a step cut into its underside, an inverted slope whose bottom is narrower than its top, a bracket): rule G judges only the lowest plane and may miss receptacles in a higher recess.
- Solid-looking bottoms that still take studs through holes smaller than the 3 LDU probe pattern: missed.
- A cavity shallower than 3.9 LDU above a cell (some parts with a thick bottom and short holes): missed.
- Receptacles that exist geometrically but are blocked in real use by a part feature not modelled as geometry: found. The overrides file removes them.
- Rule T places a receptacle in every tube, including tubes in places a stud cannot reach from outside; the "blocked stud" test of the snapping rule and the overrides file are the remedies.
- Both rules assume the underside faces +y, as official parts with studs are modelled [LIB]. A part drawn on its side gets no rule G anti-studs.

## Clips and bars

Added in 0.5.0. A clip is a pair of jaws that close round a rod; a bar is a rod with enough room round it for jaws to close on it. The clip module, `backend/app/connect/kinds/clip.py`, registers both kinds.

### One size of bar

The library's reference describes its clip primitives as made "to hold an 8LDu diameter pole or rod" [PRIM-M], and every clip primitive counted below has a gripping surface of radius 4 [PART-2]. So 0.5.0 knows one size class, 8 LDU across, and the kinds `clip` and `bar` are that class. A rod of another size would be another pair of kinds, never a test inside these two, because the snapping rule compares only kinds.

### `clip`

- `position`: the centre of the grip, on the line a held bar's axis lies on, midway across the jaws' width.
- `axis`: along that line. A clip grips the same either way along it, so the sign of the axis carries no meaning here, unlike a stud's; the module writes the primitive's own direction.
- `ref`: at right angles to `axis`, from the grip's centre out through the opening between the jaws, the way a bar enters.
- `length`: the jaws' width along the axis, 8 LDU for every clip counted.
- Mates with: `bar`.

### `bar`

- `position`: one end of the bar's free length, on its axis.
- `axis`: along the bar, from that end to the other. Again the direction is a line, not a facing.
- `ref`: decided in 0.6.0, the side of the bar its own part is on: a unit vector at right angles to `axis`, from the bar's axis toward the part's material that lies round the free length beyond the jaws (see "Deriving bars", step 5). `null` when nothing of the part lies round it there, as on a Bar 3L, or when what lies there is spread evenly round it. A bar is still round: the ref says where a clip's body may not go, not how the bar is turned.
- `length`: the free length, the stretch of the bar where jaws fit round it, in LDU.
- Mates with: `clip`.

### Deriving clips

The walk claims clip primitives by exact file name, as it claims studs, and does not descend into them. The module's data file, `kinds/clip.json`, gives for each file the grip's centre `c`, its axis `a`, its opening `o` and its width `w` in the primitive's own axes, read by us from the radius 4 cylinder primitives each file references [PART-2]: the centre is the middle of the cylinder's run, the axis is the cylinder's own, and the opening is the middle of the arc the cylinders leave uncovered.

For a claimed reference with accumulated transform `M'` (3 by 3 part `R'`): `position = M' c`, `axis = normalise(R' a)`, `ref = normalise(R' o)`, `length = w`. A clip is kept only when it is unscaled (each column of `R'` has length 1 within 0.01), since a scaled grip no longer holds an 8 LDU bar. Two clips closer than 0.5 LDU are one.

Counted, each file read in the 2026-10 library; the description is the file's first line, and the reference entry is quoted where the reference has one [PRIM-M, PART-2]:

| File | Description | Centre | Axis | Opening | Arc covered |
| --- | --- | --- | --- | --- | --- |
| `clip1.dat` | Vertical Clip for Flags; reference: "a vertical clip designed to hold an 8LDu diameter pole or rod" for flag parts | (0, 0, 0) | (0, 1, 0) | (0, 0, -1) | 180 degrees |
| `clip2.dat` | Vertical Clip for Bricks; reference: the same, for brick parts | (0, 0, -10) | (0, 1, 0) | (0, 0, -1) | 180 |
| `clip3.dat` | Clip Horizontal with Parallel Sides; reference: "a horizontal clip designed to hold an 8LDu diameter pole or rod" | (0, 2, 0) | (1, 0, 0) | (0, 0, -1) | 225 |
| `clip5.dat` | Clip Symmetrical with Rounded Sides | (0, 0, 0) | (0, 1, 0) | (0, 0, -1) | 225 |
| `clip6.dat` | Clip Horizontal with Rounded Sides | (0, 2, 0) | (1, 0, 0) | (0, 0, -1) | 225 |
| `clip7.dat` | Clip for Round Arm 4 LDU (the 4 is the radius) | (0, 0, 0) | (0, 1, 0) | (0, 0, -1) | 225 |
| `clip8.dat` | Top Clip with Rounded Tips and Centre Notch | (0, -6, 0) | (0, 0, 1) | (0, -1, 0) | 180 |
| `clip9.dat` | Clip Vertical (Thin C-Clip) | (0, 0, -10) | (0, 1, 0) | (0, 0, -1) | 225 |
| `clip10.dat` | Clip Vertical (Thin U-Clip) | (0, 0, -10) | (0, 1, 0) | (0, 0, -1) | 225 |
| `clip11.dat` | Top Clip with Rounded Tips | (0, -5.994, 0) | (0, 0, 1) | (0, -1, 0) | 225 |
| `clip12.dat` | Clip without Attachment (Thick C-Clip); reference: a thick C clip "for use with organic shape parts with a clip" | (0, 0, 0) | (0, 1, 0) | (0, 0, -1) | 225 |
| `clip13.dat` | Clip Minimal (Thick C-Clip) | (0, 0, 0) | (0, 1, 0) | (0, 0, -1) | 225 |
| `clip14.dat` | Clip Vertical (Thick U-Clip) with Centre Notch | (0, 0, -10) | (0, 1, 0) | (0, 0, -1) | 180 |
| `clip15.dat` | Clip for Round Arm 4 LDU without Adapter | (0, 0, 0) | (0, 1, 0) | (0, 0, -1) | 225 |
| `clip16.dat` | Vertical Thick Clip for Flags | (0, 0, 0) | (0, 1, 0) | (0, 0, -1) | 225 |

Every one is 8 LDU wide along its axis.

Not counted:

| Files | Why not |
| --- | --- |
| `clip4.dat` | Its first line is "Clip for Roadsign and Click-Hinge". The reference still lists `clip4.dat` as a three-fingered clip for an 8 LDU rod [PRIM-M], but the file in the 2026-10 library has no radius 4 surface: its only cylinders are two of radius 1.5 at x = -5.069 and 5.069 [PART-2]. Left out until it is read against a part that uses it. |
| `handle.dat`, `handle2.dat` | Handles for shields, gripped by a hand, not by a clip. |
| `phandle1.dat`, `phandle2.dat` | "Bar Handle Attachment with Open Side" and "with 2 Open Sides": the join between a handle's bar and its plate, not the bar. |
| `clh*.dat` | Click hinge fingers; see "Hinges". |

### Deriving bars

No primitive marks a bar. Bars are drawn with the library's ordinary cylinders [PRIM-M, PART-2]: `87994.dat`, Bar 3L, is one `4-4cyli.dat` with radius 4 and length 60; the handle of `2540.dat`, Plate 1 x 2 with Handle, is a `4-4cylo.dat` and two `4-4cylc.dat` on one line. So a bar is found from its shape:

1. Candidates. A reference to a whole-circle cylinder, `4-4cyli.dat`, `4-4cylo.dat` or `4-4cylc.dat` (also from `p/48` and `p/8`, which the walk reduces to the same names), whose first and third columns of `R'` have length 4 within 0.05 (radius 4) and whose second column has length at least 1. In its own axes the cylinder has radius 1 and runs from y = 0 to y = 1 [PRIM-M], so its ends are `M' (0, 0, 0)` and `M' (0, 1, 0)`. Part circles are not candidates: a bar is drawn whole round, and a part circle of radius 4 is far more often a fillet, a hole's half or a jaw.
2. Joining. Candidates on one line (axes parallel within 5 degrees, each one's ends within 0.05 LDU of the other's line) whose stretches overlap or meet within 0.5 LDU are one stretch.
3. Free samples. Each stretch is sampled every 1 LDU, starting 0.5 in from its first end. A sample is free when eight probes from it, at right angles to the axis and 45 degrees apart, each running from radius 4.25 to radius 7.75, cross no triangle of the part. 7.75 is just over the outer radius of the thickest jaws read, 7.537 in `clip12.dat` and `clip13.dat` [PART-2]: a free sample is a place where those jaws could close. A hole of radius 4 has material round it, the solid bar under a 1 x N plate stands 2 LDU from the cavity's walls, and a bar's ends run into what holds them; none of these samples is free.
4. Bars. Each run of consecutive free samples whose span is at least 6 LDU is one bar: `position` at the run's first end (its first sample less 0.5), `axis` along the stretch, `length` the run's span (its number of samples, in LDU). 6 is the jaws' width less 1 LDU at each side, so a handle whose free part is a clip's width, measured to the sampling step, still counts.
5. The side, added in 0.6.0. From every sample of the run, the same eight directions are probed again, each from radius 7.75 to radius 12, beyond the thickest jaws. A direction whose probe crosses a triangle of the part at any sample is taken. The bar's `ref` is the sum of the taken directions, normalised; it is `null` when no direction is taken or the sum is shorter than 0.000001. 12 is past the back of the clips read: the neck of `clip3.dat` in `6019.dat` and of `clip2.dat` in `4085c.dat` meets its plate 10 LDU behind the grip's centre, so a clip's body begins within that reach, and a part's material that near the bar is where such a body would be.

A bar's triangles count in the body box; a clip's too.

### Where it will be wrong

- A bar drawn with part circles or raw triangles, a bar scaled unevenly, and a clip drawn without a clip primitive (some recent parts draw their jaws from cylinders): not found. The overrides file adds them.
- Every free radius 4 rod is a bar, including rods not made to be gripped, such as a lever's shaft. That errs on the side of snapping, as studs do.
- Jaws thinner than 7.75 fit a little nearer an end than the free length says; the free length is the stretch where every clip read fits.
- A bar crossing another part's geometry within the same part (a ring round a pole) splits into two bars, which is right, but a ring thinner than the 1 LDU sampling step may be missed.
- A bar's side is one direction. A bar with its part on two opposite sides gets the sum of the two, which is `null` or a weak direction between them, so a clip may then be offered a side where its body meets the part; material more than 12 LDU from the bar's axis is not seen at all. The clip's body is read as lying straight behind its opening; a clip whose neck leaves at an angle, or whose part is far wider than the clip, can still meet the bar's part in a seat this rule allows. The overlap check, when on, is the remedy for both.

## Hinges

Added in 0.5.0. A hinge joint is two halves on one pivot axis: the knuckles (fingers) of one half sit between the knuckles of the other, and the two turn about the axis. Each half is one connector. The two halves of a joint are two different kinds, so a half never seats on a half like itself (two three-finger halves would occupy the same places). The hinge module, `backend/app/connect/kinds/hinge.py`, registers them.

### A hinge half

- `position`: the middle of the half's knuckles, on the pivot axis. Halves made to meet are drawn so that this point is the same on both, so seated halves share it.
- `axis`: along the pivot axis; a line, its sign without meaning.
- `ref`: at right angles to `axis`, from the axis into the half's own part, toward where its knuckles join it. The angle between two seated halves' refs about the axis is how far the hinge is open: 180 degrees when the two parts lie flat on either side.
- `length`: 0.
- Mates with: the other half of its family.

### Three families

The library draws three hinge systems with their own primitives, and their sizes differ, so each is its own pair of kinds and none mates across [PRIM-M, PART-2]:

| Family | Half with fewer knuckles | Half with more knuckles | Size, as read |
| --- | --- | --- | --- |
| Click hinge | `hinge_click_1`: a single finger, `clh1.dat` and the other single-finger files | `hinge_click_2`: a dual finger, drawn as two mirrored half files such as `clh4.dat` | pins of radius 2.25 at the pivot, fingers 12 to 15 LDU from base to tip |
| Plate hinge | `hinge_plate_2`: two fingers, `h1.dat` | `hinge_plate_3`: three fingers, `h2.dat` | round knuckles of radius 4 on a 20 LDU long axis; the reference: "the standard two-fingered hinge" and "three-fingered hinge with a depth of 8LDu - the thickness of a plate" |
| Arm hinge | `hinge_arm_2`: two fingers, `arm1.dat` | `hinge_arm_3`: three fingers, `arm2.dat`, `arm3.dat` | discs of radius 10; the reference: "hinge component of the cylindrical arm with a radius of 10LDu" |
| Brick hinge | `hinge_brick_top` | `hinge_brick_base` | no primitive: the 1 x 2 hinge brick's top and base, `3938.dat` and `3937.dat`, are drawn from cylinders and boxes; the halves come only from the overrides file |
| Swivel plate | `hinge_swivel_top` | `hinge_swivel_base` | no primitive: the 1 x 4 hinge plates that turn flat about a vertical axis, `2430.dat` and `2429.dat`; from the overrides file only |

The last two families have no files in `kinds/hinge.json`, only their kind names, so that override entries can give those parts their halves; they pair and turn like the others.

### Deriving hinge halves

The walk claims hinge primitives by exact file name and does not descend into them. The module's data file, `kinds/hinge.json`, gives for each file its kind, the pivot point `p`, the axis `a` and the ref `r` in the primitive's own axes, read by us from each file [PART-2]: the axis is the one the click pins (`4-4cylc.dat` or `4-4disc.dat` scaled to radius 2.25), the dual finger's click positions (`clh-finger.dat` turned in steps of 22.5 degrees), the plate fingers' round knuckles or the arm's discs are turned about; the point is the middle of the knuckles along it; the ref points to the side where the file's geometry meets its part.

For a claimed reference: `position = M' p`, `axis = normalise(R' a)`, `ref = normalise(R' r)`. A half is kept only when unscaled (each column of `R'` of length 1 within 0.01). The two mirrored files of a dual click finger each give the same point, so they merge into one connector, the first one's axis kept.

| File | Description | Kind | Point | Axis | Ref |
| --- | --- | --- | --- | --- | --- |
| `clh1.dat` | Click Lock Hinge Single Finger for Bricks | `hinge_click_1` | (0, 0, -10) | (1, 0, 0) | (0, 0, 1) |
| `clh2.dat` | Click Lock Hinge Single Finger for Plate Top | `hinge_click_1` | (0, -7, 0) | (1, 0, 0) | (0, 1, 0) |
| `clh3.dat` | Click Lock Hinge Single Finger for Arms Narrow Slot | `hinge_click_1` | (0, 0, -10) | (1, 0, 0) | (0, 0, 1) |
| `clh6.dat` | Click Lock Hinge Single Finger for Plate Ends | `hinge_click_1` | (0, 0, -10) | (1, 0, 0) | (0, 0, 1) |
| `clh6d.dat` | Click Lock Hinge Single Finger for Plate Ends - Opening Downwards | `hinge_click_1` | (0, 0, -10) | (1, 0, 0) | (0, 0, 1) |
| `clh6u.dat` | Click Lock Hinge Single Finger for Plate Ends - Opening Upwards | `hinge_click_1` | (0, 0, -10) | (1, 0, 0) | (0, 0, 1) |
| `clh8.dat` | Click Lock Hinge Single Finger for Crevices and Ledges | `hinge_click_1` | (0, 0, -7) | (1, 0, 0) | (0, 0, 1) |
| `clh9.dat` | Click Lock Hinge Single Finger for Plate Top with Groove | `hinge_click_1` | (0, -7, 0) | (1, 0, 0) | (0, 1, 0) |
| `clh12.dat` | Click Lock Hinge Single Finger Tall | `hinge_click_1` | (0, -7, 0) | (1, 0, 0) | (0, 1, 0) |
| `clh13.dat` | Click Lock Hinge Single Finger for Plate Top with Wide Groove 2L | `hinge_click_1` | (0, -7, 0) | (1, 0, 0) | (0, 1, 0) |
| `clh15.dat` | Click Lock Hinge Single Finger for Arms Wide Slot | `hinge_click_1` | (0, 0, -10) | (1, 0, 0) | (0, 0, 1) |
| `clh4.dat` | Click Lock Hinge Half Dual Finger - 4.5LDU | `hinge_click_2` | (0, 0, 4) | (1, 0, 0) | (0, 0, -1) |
| `clh5.dat` | Click Lock Hinge Half Dual Finger for Arms | `hinge_click_2` | (0, 0, 10) | (1, 0, 0) | (0, 0, -1) |
| `clh7.dat` | Click Lock Hinge Half Dual Finger 3-Position Type 1 | `hinge_click_2` | (0, 0, 4) | (1, 0, 0) | (0, 0, -1) |
| `clh10.dat` | Click Lock Hinge Half Dual Finger 7-Position | `hinge_click_2` | (0, 0, 4) | (1, 0, 0) | (0, 0, -1) |
| `clh11.dat` | Click Lock Hinge Half Dual Finger - Missing Clicks 2 and 4 | `hinge_click_2` | (0, 0, 4) | (1, 0, 0) | (0, 0, -1) |
| `clh14.dat` | Click Lock Hinge Half Dual Finger 7-Position for Arms | `hinge_click_2` | (0, 0, 10) | (1, 0, 0) | (0, 0, -1) |
| `h1.dat` | Hinge Plate 2 Fingers | `hinge_plate_2` | (0, 10, 0) | (0, 0, 1) | (0, -1, 0) |
| `h2.dat` | Hinge Plate 3 Fingers | `hinge_plate_3` | (0, 10, 0) | (0, 0, 1) | (0, -1, 0) |
| `arm1.dat` | Hinge Arm 2 Finger | `hinge_arm_2` | (0, 0, -10) | (0, 1, 0) | (0, 0, 1) |
| `arm2.dat` | Hinge Arm 3 Finger without Ribs with Round Middle Finger | `hinge_arm_3` | (0, 0, -10) | (0, 1, 0) | (0, 0, 1) |
| `arm3.dat` | Hinge Arm 3 Finger without Ribs with Truncated Middle Finger | `hinge_arm_3` | (0, 0, -10) | (0, 1, 0) | (0, 0, 1) |

The half files of a dual click finger carry the library's own note "Requires 2 halves rotated 180 degrees apart on Z-axis" [PRIM-M]: such a turn leaves the point (0, 0, 4) where it is, which is why both halves give one point.

Not counted: `clh2c.dat`, `clh3q.dat`, `clh5s.dat`, `clh6c.dat`, `clh-base.dat` and `clh-finger.dat`, the pieces the counted files are built from (claiming a piece would count the files that use it twice, and `clh-finger.dat` is part of the dual finger, not a single finger); the hinge primitives of the larger scale, `dhinge*.dat`, `ddoorhinge*.dat` and `dtruncdoorhinge*.dat`, which belong to another system of sizes, left for later.

### Where it will be wrong

- Hinges drawn without these primitives (the 1 x 2 hinge brick base and top, `3937.dat` and `3938.dat`, are drawn from cylinders and boxes) are not found. The overrides file adds them, as an entry with a hinge kind.
- The pivot point is the middle of the knuckles, so two halves seat with their middles together. A part whose knuckles are offset along the axis from the partner's by design would need an override.
- Turning limits are not modelled: a hinge turns all the way round, and the overlap check, when on, is what refuses a turn that cuts into another part.

## Worked examples

Each example is worked from the official files fetched on 26 November 2026 [PART]. The numbers were also produced by a throwaway script, outside the repository, that walked the fetched files with the rules above; it agreed with the hand working below.

### Example 1: `3001.dat`, Brick 2 x 4

The tree [PART]:

- `3001.dat` references `s\3001s01.dat` with the identity, and adds two quads for the faces at z = -20 and z = 20.
- `s\3001s01.dat` references `stud4.dat` three times, at (20, 4, 0), (0, 4, 0) and (-20, 4, 0), each with matrix `1 0 0 / 0 -5 0 / 0 0 1`; `box5.dat` inverted with `36 0 0 / 0 -20 0 / 0 0 16` at (0, 24, 0) for the cavity walls; `box3u2p.dat` for the outer end walls; and `stud.dat` eight times with the identity at x = 30, 10, -10, -30 and z = 10, -10, all at y = 0.

Flattened: 700 triangles after quads are split; bounding box x -40 to 40, y -4 to 24, z -20 to 20.

Studs (8). Each `stud.dat` reference is unscaled, so `position` is its offset and `axis` is `(0, -1, 0)`:

| # | position | axis |
| --- | --- | --- |
| 1 | (-30, 0, -10) | (0, -1, 0) |
| 2 | (-10, 0, -10) | (0, -1, 0) |
| 3 | (10, 0, -10) | (0, -1, 0) |
| 4 | (30, 0, -10) | (0, -1, 0) |
| 5 | (-30, 0, 10) | (0, -1, 0) |
| 6 | (-10, 0, 10) | (0, -1, 0) |
| 7 | (10, 0, 10) | (0, -1, 0) |
| 8 | (30, 0, 10) | (0, -1, 0) |

Anti-studs by rule T (3). For the tube at (20, 4, 0): `M' (0, -4, 0) = (20, 4 + (-5)(-4), 0) = (20, 24, 0)`; `R' (0, -1, 0) = (0, 5, 0)`, normalised `(0, 1, 0)`; columns 1 and 3 have length 1, so it is kept; the end is already on the bottom plane, y = 24. Likewise (0, 24, 0) and (-20, 24, 0).

Anti-studs by rule G (8). `yb = 24`. Vertices with y >= 16 span x -40 to 40 and z -20 to 20, so `nx = 80 / 20 = 4` and `nz = 40 / 20 = 2`. Candidates at x = -30, -10, 10, 30 and z = -10, 10, y = 24. None is covered: the faces in the plane y = 24 are the rim between the outline and the cavity (|x| from 36 to 40 or |z| from 16 to 20) and the tube rings (radius 6 to 8 around x = -20, 0, 20, z = 0), and each candidate is at least 6 from the walls and 14.142 from the tube centres. All probes are clear up to y = 20.1, below the ceiling at y = 4; all rays meet a wall.

The part has 8 studs and 11 anti-studs:

| # | anti-stud position | axis | rule |
| --- | --- | --- | --- |
| 1 | (-30, 24, -10) | (0, 1, 0) | G |
| 2 | (-10, 24, -10) | (0, 1, 0) | G |
| 3 | (10, 24, -10) | (0, 1, 0) | G |
| 4 | (30, 24, -10) | (0, 1, 0) | G |
| 5 | (-20, 24, 0) | (0, 1, 0) | T |
| 6 | (0, 24, 0) | (0, 1, 0) | T |
| 7 | (20, 24, 0) | (0, 1, 0) | T |
| 8 | (-30, 24, 10) | (0, 1, 0) | G |
| 9 | (-10, 24, 10) | (0, 1, 0) | G |
| 10 | (10, 24, 10) | (0, 1, 0) | G |
| 11 | (30, 24, 10) | (0, 1, 0) | G |

Checks against the dimensions [LDRAW]: 4 by 2 studs at a 20 pitch inside an 80 by 40 outline; the studs stand on y = 0 and the anti-studs lie on y = 24, one brick height apart; the rule G receptacles sit exactly under the studs, so two of these bricks stacked squarely mate 8 pairs with the upper origin at (0, -24, 0) relative to the lower; the corner stud at (30, 0, 10), radius 6, would reach x = 36 and z = 16, the inside faces of the walls of a brick above.

### Example 2: `3023.dat`, Plate 1 x 2

The tree [PART]:

- `3023.dat` is `0 ~Moved to 3023b`: one reference, identity, to `3023b.dat`. The walk follows it, so a model that still names `3023.dat` gets the same connectors.
- `3023b.dat` references `s\3023bs01.dat` with the identity and adds the front face quad at z = -10.
- `s\3023bs01.dat` references `stud3.dat` at (0, 4, 0) with `1 0 0 / 0 -1 0 / 0 0 1`; `box5.dat` inverted with `16 0 0 / 0 -4 0 / 0 0 6` at (0, 8, 0) for the cavity; `box4t.dat` with `20 0 0 / 0 -8 0 / 0 0 10` at (0, 8, 0) for the outer walls; `stug-1x2.dat` with the identity; and four rim quads at y = 8.
- `stug-1x2.dat` references `stud.dat` at x = -10 and x = 10 [PART].

Flattened: 172 triangles; bounding box x -20 to 20, y -4 to 8, z -10 to 10.

Studs (2): (-10, 0, 0) and (10, 0, 0), axis (0, -1, 0), from `stud.dat` through `stug-1x2.dat`. `stud3.dat` is passed over by name: it is the underside bar, not a stud.

Anti-studs by rule T: none. `stud3.dat` is not a tube.

Anti-studs by rule G (2). `yb = 8`; vertices with y >= 0 span x -20 to 20 and z -10 to 10, so `nx = 2`, `nz = 1`. Candidates (-10, 8, 0) and (10, 8, 0). Faces in the plane y = 8: the rim (|x| from 16 to 20 or |z| from 6 to 10) and the bar's end disc, radius 4 round (0, 8, 0), since `stud3.dat`'s disc at its y = -4 lands at y = 4 + (-1)(-4) = 8. Each candidate is 10 from the bar's axis and 6 from the rim on each side: open. The nearest probe, at x = +-7, is 7 from the bar's axis, more than its radius 4: clear up to y = 4.1, just under the ceiling at y = 4. All rays meet a wall or the bar.

| kind | position | axis | from |
| --- | --- | --- | --- |
| stud | (-10, 0, 0) | (0, -1, 0) | `stud.dat` |
| stud | (10, 0, 0) | (0, -1, 0) | `stud.dat` |
| anti_stud | (-10, 8, 0) | (0, 1, 0) | G |
| anti_stud | (10, 8, 0) | (0, 1, 0) | G |

Checks against the dimensions [LDRAW]: two studs 20 apart on a 40 by 20 outline; studs at y = 0 and receptacles at y = 8, one plate height apart; the cavity is 4 deep, exactly a stud's height; a lower stud seated at (10, 8, 0) is 10 from the bar's axis, and bar radius plus stud radius is 4 + 6 = 10, so the bar touches it, and the wall's inside face at z = 6 is a stud radius from it.

### Example 3: `3068b.dat`, Tile 2 x 2 with Groove

The tree [PART]:

- `3068b.dat` references `s\3068bs01.dat` with the identity and adds the top face, a quad at y = 0 from (-20, -20) to (20, 20), marked "Patternable surface".
- `s\3068bs01.dat` references `box4.dat` with `20 0 0 / 0 7 0 / 0 0 20` at the origin (outer walls, y 0 to 7); `box4.dat` with `19 0 0 / 0 1 0 / 0 0 19` at (0, 7, 0) (the groove, y 7 to 8, set in by 1); `box4.dat` inverted with `16 0 0 / 0 4 0 / 0 0 16` at (0, 4, 0) (cavity walls, y 4 to 8); `stud4.dat` at (0, 4, 0) with `1 0 0 / 0 -1 0 / 0 0 1`; a disc and a negative disc closing the ceiling at y = 4; and rim quads at y = 7, 8 and 4.

Flattened: 178 triangles; bounding box x -20 to 20, y 0 to 8, z -20 to 20.

Studs: none. No stud primitive is referenced anywhere in the tree, which is right for a tile.

Anti-studs by rule T (1). For `stud4.dat`: `M' (0, -4, 0) = (0, 4 + (-1)(-4), 0) = (0, 8, 0)`; `R' (0, -1, 0) = (0, 1, 0)`; columns 1 and 3 have length 1; on the bottom plane.

Anti-studs by rule G (4). `yb = 8`; vertices with y >= 0 are all of them, spanning x and z from -20 to 20, so `nx = nz = 2`. Taking only the bottom 1 LDU would have given 38 by 38, the groove, and no grid: this part is why step 2 looks at the lowest 8 LDU. Candidates (+-10, 8, +-10). Faces in y = 8 are the rim (|x| or |z| from 16 to 19) and the tube's end ring (radius 6 to 8 round the origin); each candidate is 6 from the cavity walls and 14.142 from the tube's axis: open. Probes clear up to y = 4.1, under the ceiling at y = 4. All rays meet a wall or the tube.

| kind | position | axis | from |
| --- | --- | --- | --- |
| anti_stud | (-10, 8, -10) | (0, 1, 0) | G |
| anti_stud | (10, 8, -10) | (0, 1, 0) | G |
| anti_stud | (0, 8, 0) | (0, 1, 0) | T |
| anti_stud | (-10, 8, 10) | (0, 1, 0) | G |
| anti_stud | (10, 8, 10) | (0, 1, 0) | G |

Checks against the dimensions [LDRAW]: a 40 by 40 outline, one plate high, receptacles on y = 8; the central tube, outer radius 8, is 14.142 from each of the four grid receptacles, so it grips four seated studs with 0.142 of play; its inside, radius 6, takes one stud on its own, which is how a 2 x 2 part sits centred on a single stud.

### Example 4: `3039.dat`, Slope Brick 45 2 x 2

The tree [PART]:

- `3039.dat` references `s\3039s01.dat` with the identity and adds the sloped face, a quad from (+-20, 0, -10) down to (+-20, 20, -30).
- `s\3039s01.dat` references `stug-1x2.dat` with the identity; `stud4a.dat` at (0, 12, -10) with `-1 0 0 / 0 -3 0 / 0 0 1`; cylinder pieces, rectangles and quads that close the top of the tube and form the sloped underside; `box3u4a.dat` inverted for the sloped cavity; `box4-4a.dat` with `20 0 0 / 0 -24 0 / 0 0 10` at (0, 24, 0) for the flat back block; and rim quads at y = 24.

Flattened: 352 triangles; bounding box x -20 to 20, y -4 to 24, z -30 to 10. The flat top is y = 0 from z = -10 to 10; the slope falls 20 over 20 to z = -30, 45 degrees.

Studs (2): (-10, 0, 0) and (10, 0, 0), axis (0, -1, 0), the back row only, from `stud.dat` through `stug-1x2.dat`.

Anti-studs by rule T (1). For `stud4a.dat`: `M' (0, -4, 0) = (0, 12 + (-3)(-4), -10) = (0, 24, -10)`; `R' (0, -1, 0) = (0, 3, 0)`, normalised (0, 1, 0); columns 1 and 3 are (-1, 0, 0) and (0, 0, 1), length 1; on the bottom plane.

Anti-studs by rule G (4). `yb = 24`; vertices with y >= 16 span x -20 to 20 and z -30 to 10, so `nx = 2`, `nz = 40 / 20 = 2`. Candidates (+-10, 24, -20) and (+-10, 24, 0). Faces in y = 24 are the rim (|x| from 16 to 20, z from -30 to -26, z from 6 to 10) and the tube's end ring round (0, -10): open. Above the back cells the ceiling is at y = 4; above the front cells the sloped underside is the plane y = -6 - z (it passes through (8, 12, -18), (8, 4, -10) and (16, 20, -26)), at y = 14 over z = -20 and y = 17 over the nearest probe, z = -23, both above the probe tops at y = 20.1: clear. All rays meet a wall or the tube.

| kind | position | axis | from |
| --- | --- | --- | --- |
| stud | (-10, 0, 0) | (0, -1, 0) | `stud.dat` |
| stud | (10, 0, 0) | (0, -1, 0) | `stud.dat` |
| anti_stud | (-10, 24, -20) | (0, 1, 0) | G |
| anti_stud | (10, 24, -20) | (0, 1, 0) | G |
| anti_stud | (0, 24, -10) | (0, 1, 0) | T |
| anti_stud | (-10, 24, 0) | (0, 1, 0) | G |
| anti_stud | (10, 24, 0) | (0, 1, 0) | G |

Checks against the dimensions [LDRAW]: a 40 by 40 outline one brick high; two studs on the 20-deep flat top only; four receptacles under the full footprint with the tube at its centre. Seated squarely on a Brick 2 x 2 (`3003.dat`, studs at (+-10, 0, +-10) [PART]) the slope's origin sits at (0, -24, 10) from the brick's, and its four rule G receptacles then lie at (+-10, 0, -10) and (+-10, 0, 10) in the brick's coordinates: all four of the brick's studs.

### Example 5: `4085c.dat`, Plate 1 x 1 with Clip Vertical (Thick U-Clip)

Worked from the 2026-10 library [PART-2], and checked with `./formblocks cli run part.connectors part=4085c` on 27 November 2026.

The tree: `4085c.dat` references `box5.dat`, `box3u2p.dat` and two `rect3.dat` for the plate and the clip's neck, `stud.dat` with a quarter turn about y at the origin, and `clip2.dat` at (0, 4, -10) with the identity.

Clip (1). `clip2.dat`'s grip, from the table in "Deriving clips", has its centre at (0, 0, -10), axis (0, 1, 0), opening (0, 0, -1), width 8. With `M'` the translation (0, 4, -10): `position = (0, 4, -20)`, `axis = (0, 1, 0)`, `ref = (0, 0, -1)`, `length = 8`. The reference is unscaled, so it is kept.

Stud (1) at (0, 0, 0), axis (0, -1, 0): the turned `stud.dat` is still unscaled and round.

Anti-stud (1), recomputed in 0.6.0. Rule G on the outline gives nothing: the clip's neck (`box3u2p.dat` at (0, 4, -10) and the two `rect3.dat`) lies in the lowest 8 LDU and widens the footprint to z = -24, 34 LDU deep, which is not whole cells. Rule G on the body ("Rule G on the body the studs belong to"):

1. The one upward stud is at (0, 0, 0), so the body footprint is x -10 to 10, z -10 to 10, one cell with its centre on the stud. It lies inside the outline x -10 to 10, z -24 to 10.
2. Vertices strictly inside it: the cavity, `box5.dat` with `6 0 0 / 0 -4 0 / 0 0 6` at (0, 8, 0), so |x| and |z| up to 6 and y from 4 to 8; the rim quads at y = 8; the stud, y 0 to -4. The greatest y is 8: the body's bottom plane is y = 8.
3. Vertices from y = 0 to 8 within the footprint grown by 0.5 span x -10 to 10 and z -10 to 10 (the rim's outer corners and the top's quads): the walls reach the edges.
4. The candidate (0, 8, 0): the faces in y = 8 are the rim, from 6 to 10 out on each side, its front side split at x = -4.75 and 4.75 where the clip's neck meets it; none covers it. The probes at (0, 0), (+-3, 0) and (0, +-3) are clear from y = 7.95 to 4.1, under the cavity's ceiling at y = 4. The four rays from (0, 6, 0) meet the cavity's walls 6 away.

| kind | position | axis | ref | length | from |
| --- | --- | --- | --- | --- | --- |
| anti_stud | (0, 8, 0) | (0, 1, 0) | | 0 | G, on the body |
| clip | (0, 4, -20) | (0, 1, 0) | (0, 0, -1) | 8 | `clip2.dat` |
| stud | (0, 0, 0) | (0, -1, 0) | | 0 | `stud.dat` |

Before 0.6.0 the table had only the clip and the stud, and the plate had no anti-stud, so it could not seat on studs from above.

Checks: the grip stands 20 in front of the stud, its centre 4 below the plate's top, the middle of the plate's 8 LDU thickness, so a vertical bar held in it passes the plate's front face at 10 from its edge; the opening faces away from the plate. The anti-stud lies exactly under the stud, one plate height below it, as on a Plate 1 x 1, so two of these plates stack.

### Example 6: `87994.dat`, Bar 3L, and `2540.dat`, Plate 1 x 2 with Handle

`87994.dat` is one `4-4cyli.dat` with matrix `4 0 0 / 0 60 0 / 0 0 4` at the origin, closed by two discs [PART-2]. Rule step 1: columns 1 and 3 have length 4, column 2 length 60, so it is one candidate from (0, 0, 0) to (0, 60, 0). Step 3: samples at y = 0.5, 1.5, ... 59.5; the only other triangles are the end discs, radius 4 in the planes y = 0 and y = 60, which no probe from radius 4.25 reaches. Step 4: one run of 60 samples.

| kind | position | axis | length |
| --- | --- | --- | --- |
| bar | (0, 0, 0) | (0, 1, 0) | 60 |

`2540.dat` draws its handle as three cylinders on the line y = 2, z = -20: a `4-4cylo.dat` from x = 6 to -6 (matrix `0 -12 0 / 4 0 0 / 0 0 4`), and a `4-4cylc.dat` from x = -20 to -12 and another from x = 20 to 12 [PART-2]. Two legs, `phandle2.dat` at x = -9 and 9, carry the bar down to the plate and draw its surface where they join it. Step 2 joins nothing: the pieces are 6 LDU apart, more than 0.5. Step 3 finds every sample of each piece free, since the legs lie between the pieces. So the handle gives three bars, its middle between the legs and an end beyond each leg. The plate's own underside bar, `stud3.dat` at (0, 4, 0), is a radius 4 cylinder too and is a candidate, but every one of its samples has a probe that meets the cavity's walls 6 from its axis, so it gives none.

The side (step 5, since 0.6.0): the plate's front face, z = -10, from y = 0 to 8 and x = -20 to 20, lies 10 LDU from the handle's axis in +z, inside the probe from 7.75 to 12, at every sample of every piece; the probes at 45 degrees either side of +z reach z = -10 only at y = -8 and 12, past the plate's top and bottom, and the legs stand between the pieces, not round them. So only the direction (0, 0, 1) is taken, and each bar's ref is (0, 0, 1). The Bar 3L above has nothing round it: its ref is `null`.

| kind | position | axis | ref | length |
| --- | --- | --- | --- | --- |
| bar | (-12, 2, -20) | (-1, 0, 0) | (0, 0, 1) | 8 |
| bar | (6, 2, -20) | (-1, 0, 0) | (0, 0, 1) | 12 |
| bar | (20, 2, -20) | (-1, 0, 0) | (0, 0, 1) | 8 |
| stud | (-10, 0, 0) and (10, 0, 0) | (0, -1, 0) | | 0 |
| anti_stud | (-10, 8, 0) and (10, 8, 0) | (0, 1, 0) | | 0 |

The anti-studs were recomputed in 0.6.0; before, the plate had none. Rule G on the outline gives nothing, since the handle and its legs lie in the lowest 8 LDU and the outline runs from z = -26 to 10, 36 deep. On the body: the studs, from `stug-2x1.dat`, are at x = -10 and 10, so the body footprint is x -20 to 20, z -10 to 10, two cells; the vertices strictly inside it (the underside bar `stud3.dat`, the cavity `box5.dat` with `16 0 0 / 0 -4 0 / 0 0 6` at (0, 8, 0), the rim, the studs) reach down to y = 8, the bottom plane; the walls reach x = -20 and 20 and z = -10 and 10.
From here it is Example 2 again: the faces in y = 8 are the rim and the underside bar's end disc, each candidate is 10 from the bar's axis and 6 from the rim, the probes clear to y = 4.1 and the rays meet a wall or the bar.

Checks: the handle stands 10 out from the plate's front face at z = -10 and 2 LDU below its top; a clip 8 wide fits the middle stretch with 4 LDU to spare, and each end exactly. The two anti-studs lie under the two studs, as on a Plate 1 x 2.

### Example 7: `44301a.dat` and `44302a.dat`, the locking 1 x 2 hinge plates with one and two fingers

From the 2026-10 library [PART-2]:

- `44301a.dat` references `s\44301s01.dat` with the identity, which references `clh6.dat` at (20, 2, 0) with matrix `0 0 -1 / 0 1 0 / 1 0 0`. `clh6.dat`'s half, from "Deriving hinge halves", has its point at (0, 0, -10), axis (1, 0, 0) and ref (0, 0, 1). So `position = (20 + 10, 2, 0) = (30, 2, 0)`, `axis = (0, 0, 1)`, `ref = (-1, 0, 0)`: the finger's pivot is 10 beyond the plate's end at x = 20, 2 below its top, along z, and the plate lies toward -x.
- `44302a.dat` references `clh4.dat` twice at (26, 2, 0), with matrices `0 0 1 / 0 1 0 / 1 0 0` and `0 0 1 / 0 1 0 / -1 0 0`: the two mirrored halves of the dual finger. `clh4.dat`'s point (0, 0, 4) goes to (26 + 4, 2, 0) = (30, 2, 0) under both, so they merge into one connector; the first one's axis is (0, 0, 1) and its ref, from (0, 0, -1), is (-1, 0, 0).

| part | kind | position | axis | ref | from |
| --- | --- | --- | --- | --- | --- |
| `44301a.dat` | hinge_click_1 | (30, 2, 0) | (0, 0, 1) | (-1, 0, 0) | `clh6.dat` |
| `44302a.dat` | hinge_click_2 | (30, 2, 0) | (0, 0, 1) | (-1, 0, 0) | `clh4.dat` |

Both also have two studs, at (-10, 0, 0) and (10, 0, 0), and since 0.6.0 two anti-studs, at (-10, 8, 0) and (10, 8, 0), from rule G on the body: the finger reaches x = 35.35 on `44301a.dat` and 36 on `44302a.dat` in the lowest 8 LDU, so the outline is not whole cells, and the body round the studs is the 1 x 2 plate, x -20 to 20, z -10 to 10, bottom plane y = 8. The two parts are drawn so their pivots are the same point: a `44301a.dat` turned a half turn about y (matrix `-1 0 0 / 0 1 0 / 0 0 -1`) and moved by (60, 0, 0) has its half at (-30 + 60, 2, 0) = (30, 2, 0), axis (0, 0, -1), ref (1, 0, 0). The axes are opposed, which for a line is parallel; the refs are 180 degrees apart; so the pair seats with the two plates lying flat end to end, 20 LDU apart.

### Example 8: `4275b.dat` and `4276b.dat`, the 1 x 2 hinge plates with three and two fingers

Each references its finger primitive at (20, 4, 0) with matrix `0 1 0 / 1 0 0 / 0 0 1`: `h2.dat` in `4275b.dat`, `h1.dat` in `4276b.dat` [PART-2]. Both primitives' halves have their point at (0, 10, 0), axis (0, 0, 1) and ref (0, -1, 0); the matrix swaps x and y, so `position = (20 + 10, 4 + 0, 0) = (30, 4, 0)`, `axis = (0, 0, 1)`, `ref = (-1, 0, 0)`.

| part | kind | position | axis | ref | from |
| --- | --- | --- | --- | --- | --- |
| `4275b.dat` | hinge_plate_3 | (30, 4, 0) | (0, 0, 1) | (-1, 0, 0) | `h2.dat` |
| `4276b.dat` | hinge_plate_2 | (30, 4, 0) | (0, 0, 1) | (-1, 0, 0) | `h1.dat` |

Each also has two studs, `stud2.dat` at (-10, 0, 0) and (10, 0, 0), and since 0.6.0 two anti-studs at (-10, 8, 0) and (10, 8, 0), found by rule G on the body as in Example 7: the fingers reach x = 34 in the lowest 8 LDU.

The knuckles' axis is 10 beyond the plate's end and level with the middle of its 8 LDU thickness, as the reference's "depth of 8LDu" says; two plates, one turned a half turn and moved 60 along x, meet on it as in Example 7.

## Snapping while a part is dragged

The engine runs the snap; the window sends the pointer and shows the result. The same function runs again on the drop, with the same input, so the preview and the committed placement never differ.

### Inputs

- The dragged part, its current rotation, and its connectors in part coordinates.
- Every other placement in the current submodel, with its connectors in model coordinates, kept in a spatial hash of 20 LDU cells and updated when a placement changes.
- The ground, which acts as an endless plate (`spec/SPEC.md` section 7.3): a `stud` at every point `(10 + 20i, 0, 10 + 20k)` of the submodel, axis `(0, -1, 0)`, for whole numbers `i` and `k`. Ground studs are made on demand near the raw pose, never stored, never counted as blocked, and rank after every placement in the last tie-break. This is the same lattice the grid fallback puts regular parts' studs on at the Stud step.
- Ground studs under a placement are covered, decided in 0.3.0: a ground stud is taken when the point 2 LDU above it, `(x, -2, z)`, half a stud's height, lies inside the body box of a placement of the submodel, shrunk by 0.5 LDU on every side as "The overlap check" shrinks it and placed as an oriented box.
  A part standing on the ground fills the lattice under its footprint, so the stud there has nowhere to be, whether or not the part has anti-studs to take it: a baseplate, a tile, a slope's sloped front or a part with a solid bottom.
  Covered studs are taken like mated ones (see "Candidate pairs"), so they are neither proposed nor counted, and a part held over a baseplate seats on the baseplate's own studs or on nothing. A placement raised off the ground, whose box stops more than 2 LDU above it, covers nothing, so the lattice under a bridge or an overhang stays free. This replaces the open question recorded in 0.2.0, where a 3001 fitted at (10, -10, 10) over a 3811 lying on the ground seated on three ground studs at y = -24, inside the baseplate.
- The pointer ray, already in LDraw coordinates.

### The raw pose

1. Find the first face the ray meets among the other placements, or else the ground plane y = 0 of the submodel.
2. Pick the dragged part's anchor: when the face looks up (its normal within 45 degrees of (0, -1, 0)), the anchor is the dragged part's anti-stud nearest the point where the person took hold of it (for a part taken from the palette, the anti-stud nearest the centre of its footprint). Decided in 0.4.0: the window gives that point as the ray of the press (`press` on `POST /api/place/drag`); the engine meets it with the grabbed placement's own triangles and answers `held`, the index of the part's connector nearest the point met, which the window then sends as `held` for the rest of the drag and to the command that puts the selection down, so every pose of one drag is worked from the same point; when the face looks down, its stud nearest that point; otherwise, or when the part has no such connector, the centre of its bottom face.
   Decided in 0.8.0: when the face looks sideways (neither up nor down within 45 degrees), the anchor is first the dragged part's stud or anti-stud, as the part is turned now, whose axis points into the face (within 45 degrees of the face's inward normal), nearest the point taken hold of or the bottom centre. So a plate tipped onto its side and pointed at the side of a brick with a stud on its side holds that stud with its own anti-stud wherever on the face the pointer is, where before it was held by its bottom centre and seated only when that point happened to fall within reach of the side stud. When no such connector faces the face, the rule above stands: a connector of another kind nearest the bottom centre (a clip, a pin), else the bottom centre. The person still turns the part to face the side first; snapping never turns a part.
3. The raw pose is the current rotation with a translation that puts the anchor on the hit point.

### Resting on what is under the whole footprint

Decided in 0.4.0. The point under the pointer is not always where the part can be: over the open inside of a house, the ray passes over the walls and meets the floor, but a plate held there spans the walls and can only rest on their tops. So the part is seated where its whole footprint can rest, not only the point the ray met:

1. The seat (or the grid place) is first worked out from the raw pose, as above.
2. It is taken when the part placed there is clear: its body slabs (see "The overlap check") overlap no other placement's, leaving out the placements it seats on and the placements being moved. This test runs whether or not the overlap switch is on; it decides where the part rests, not whether it may be placed.
3. Otherwise the support levels are gathered: the tops of the body slabs of every other placement that lie above the raw pose's bottom plane and under the part's footprint (the x and z extent of its bounding box at the raw pose, shrunk by 0.5 LDU so a neighbour that only touches its side is not under it), at most 960 LDU above it. Levels within 0.5 LDU of each other are one. From the lowest up, at most six, the raw pose is made again with the anchor at the pointer's x and z on that level, as if the ray had met a face looking up there, and the seat or grid place is worked out from it; the first that is clear is taken.
4. When no level gives a clear place, the place of step 1 stands: the ground, or the face the ray met, stays the fallback.

Where it will be wrong:

- The test is the overlap check's. Until 0.5.0 that check counted a hollow as solid (an arch, the inside of a tyre, the cavity under a part) and could lift a part that really fits there onto the next level; since 0.5.0 it measures real solids and counts a part that only sits in another's hollow as nested, not overlapping, so such a part stays where it fits. A hollow narrower than the solids' 1 LDU cells can still read as solid.
- Only the tops of slabs are levels. A stud's base and its part's top are the same plane on every part read for this rule (7,548 files of the 2026-10 library whose names begin 30 to 47 were checked: no stud stands more than 1 LDU above its part's top slab), so studs add no level of their own.
- Levels more than 960 LDU above the raw pose, and any after the sixth, are not tried; the part then keeps the place at the pointer.

The search runs only when the face met looks up or sideways; under a face that looks down the part hangs from studs and nothing rests on anything. So a 4 by 6 plate pointed at the floor inside the four walls of the driving pack's house rests on the wall tops, seated on their studs, while a 2 by 4 brick pointed at the same spot fits between the walls and stands on the floor; a brick pointed at the floor so close to a wall that it would cut into it stands on the wall instead.

### Candidate pairs

- A pair is one connector `a` of the dragged part, placed by the raw pose, and one connector `b` of another placement, whose kinds are a registered pair (`stud` with `anti_stud`, either way round), whose axes are opposed within 5 degrees, and whose positions are within the reach: `|b - a| <= 15` LDU.
- Why 15: over a stud grid of pitch 20, any point is at most 10 x sqrt(2) = 14.142 LDU from the nearest grid point, so 15 always finds a seat while the pointer is over studs, and stays under the 20 LDU pitch so a part is never pulled more than about one stud away.
- `b` must be free (`spec/SPEC.md` 4.2): a connector of another placement is taken when it mates with a connector of a third placement, and a ground stud is taken when a connector of a placement mates with it or a placement covers it (see "Inputs"). Taken connectors are neither proposed nor counted in `n(d)`, so a part dragged beside a brick standing on the ground never seats on the ground studs inside that brick. Being taken is not being blocked: a taken ground stud does not reject a seat, it is only not offered, and ground studs are still never counted as blocked. The placements being moved are left out of the neighbours, so a moved part's own pairs never make its old seat look taken. Only connectors that a correction within reach could bring a dragged connector to (those inside the dragged part's box grown by the reach and the mating distance) need this test.
- Each pair proposes a correction, the translation `d = b - a`. Corrections that round to the same multiple of 0.5 LDU are one candidate; the rounding only tells corrections apart and is never applied. The correction a candidate applies is the exact `b - a` of its best-ranked pair (lowest placement index and connector index, the ground last), so a seated part lands exactly on its partner's connector wherever the pointer was; rounding the applied correction to 0.5 would leave a part up to 0.25 LDU off its partner, against `spec/SPEC.md` 7.4.
- The seated translation is then rounded to 0.001 LDU, the precision connector positions have, and the correction is given again from it, so a placement written to a file reads `120` and not `120.00000000000001`.

### Choosing the seat

For each distinct correction `d`:

1. Move the dragged part by `d` and count `n(d)`: every pair, over all neighbouring placements and both directions, that now mates (positions within 0.5, axes opposed within 5 degrees). This is how one drop seats on several parts at once, as a brick bridging two bricks below it in a wall.
2. Blocked studs: a stud of another placement is blocked when, in the dragged part's coordinates, its position lies within 0.5 LDU of the dragged part's bottom plane, inside its footprint grown by 5.5 LDU on every side (a stud's radius less the tolerance), it points up into the dragged part (its axis, in the dragged part's coordinates, within 5 degrees of `(0, -1, 0)`), and it is not one of the mated pairs. Without the third condition a stud on a side face, or one pointing down, that happens to lie at the height of the bottom plane would refuse a seat although it cannot stand under a wall. The same test runs the other way for the dragged part's own studs under another placement. With "strict seating" on (the default), a correction with any blocked stud is rejected, since a stud would be standing where a wall or the underside is.
3. Among the corrections left, the seat is the one with the greatest `n(d)`; then the smallest `|d|`; then the one whose pairs include the placement under the pointer; then the one whose first pair has the lowest placement index and connector index. The last step makes the choice the same on every run.
4. Keep the current seat while it is still a candidate and no candidate has more pairs or is at least 5 LDU nearer with the same number, so the part does not flicker between two equal seats while the pointer sits between them.

If no correction is left, or snapping is off, the grid fallback below places the part.

### Rotation

- The person turns the dragged part a quarter turn at a time (a key or a button) about the anchor's axis, through the anchor, so the part turns on the stud it is held by; the snap then runs again.
- The snap never turns a part itself. Parts with several connectors seat only at quarter turns, because their receptacles lie on the 20 LDU grid; a part with a single anti-stud also seats after a free rotation, made with the rotate command.

### Moving several parts

Decided in 0.3.0 (`spec/SPEC.md` 5.1). A move of several placements, or copies of them held under the pointer, is one rigid motion worked out from one of them, the lead, and the snap above runs for the lead alone:

1. Each moving placement's lowest point is the largest y (LDraw's y points down) of its bounding box placed by its pose, after any turn made during the move. The lead is the placement with the lowest point; the grabbed placement is the lead whenever its lowest point is within 0.5 LDU of that, so a row of bricks on one level is led by the brick pressed on, and its held connector is kept. Another lead is held by its default anchor (the anti-stud nearest the centre of its footprint).
2. The lead is snapped from the pointer ray with every moving placement left out of the pick, the seat and the overlap test, as for a single part. The motion that takes the lead from its old pose to its new one is applied to every other moving placement.
3. The ground guard: if the lowest point of any moved placement then lies below the ground plane (y > 0), every moved placement is lifted by that depth, straight up, so the lowest point rests on y = 0 and x and z, and so the stud lattice, are kept. With the overlap check on, every moved placement is then tested against the placements that stay, the lead included when a lift moved it from its seat.

So a stack of two bricks dragged by the top brick and pointed at the ground stands on the ground lattice with the lower brick seated on it, and pointed at another brick it seats the lower brick on that brick's studs. Before 0.3.0 the grabbed part always led, and the same drag carried the lower brick 24 LDU under the ground.

### Worked snaps: a 2 x 4 brick on a 2 x 4 brick

The lower brick at the origin, the upper brick's connectors from Example 1, upper brick moved by `(dx, -24, dz)` after `q` quarter turns about y (a turn maps (x, z) to (z, -x)). Counted by hand from the two tables and checked with the throwaway script:

| q | (dx, dz) | mated pairs | blocked studs | result |
| --- | --- | --- | --- | --- |
| 0 | (0, 0) | 8 | none | seated squarely |
| 0 | (20, 0) | 6 | none | seated, one stud over |
| 0 | (40, 0) | 4 | none | seated, half over |
| 1 | (0, 0) | 4 | none | seated crosswise |
| 1 | (20, 0) | 4 | none | seated crosswise, one stud over |
| 0 | (10, 10) | 3 (three tubes on three studs) | 5 | rejected: five studs would stand under the walls |
| 1 | (10, 10) | 2 | 4 | rejected |
| 0 | (10, 0) | 0 | 8 | not a candidate |

So every whole-stud offset and both rotations seat, and the half-stud offsets that the tubes alone would allow are refused because the lower brick's other studs would hit the upper brick's walls. A 2 x 4 brick moved by (10, -24, 0) onto a 1 x 2 plate (Example 2) is different: the plate's studs at x = -10 and 10 land in the brick's tubes at x = -10 and 10, nothing else lies under the brick, so 2 pairs mate with no blocked stud and it seats, as real parts do. On a 1 x 4 plate the same offset leaves the end stud at x = -30 under the brick's end wall, and it is refused.

## Snapping clips and hinges

Added in 0.5.0. The rule above applies unchanged to clips, bars and hinge halves: candidate pairs within the reach of 15 LDU, one correction per pair, counting, the blocked tests, tie-breaking and hysteresis. What these kinds bring is their own mate, a reach measured to a line, what a bar can still take, and the anchor.

### Snapping never turns a part

The standing rule holds for every kind. A mate whose axes are not already lined up proposes nothing; the person turns the part first, a quarter turn or the fine angle at a time (`spec/SPEC.md` 5.2), and the snap then seats it by moving it only.

Corrected in 0.13.0, squaring up (issue 17, `spec/SPEC.md` 7.3): when a part finds no seat as held and its rotation is within 12 degrees of upright (one of its own axes within 12 degrees of the up axis), the snap runs once more with that axis turned onto the up axis by the smallest turn, which keeps the part's turn about the up axis; if that seats nothing either and its other axes are also within 12 degrees of the model's X and Z, once more with them squared too. The first that seats wins, and the part lands in that squared rotation. Nothing else in this section changes: a part further off than 12 degrees, or one that seats as held, is never turned. `backend/app/connect/fit.py` holds the rule (`square_up`).

How the rule reads for a clip on a bar, decided in 0.6.0. A clip on a bar is free to turn about the bar, so for a clip held the wrong way round (its body toward the bar's part, "The mate of a clip on a bar", step 2) a free seat often exists a half or a quarter turn away about the bar.
Choosing that seat would be choosing among seats only if it moved the part; it does not, it turns it: the rotation the part lands in would differ from the one the person gave, and `SPEC.md` 7.3 says a part seats only in the rotation the person gave it. So the snap does not choose it.
It offers only the seats that fit as held: the wrong-way clip pair is not proposed and not counted, and the part seats on whatever else fits as held (studs, another bar) or falls to the grid. To seat the clip the person turns the part. Held by its clip and not seated, a quarter turn is about the vertical through the clip ("Turning a seated half"), so on a horizontal handle two quarter turns bring the clip's body round to the open side and the snap then seats it; on a vertical bar every quarter turn is a turn about the bar, and the person turns until it fits. Nothing in this changes for any other kind.

### The mate of two hinge halves

1. The kinds are the two halves of one family (`hinge_click_1` with `hinge_click_2`, `hinge_plate_2` with `hinge_plate_3`, `hinge_arm_2` with `hinge_arm_3`).
2. Their axes are parallel or opposed within 5 degrees: `|dot| >= cos 5 degrees`. A pivot is a line, so either way round is the same axis.
3. Their refs, each projected into the plane at right angles to the first half's axis, are at least 30 degrees apart. Two halves folded flat onto each other would put both parts in one place, and no hinge closes that far.
4. The correction is the translation `d = b - a` of the two points, so the axes then coincide and the knuckles' middles meet: the pair seats when the axes coincide. The residual is `|d|`, and the pair mates when it is at most 0.5 LDU, as for studs.
5. The freedom left is `hinge(axis, -180, 180)`: a turn about the shared axis. Turning limits are not modelled (see "Hinges").

### The mate of a clip on a bar

1. The kinds are `clip` and `bar`; the axes are parallel or opposed within 5 degrees.
2. The clip's body is clear of the bar's part, decided in 0.6.0. A clip's jaws close round the bar, and its body, the neck and the part it belongs to, lies behind them: on the side opposite its opening, `-ref`, from the jaws' back outward (from 7.75 LDU off the bar's axis, the reach of the thickest jaws, to 12 and beyond). The bar's own part lies on the side the bar's `ref` gives.
   So with `b`, the clip's `-ref` with its part along `u` taken out and normalised, and `r`, the bar's `ref`: the pair mates only when `r` is `null`, or `b` has no length (a clip whose opening runs along the bar), or `b . r <= cos 85 degrees`. That is: the clip's body points at least a right angle away from the bar's part, less the 5 degree tolerance of every mate. A clip seated that way round on a handle holds its own plate out in the open, beside or away from the handle's plate; turned the other way, its plate would lie inside the handle's plate, and no seat is offered.
3. With the bar's end `p`, its unit axis `u`, its free length `L` and the clip's centre `c` and width `w`, the clip's place along the bar is `t = (c - p) . u`, then moved to the nearest allowed place.
4. Allowed places: the clip's jaws stay on the free length, so `t` lies from `w / 2` to `L - w / 2`; within that stretch the places are `L / 2 + k s` for whole numbers `k`, where `s` is the grid step's across value (20 at Stud, 10 at Plate, 1 at Fine; see "The grid fallback"). The middle of the bar is always a place. When no other place falls in the stretch, or the free length is shorter than the clip, the middle is the only one. So a clip slides along a bar in grid steps measured from the bar's middle, and at the Fine step anywhere along it.
5. The correction is the translation from `c` to `p + t u`, which puts the clip's centre on the bar's axis. The residual is its length; the pair mates within 0.5 LDU.
6. The freedom left is `hinge(u, -180, 180)`: a clip turns on its bar, and step 2 is asked again at every angle, so a turn of a seated clip that brings its body round into the bar's part leaves the pair no longer joined. It also slides, but sliding is what the snap does, a step at a time, while the part is dragged.

### Reach to a line

For a bar, the reach of 15 LDU, and the 0.5 LDU of mating, are measured from the clip's centre to the bar's free length (the segment from `p` to `p + L u`), not to the bar's `position`. So a clip held anywhere along a long bar finds it. Bars are kept in the spatial hash by every cell their free length passes through.

### What a bar can still take

A bar holds several clips side by side. A seated clip takes only its own stretch of the bar, `t - w / 2` to `t + w / 2`; a bar is never taken whole. Another clip may seat on the same bar where its stretch overlaps no taken stretch by more than 0.5 LDU; a candidate that would overlap is not proposed. Studs, anti-studs and hinge halves are taken whole, as before.

### The anchor

Step 2 of "The raw pose" gains one case. When the person took hold of the part by a connector of a kind that does not rest on a face, that is any kind that is neither the ground's (`stud`) nor a partner of it (`anti_stud`): a clip, a bar or a hinge half, that connector is the anchor whatever way the face met looks, and the raw pose puts it on the hit point. When the part was taken from the palette and the face met looks sideways, the anchor is its clip, bar or hinge half nearest the centre of its bottom face, when it has one. A face that looks up or down still picks an anti-stud or a stud first, as before. So a plate with a clip, held by the clip and pointed at the side of a bar, has the clip's centre put on the bar's surface, 4 LDU from its axis, well within the reach, and it seats on the bar.

### Turning a seated half

- The quarter turn about the anchor is offered only for a mate whose freedom is a spin. Held by a clip or a hinge half that is seated, the part has a hinge freedom: `turn_step` answers none, and the part is turned about the hinge axis instead.
- Held by a clip, a bar or a hinge half that is not seated, a quarter turn is about the vertical through the anchor, not about the anchor's own axis: turning a clip about its own axis would never line it up with a bar.
- The engine gives the hinge axes a placement is joined on, one per joined pair whose freedom is a hinge: the partner placement, the axis as a point and a direction (in the window's scene axes, and in LDraw axes), the opening angle (the turn about the direction from the partner's ref to the placement's own, so flat reads 180) and the allowed range. Turning about one moves the turned half, and whatever moves with it, as one rigid body about that line; the partner stays where it is. The motion is a turn about a line through the axis point, so the joined point stays joined.

### Worked snaps: a clip along a bar, and hinge halves

Run with `part.fit` through an engine on the 2026-10 library on 27 November 2026, each part fitted from a raw position near its partner, snapping on and the overlap check off.

A Bar 3L (`87994.dat`, Example 6) stands at (0, -80, 0), so its free length runs from y = -80 to -20 and its middle is y = -50. A Plate 1 x 1 with Clip (`4085c.dat`, Example 5), unturned, is fitted with its clip's centre 2 LDU to the side of the bar and 1 LDU off it, at the heights in the first column. The clip's jaws keep it from y = -76 to -24.

| Clip's raw height | Stud step | Plate step | Fine step |
| --- | --- | --- | --- |
| -76 | -70 | -70 | -76 |
| -63 | -70 | -60 | -63 |
| -55 | -50 | -50 | -55 |
| -47 | -50 | -50 | -47 |
| -38 | -30 | -40 | -38 |
| -27 | -30 | -30 | -27 |
| -21 | -30 | -30 | -24 |

Every seat puts the clip's centre on the bar's axis, x = 0 and z = 0, joined to the bar. With one clip placed at -50 at the Stud step, a second clip held at the same height, or at -37, seats with two pairs with its clip at -42: hung under the first plate, its stud in the first plate's anti-stud (Example 5), and its clip on the bar from -46 to -38, just under the first clip's stretch from -54 to -46, which it meets without overlapping. With the overlap check on it seats the same way. Before 0.6.0, when the plate had no anti-stud, the one held at -50 was refused, the stretch being taken, and the one held at -37 seated at -30 with one pair. Pointed at the bar's side with the pointer, the plate is anchored by its clip and seats the same way: rays at scene heights 50, 33 and 62 seat it at -50, -30 and -70.

Hinge halves, the first part placed at (0, -100, 0), clear of the ground. Run again with a scratch script on 27 November 2026 for 0.6.0, after the hinge plates gained anti-studs (Examples 7 and 8); two rows changed, and the 0.5.0 result is given beside each:

| Placed | Fitted | Raw position and turn | Result |
| --- | --- | --- | --- |
| `44302a.dat` | `44301a.dat` | (63, -102, 2), half turn about y | seated at (60, -100, 0), one pair, mark at (30, -98, 0) |
| `44302a.dat` | `44301a.dat` | (2, -101, 1), unturned | seated at (0, -108, 0), stacked squarely on the placed plate, its two anti-studs on that plate's two studs; the hinge halves still do not pair, the refs being 0 degrees apart, and the fingers lie 8 LDU apart, so the overlap check finds nothing. 0.5.0: not seated |
| `44302a.dat` | `44301a.dat` | (38, -74, 1), quarter turn about z | seated at (28, -68, 0), folded at a right angle |
| `4275b.dat` | `4276b.dat` | (58, -103, 4), half turn about y | seated at (60, -100, 0) |
| `4275b.dat` | `4275b.dat` | (58, -103, 4), half turn about y | not seated: two three-finger halves do not pair; the grid places it at (60, -104, 10), rounding its body's cells. 0.5.0: the same, at (54, -104, 10), rounding its bounding box |

### Worked snap: a clip plate on a plate's handle

The case 0.5.0 got wrong, run with a scratch script on the 2026-10 library on 27 November 2026, a Plate 1 x 2 with Handle (`2540.dat`, Example 6) at the origin and a Plate 1 x 1 with Clip Horizontal (`6019.dat`) fitted near it, snapping on at the Stud step. `6019.dat`'s clip, from `clip3.dat` at (0, 0, -20), has its centre at (0, 2, -20), axis (1, 0, 0) and ref (0, 0, -1), so unturned its body lies toward +z, where the handle's plate is.

| Turn of the 6019 | Raw position | Overlap check off | Overlap check on |
| --- | --- | --- | --- |
| none | (1, 0, -1) | its stud in the 2540's anti-stud at (10, 8, 0), one pair, at (10, 8, 0): the clip pair is not offered (body 0 degrees from the bar's side) | refused, 5 LDU: that seat puts its clip against the handle |
| half turn about y | (1, 0, -39) | seated on the middle of the handle at (0, 0, -40), one pair (body 180 degrees from the side) | the same, no overlap |
| half turn about y | (-15, 0, -39) and (15, 0, -39) | seated on the end stretches at (-16, 0, -40) and (16, 0, -40) | the same |
| quarter turn about x, body up | (1, -18, -22) | seated at (0, -18, -22), the 6019 standing over the handle (90 degrees) | the same, no overlap |
| quarter turn about x, body down | (1, 22, -18) | seated at (0, 22, -18), hanging under it | the same, no overlap |

In 0.5.0 the first row seated on the handle at (0, 0, 0) with the overlap check off, the 6019's plate inside the 2540's, and was blocked at 8 LDU with it on.

## Pins and axles

Added in 0.6.0. The round and cross-shaped shafts of the beam-and-pin parts and the bores they go into.
A pin is a round shaft that goes into a round hole and leaves the parts free to turn about it; an axle is a cross-shaped shaft that slides through holes and turns a part whose hole is cross-shaped with it.
Two modules register five kinds: the pin module, `backend/app/connect/kinds/pin.py` with `pin.json` (`pin`, `pin_friction`, `pin_hole`), and the axle module, `backend/app/connect/kinds/axle.py` with `axle.json` (`axle`, `axle_hole`).
Their shared measuring is in `kinds/_shaft.py`. Everything in this section is our own design, from the shapes of the library's files [PRIM-T, PART-3].
This section replaces the first two items of "Left for later".

### One size of shaft

Every pin, axle and hole primitive counted below is drawn to one size [PRIM-T, PART-3]:

- A pin's shaft is a radius 6 cylinder (`connect.dat` draws it with `4-4cyli.dat` scaled 6 across), with a collar of radius 8 and 2 LDU at its base where it has one.
- A pin hole is a radius 6 bore with a counterbore of radius 8 and 2 LDU deep at each open face: `peghole.dat` draws the counterbore from its y = 0 to y = 2 and the step down to radius 6 at y = 2.
- An axle is a cross 12 across whose arms are 4 wide: `axlehol8.dat`, the perimeter, reaches radius 6, and its inner corners lie at (+-2, +-2), so the arms run along x and z of the primitive's own axes.
- An axle hole is the same cross: `axlehole.dat` reaches radius 6 with its inner corners at (+-2, +-4) and (+-4, +-2), arms along x and z too.

So a cross axle, 12 across its arms, fits a round hole of radius 6 and turns in it, which is why a pin hole takes an axle as well as a pin. Another size would be another set of kinds.

### The five kinds

| Kind | What it is | `position` | `axis` | `ref` | `length` | Mates with |
| --- | --- | --- | --- | --- | --- | --- |
| `pin` | a round shaft that turns freely in a hole | the shaft's tip, on its axis | from the tip to the collar; a facing, its sign has meaning | `null` | the shaft's length from tip to collar, 20 for a 1.0 pin | `pin_hole` |
| `pin_friction` | the same shaft with friction ribs, which holds the angle it is turned to | as `pin` | as `pin` | `null` | as `pin` | `pin_hole` |
| `pin_hole` | a round bore that takes a pin from either face, or an axle | the bore's middle, on its axis | along the bore; a line, its sign without meaning | `null` | the bore's depth from face to face, 20 for a beam, 10 for a thin one | `pin`, `pin_friction`, `axle` |
| `axle` | a cross-shaped shaft | one end, on its axis | from that end to the other; a line | one arm of the cross, at right angles to `axis` | the axle's length, 40 for an Axle 2 | `axle_hole`, `pin_hole` |
| `axle_hole` | a cross-shaped bore | the bore's middle | along the bore; a line | one arm of the cross | the bore's depth | `axle` |

Friction is a class of pin, and so a kind of its own, because the geometry tells: the library draws the friction pins with their own primitives, `confric*.dat`, whose first lines say "Friction" [PRIM-T].
Both classes pair with every pin hole and leave the same freedom; the class says how the pin holds, which turning limits, when they come, may use.

`pin`, `pin_friction` and `axle` are segments (`spans`), so the snap measures reach to their whole length and a seated hole takes only its stretch of them, as a clip takes its stretch of a bar.
`pin_hole` and `axle_hole` are points with a depth, as a clip is a point with a width, and are taken whole.

### Deriving pins

The walk claims pin primitives by exact file name and does not descend into them.
In its own axes every counted pin primitive runs from its base at (0, 0, 0) to its tip at (0, -L, 0): the collar, where there is one, from y = 0 to y = -2, the shaft beyond it [PART-3].
For a claimed reference with accumulated transform `M'`, the piece runs from `M' (0, -L, 0)` to `M' (0, 0, 0)`. A pin is kept only when unscaled, each column of `R'` of length 1 within 0.01, since a pin is never drawn scaled [PRIM-T].

Pieces on one line make one pin: pieces of one kind whose axes agree within 5 degrees (the same way round), whose ends lie within 0.05 LDU of each other's line, and whose stretches meet within 0.5 LDU are joined.
The pin's tip is the joined stretch's far end and its length the stretch's span. So `6558.dat`, Technic Pin Long with Friction and Slot, whose long side is a `confric8.dat` and a `confric6.dat` end to end, gets one friction pin 40 long.
Two pins that share a collar point opposite ways (`3673.dat` draws its two halves as two `connect.dat` back to back) are two pins, since they run opposite ways.

| File | First line | Kind | L |
| --- | --- | --- | --- |
| `connect.dat` | Technic Pin 1.0 with Base Collar | `pin` | 20 |
| `connect2.dat` | Technic Pin 1.0 without Base Collar | `pin` | 20 |
| `connect3.dat` | Technic Pin 0.5 with Base Collar | `pin` | 10 |
| `connect4.dat` | Technic Pin 0.5 without Base Collar | `pin` | 10 |
| `connect5.dat` | Technic Pin 1.0 with Base Collar and Slots | `pin` | 20 |
| `connect6.dat` | Technic Pin 1.0 with Base Collar and Notches | `pin` | 20 |
| `connect7.dat` | Technic Pin 1.0 with Base Collar, Rectangular Centre Hole and Thin Base Ribs; the reference: "thin (frictionless) ribs" | `pin` | 20 |
| `connect8.dat` | Technic Pin 1.0 with Base Collar and Blind Hole | `pin` | 20 |
| `connect10.dat` | Technic Pin 1.0 without Base Collar and Rectangular Centre Hole | `pin` | 20 |
| `confric.dat` | Technic Friction Pin 1.0 with Base Collar | `pin_friction` | 20 |
| `confric2.dat` | Technic Friction Pin 1.0 without Base Collar | `pin_friction` | 20 |
| `confric3.dat` | Technic Friction Pin 2.0 with Base Collar and Rectangular Centre Hole | `pin_friction` | 40 |
| `confric4.dat` | Technic Friction Pin 1.0 with Base Collar and Blind Hole | `pin_friction` | 20 |
| `confric5.dat` | Technic Friction Pin 1.0 Slotted with Split Base Collar | `pin_friction` | 20 |
| `confric6.dat` | Technic Friction Pin 1.0 Slotted without Base Collar | `pin_friction` | 20 |
| `confric8.dat` | Technic Friction Pin Middle Slotted with Split Base Collar | `pin_friction` | 20 |
| `confric9.dat` | Technic Friction Pin Middle Slotted with Unsplit Base Collar | `pin_friction` | 20 |
| `confric10.dat` | Technic Friction Pin 1.0 with Base Collar and Rectangular Centre Hole | `pin_friction` | 20 |
| `confric11.dat` | Technic Friction Pin 1.0 with Base Collar and Small Rectangular Centre Hole | `pin_friction` | 20 |
| `confric12.dat` | Technic Friction Pin 1.0 with Rounded Base | `pin_friction` | 20 |

Each L was measured: the file's geometry runs from y = 0 to y = -L exactly [PART-3].

Not counted: the pieces the counted files are built from (`confricrib1.dat` to `confricrib4.dat`, `connectcollar1.dat` to `connectcollar5.dat`, `connectslit1.dat` to `connectslit4.dat`, `connectring.dat`), which would count a pin twice; and `conscala.dat`, "Scala Pin without Base Collar", a pin of another system of sizes (its radius reaches 8.2), left for later.

### Deriving pin holes

No primitive draws a whole pin hole; every hole the library draws with primitives has one `peghole` file at each open face, either directly or inside `connhole.dat`, `connhol2.dat`, `connhol3.dat`, `beamhole.dat` and `beamhol2.dat` [PRIM-T, PART-3].
So the walk claims the face files and the module joins them into holes:

1. A claimed face, with `M'`, has its face point `M' (0, 0, 0)` and its inward direction `normalise(R' (0, 1, 0))`, the way the counterbore goes in.
   A face is kept when the first and third columns of `R'` have length 1 within 0.01; the reference lets the face files be scaled along y [PRIM-T], which only deepens the counterbore.
2. Two faces are one hole when they face each other: inward directions opposed within 5 degrees, the second face's point within 0.05 LDU of the first's line, and in front of it, at most 40.5 LDU in (two beams' depth).
   Nearest pairs are taken first, so the two faces of each lug of a fork pair with each other and not across the gap.
3. A hole from two faces has its `position` midway between them, its `axis` along the first face's inward direction, its `length` the distance between them, and its `source` the face file.
4. A face left without a partner is a hole whose depth is measured, with `source` `one-face:<file>`: the one-sided connector hole `connhol3.dat` has a counterbore at one face only, and the bore it draws runs 18 LDU on from the counterbore's face, ending in a plain edge at its y = 8 [PART-3].
   From 2.5 LDU in (past the counterbore's floor at 2), every 1 LDU along the inward direction, eight probes at right angles to it, 45 degrees apart, each from radius 5.5 to 6.5, look for the bore's wall, which a 16-sided radius 6 cylinder puts between radius 5.88 and 6.
   The bore goes on while at least five of the eight meet a triangle of the part; the depth is the last such step plus half a step. When the first step already finds no wall, the hole is taken as 20 deep, a beam's depth.

| File | First line | Counted as |
| --- | --- | --- |
| `peghole.dat` | Peg Hole End; the reference: "Technic connector hole" | a face |
| `peghole2.dat` | Peg Hole End Extended; the reference: "180 degrees - long" | a face |
| `peghole3.dat` | Peg Hole End Extended 1/2; the reference: "90 degrees" | a face |
| `peghole4.dat` | Peg Hole End Extended Short | a face |
| `peghole5.dat` | Peg Hole End Extended Medium | a face |
| `peghole6.dat` | Peg Hole End Extended; the reference: "end extended" | a face |

Each was read: a counterbore of radius 8 from y = 0 to y = 2 and the radius 6 bore's edge at y = 2, the extended ones with a flange beside it [PART-3].
Not counted: the `npeghol*.dat` files, which the reference calls negatives, the surfaces round a hole that join it to its neighbours, not holes [PRIM-T].

### Deriving axles

Axles are drawn from sections scaled along their length [PRIM-T]. The walk claims three files by name and joins the pieces:

| File | First line | Piece in its own axes |
| --- | --- | --- |
| `axle.dat` | Technic Axle; the reference: a 1 LDU section with its ends, scaled in y | y = 0 to 1 |
| `axlehol8.dat` | Technic Axle Perimeter; the reference: used only for axles, never axle holes | y = 0 to 1 |
| `axleend2.dat` | Technic Axle End Beveled | y = 0 to 2.5, the nominal end at y = 0 |

1. A claimed reference is a piece from `M' (start)` to `M' (end)`, with `ref = normalise(R' (1, 0, 0))`, an arm of the cross. It is kept when the first and third columns of `R'` have length 1 within 0.01: a cross scaled across no longer fits.
2. Pieces on one line, either way round, whose stretches meet within 0.5 LDU are one axle; its `position` is the stretch's first end, its `axis` the first piece's direction, its `ref` the first piece's.
3. An axle shorter than 4 LDU is dropped: a stub that short holds no hole.

So `3704.dat`, Technic Axle 2, with `axleend2.dat` at x = 20 and x = -20 and `axlehol8.dat` scaled 35 between them, is one axle 40 long, and `axleend20.dat`, "Technic Axle End 20 LDU", is reached by the walk and gives its 20 from the perimeter and the end inside it.
Not counted: `axleend.dat`, a flat end with no length; `axlebeam.dat`, `axlesphe.dat`, `axles.dat`, `axlecap*.dat`, which truncate or cap an axle's tip; `axlehol9.dat`, `axleho10.dat`, `axleho12.dat` and `axlehalfedge.dat`, edges and surfaces drawn with the perimeter.

### Deriving axle holes

Axle holes are closed or open bores 1 LDU long, scaled along y to their depth [PRIM-T]:

| File | First line |
| --- | --- |
| `axlehole.dat` | Technic Axle Hole Closed |
| `axl2hole.dat` | Technic Axle Hole Reduced Closed |
| `axl3hole.dat` | Technic Axle Hole Semi-Reduced |
| `axl4hole.dat` | Technic Axle Hole Two-toothed Sliding |
| `axlehol4.dat` | Technic Axle Hole Open One Side |
| `axlehol5.dat` | Technic Axle Hole Open Two Opposite Sides |
| `axlehol0.dat` | Technic Axle Hole Hint; the reference: an invisible stand-in for an `axle.dat` that fills an irregular hole |

A piece runs from `M' (0, 0, 0)` to `M' (0, 1, 0)`, with `ref = normalise(R' (1, 0, 0))`, kept when unscaled across; pieces on one line that meet within 0.5 LDU are one hole, with its `position` at the stretch's middle and its `length` the stretch's span.
Not counted: the edges, teeth and surfaces these are made of (`axlehol2.dat`, `axlehol3.dat`, `axlehol6.dat`, `axlehol7.dat`, `axlehol9.dat`, `axl2hol*`, `axl3hol*`, `axl4hol*`, `axl5*`), which would count a hole twice.

### The mate of a pin in a hole

1. The kinds are a pin kind and `pin_hole`; the axes are parallel either way within 5 degrees.
2. With the pin's tip `p`, its axis `u` (toward the collar), its length `L`, and the hole's middle `c` and depth `D`: the place along the pin is measured from the collar, `s = L - (c - p) . u`.
3. Allowed places: the hole's near face at the collar, `s = D / 2`, then further in by whole steps of 10 LDU (the depth of a thin beam), `s = D / 2 + 10 k`, while the hole stays on the shaft (`s <= L - D / 2`). A pin shorter than the hole has the one place `s = D / 2`: it fills the hole's near half.
   So a pin seats in a hole when the axes coincide and its collar meets the hole's face, and a long pin takes a second beam behind the first.
4. The correction moves the pin so that the point `p + (L - s) u` lands on `c`; the residual is its length, and the pair mates within 0.5 LDU.
5. The freedom left is `hinge(u, -180, 180)`: a part on a pin turns about it.

The grid step does not change the places: a pin goes in until its collar stops it, whatever the step.

### The mate of an axle in a hole

1. The kinds are `axle` and `axle_hole`, or `axle` and `pin_hole`; the axes are parallel either way within 5 degrees.
2. For an axle hole, the crosses line up: the axle's `ref` and the hole's `ref`, each projected into the plane at right angles to the axle, are a whole number of quarter turns apart within 5 degrees. Otherwise nothing is proposed: snapping never turns a part, so the person turns a wheel or a bush until its cross meets the axle's.
3. The place along the axle is found as a clip's along a bar ("The mate of a clip on a bar", steps 3 and 4), with the hole's depth for the clip's width: the hole stays on the axle, and within that stretch the places are the axle's middle and whole grid steps from it.
   At the Fine step an axle slides anywhere. With no step, when pairs are only counted, the place is the hole's own projection, so every hole an axle passes through counts as joined.
4. The correction puts the hole's middle on the axle's line at that place; the pair mates within 0.5 LDU.
5. The freedom left: in an axle hole, `slide` along the axle only, since the crosses lock the turn; in a pin hole, `hinge(u, -180, 180)`, the axle turning in the round hole.

### What a shaft can still take

A seated hole takes the stretch of the shaft it covers, from `t - D / 2` to `t + D / 2` along it, and a shaft is never taken whole: an axle passes through as many holes as it reaches, and a long pin takes two beams.
Another hole may seat where its stretch overlaps no taken stretch by more than 0.5 LDU. A hole is taken whole by the first shaft seated in it.

### Turning a part on a pin or an axle

A pin in a hole, and an axle in a round hole, leave a hinge freedom, so the engine gives that axis through the same interface the hinge kinds use ("Turning a seated half"): one axis per joined pair whose freedom is a turn about a line, its point the hole's middle.
Decided in 0.6.0: a placement may turn about an axis only when every hinge axis it is joined on lies on that one line (directions parallel within 5 degrees, points within 0.5 LDU of the line).
A beam on a single pin, or on two pins on one line, or on an axle through two of its holes, turns; a beam joined on two pins in two holes cannot turn about either, and the engine gives no axis for it.
The same holds for the hinge kinds: a part joined by two hinges on different lines gives no axis.
Pairs whose freedom is not a turn about a line (studs, an axle in an axle hole) do not take part in this test, as in 0.5.0.

### Fitted, for the overlap check

A pin seated in a hole, an axle through holes and a hole on an axle are joined pairs (`spec/SPEC.md` 8.2): never nested, and an overlap only when their solids cut into each other by more than 1 LDU.
The pairs are found as for a clip on a bar: the reach is the distance to the shaft's segment (`Registry.spans`), and each pair's mate is asked. The kinds need no other declaration.
A seated pin's shaft fills its bore at radius 6 and its collar its counterbore at radius 8, so faces only touch; the widest shafts read, `connect2.dat` and `confric2.dat`, reach radius 6.5, half a cell into the bore wall, under the tolerance.
Checked with `3673.dat` and with `2780.dat`, the friction pin, each seated between two `32524.dat` as in Example 10: `overlap.check` with nested pairs listed reports nothing.

### Sources of this section

- [PRIM-T] Primitives Reference, ldraw.org wiki, read on 27 November 2026 for its sections on shafts and holes: the axle, axle hole, bush, connector and connector hole primitives. https://wiki.ldraw.org/wiki/Primitives_Reference
- [PART-3] Official library files of the 2026-10 release, read on 27 November 2026 from the complete library unpacked on a check machine (never committed): the pin, face, axle and axle hole primitives named in the tables above with the primitives they reference.
  Also the parts and sub-parts the examples name (`32524.dat`, `3673.dat`, `2780.dat`, `6558.dat`, `3704.dat`, `3705.dat`, `3713.dat`, `3700.dat`, `4274.dat`, `3024.dat`, `3709b.dat`, `connhol3.dat`, `beamhole.dat`, `bush.dat`, `bush0.dat`). Every file carries `0 !LICENSE Licensed under CC BY 4.0 : see CAreadme.txt`. The extents were measured by a throwaway script kept outside the repository.

### Overrides for these kinds

An entry in `overrides.json` gives these kinds in the form of "What a connector is". For a hole drawn without primitives, such as the three holes of `3709b.dat`, Technic Plate 2 x 4 with Holes, at x = -20, 0 and 20, a radius 6 cylinder from y = 0 to 4 over a `stud4a.dat` tube from 4 to 8, which the derivation does not find, the first is:

```json
{ "kind": "pin_hole", "position": [-20, 4, 0], "axis": [0, 1, 0], "length": 12 }
```

A hole's depth is measured between the planes where a seated pin's collar starts, its faces: in a beam those are the outer faces, the collar's 2 LDU sunk in the counterbore. `3709b.dat` has no counterbore (its top face closes the bore with `4-4ndis.dat` at radius 6, its tube ends flush at y = 8), so a collar rests on the plate and starts 2 LDU outside it.
The entry's faces are therefore 2 LDU beyond the plate's on each side, y = -2 and y = 10, a depth of 12; with 8, a seated pin's collar would stand 2 LDU deep in the plate and the overlap check would refuse it.

A pin entry gives the tip as `position`, the direction to the collar as `axis` and the shaft as `length`; an axle entry gives one end, the direction to the other, the length and an arm of the cross as `ref`; an axle hole its middle, direction, depth and `ref`.
A matcher in `remove` finds a pin by its tip, an axle by its first end and a hole by its middle; for `pin_hole`, `axle` and `axle_hole` an axis given either way round matches, for a pin only its own way.
An entry for a part applies to the finished connectors; an entry for a sub-file applies where the walk meets that file, to its pieces before they are joined.

### Where it will be wrong

- Holes drawn without the face files (some plates with holes, `3709b.dat` among them) and axle holes built from teeth and sides alone are not found; the overrides file adds them.
- A pin hole with a counterbore at one face only is as deep as its wall is drawn; a bore drawn with gaps in its wall, or without a radius 6 wall at all, ends early or is taken as 20 deep.
- A pin or an axle drawn from plain cylinders, or an axle hole drawn without the closed primitives, is not found.
- Two half pins pushed into one hole from its two faces: the hole is taken whole by the first, so the second is not offered.
- Every round hole takes an axle, including the few that real parts make too tight; every hole takes a pin from either face, including blind holes, whose depth the face files do not say.
- Friction is not a turning limit yet: a friction pin turns as freely as a plain one.

### What the library gains

Counted on 27 November 2026 with `part.connectors` through an engine on the 2026-10 library, for every file of `parts` whose tree reaches a claimed file (2,475 of 24,985; no other file can gain these kinds). 2,458 of them gain at least one:

| Kind | Parts | Connectors | Lengths seen most |
| --- | --- | --- | --- |
| `pin` | 167 | 294 | 20 (258), 10 (31) |
| `pin_friction` | 59 | 82 | 20 (76), 40 (6) |
| `pin_hole` | 1,557 | 9,539 | 20 (8,879), 10 (328), 40 (164), 19 (85), 18 (30) |
| `axle` | 321 | 400 | 20 (115), 9 (21), 18 (19), 14 (15), 40 (12) |
| `axle_hole` | 938 | 1,550 | 20 (761), 10 (218), 8 (161), 18 (107), 40 (53) |

4,085 of the pin holes are holes of one face: most are in the housings of motors and hubs and in panels, whose holes have a counterbore on the outside only.
Measured again with the bore probed, on every seventh of the 2,475 files:
of 659 one-face holes, 609 are 18 deep (the `connhol3.dat` bore), 27 are 8 deep and 2 are 7 (thin housing walls and the short holes of connector blocks), and 21 are 20 deep, measured so or taken so where no wall was found (`2479.dat`, a propeller, and `57915.dat`, a hovercraft hull, among them). The table above was counted before the probe and its numbers of holes do not change.
A sample: `15092.dat` Plate 2 x 2 with 2 Pins (two pins), `6558.dat` (friction pins of 20 and 40), `3703.dat` Technic Brick 1 x 16 with Holes (fifteen holes), `6536.dat` Technic Cross Block 1 x 2 (one axle hole and one pin hole at right angles), `4519.dat` Technic Axle 3 (one axle of 60), `3749.dat` Technic Axle Pin (an axle and a pin).

### Example 9: `32524.dat`, Technic Beam 7

From the 2026-10 library [PART-3]: `32524.dat` references `beamhole.dat` at (0, 0, z) for z = -60, -40, -20, 0, 20 and 40, each with matrix `1 0 0 / 0 -1 0 / 0 0 1`, and two `peghole.dat` at (0, -10, 60) with the identity and at (0, 10, 60) with `1 0 0 / 0 -1 0 / 0 0 1`.
`beamhole.dat` holds its own two `peghole.dat`, at (0, -10, 0) with the identity and at (0, 10, 0) flipped, so under the flip each beam hole gives a face at y = 10 going in along (0, -1, 0) and one at y = -10 going in along (0, 1, 0).
The two face each other on one line 20 apart, so each makes one hole: `position` (0, 0, z), `length` 20. The end hole at z = 60 is the same, read in the other order.

| kind | position | axis | length | from |
| --- | --- | --- | --- | --- |
| pin_hole | (0, 0, -60) | (0, -1, 0) | 20 | `peghole.dat` |
| pin_hole | (0, 0, -40) | (0, -1, 0) | 20 | `peghole.dat` |
| pin_hole | (0, 0, -20) | (0, -1, 0) | 20 | `peghole.dat` |
| pin_hole | (0, 0, 0) | (0, -1, 0) | 20 | `peghole.dat` |
| pin_hole | (0, 0, 20) | (0, -1, 0) | 20 | `peghole.dat` |
| pin_hole | (0, 0, 40) | (0, -1, 0) | 20 | `peghole.dat` |
| pin_hole | (0, 0, 60) | (0, 1, 0) | 20 | `peghole.dat` |

No studs and no anti-studs. Checks: seven holes at the 20 LDU pitch along a beam 140 long, each through its 20 LDU thickness from y = -10 to 10; the axis's sign differs only where the faces were read in the other order, and a hole's axis is a line.

`3673.dat`, Technic Pin, is two `connect.dat` at the origin, with matrices `0 1 0 / 0 0 -1 / -1 0 0` and `0 -1 0 / 0 0 -1 / 1 0 0`. The first takes the primitive's tip (0, -20, 0) to (-20, 0, 0), the second to (20, 0, 0):

| kind | position | axis | length | from |
| --- | --- | --- | --- | --- |
| pin | (-20, 0, 0) | (1, 0, 0) | 20 | `connect.dat` |
| pin | (20, 0, 0) | (-1, 0, 0) | 20 | `connect.dat` |

So the pin is 40 long with its collar, 4 LDU thick, at its middle, and each end is a pin of 20 from its tip to the collar.

### Example 10: two beams joined by a pin

Run with `part.fit` and `part.place` through an engine on the 2026-10 library on 27 November 2026, snapping on at the Stud step and the overlap check off.
A `32524.dat` is placed at the origin. A `3673.dat` turned so that its first end points down, matrix `0 1 0 / -1 0 0 / 0 0 1` (the first pin's tip goes to (0, 20, 0) from the pin's origin, its axis to (0, -1, 0)), is fitted from (1, -13, 2), near the beam's middle hole.
The pin's first end and the hole at (0, 0, 0) are parallel; the place along the pin is `s = D / 2 = 10` from the collar, so the correction brings the pin's origin to (0, -10, 0): its tip at (0, 10, 0), the beam's lower face, and its collar at y = -10, the beam's upper face. It seats with one pair, the mark at the tip.
A second `32524.dat`, unturned, fitted from (2, -24, -41), meets the pin's second end, which runs from its tip at (0, -30, 0) down to the collar at (0, -10, 0): its hole at z = 40 is the nearest, and its place `s = 10` puts that hole's middle at (0, -20, 0), so the beam seats at (0, -20, -40), its lower face on the first beam's upper face.
`overlap.check` with nested pairs listed finds no overlap and no nested pair: the pin is fitted in both holes. `part.pivot` for the second beam answers the hinge about (0, -20, 0) along y; turned 45 degrees about it with `part.rotate`, the beam is still joined, and still no pair is reported.

### Example 11: an axle through a beam into a bush

`3705.dat`, Technic Axle 4, is `axleend2.dat` at x = 40 and x = -40 and `axlehol8.dat` from x = 37.5 to -37.5 [PART-3]: one axle from (40, 0, 0) along (-1, 0, 0), 80 long, with `ref` (0, 1, 0).
`3713.dat`, Technic Bush with Two Flanges, holds `bush.dat`, which holds `bush0.dat`, which holds `axlehol5.dat` at (0, 0, -10) scaled 20 along z: one axle hole at (0, 0, 0) along (0, 0, 1), 20 deep, `ref` (0, -1, 0).
A `32524.dat` at the origin; the axle turned upright with matrix `0 1 0 / -1 0 0 / 0 0 1`, its first end at the axle's origin plus (0, -40, 0), running down along (0, 1, 0). Fitted at the Stud step its places for the middle hole, 20 deep, are 20, 40 and 60 along it:

| Axle's raw position | Seated at | Hole's place along the axle |
| --- | --- | --- |
| (1, -33, 2) | (0, -20, 0) | 60 |
| (1, -21, 2) | (0, -20, 0) | 60 |
| (1, -7, 2) | (0, 0, 0) | 40 (the middle) |
| (1, 3, 2) | (0, 0, 0) | 40 |

Placed at (0, -20, 0), it runs from y = -60 to 20. A bush turned so that its hole is upright, matrix `1 0 0 / 0 0 -1 / 0 1 0` (its `ref` goes to (0, 0, -1), a quarter turn from the axle's (1, 0, 0)), seats at (0, -40, 0) from (1, -48, 2) and from (1, -33, 2), its place 20 along the axle, and at (0, -20, 0) from (1, -27, 2), resting on the beam's top face with its place at 40.
The same bush turned 45 degrees about the vertical is not seated: its cross is off the axle's by 45 degrees. `overlap.check` finds nothing; `part.pivot` for the axle answers the hinge about the beam's hole at the origin along y, the axle turning in the round hole and the bush with it.

### Example 12: a pin with a stud end in a brick with a hole

`3700.dat`, Technic Brick 1 x 2 with Hole, references `peghole.dat` at (0, 10, 10) with `1 0 0 / 0 0 1 / 0 -1 0` and at (0, 10, -10) with `1 0 0 / 0 0 -1 / 0 1 0` [PART-3]: faces going in along (0, 0, -1) and (0, 0, 1), 20 apart, one hole at (0, 10, 0) along z, 20 deep, besides its two studs and two anti-studs.
`4274.dat`, Technic Pin 1/2, references `connect.dat` with `0 1 0 / 0 0 1 / 1 0 0` and `stud2a.dat` with `0 -1 0 / 0 0 1 / 1 0 0`, both at the origin: one pin from its tip (-20, 0, 0) along (1, 0, 0), 20 long, and one stud at (0, 0, 0) pointing (1, 0, 0), out from the collar.

| part | kind | position | axis | length | from |
| --- | --- | --- | --- | --- | --- |
| `3700.dat` | pin_hole | (0, 10, 0) | (0, 0, -1) | 20 | `peghole.dat` |
| `4274.dat` | pin | (-20, 0, 0) | (1, 0, 0) | 20 | `connect.dat` |
| `4274.dat` | stud | (0, 0, 0) | (1, 0, 0) | 0 | `stud2a.dat` |

With the brick at the origin, the pin turned with `0 0 -1 / 0 1 0 / 1 0 0` (its axis to (0, 0, 1)) and fitted from (1, 11, 13) seats at (0, 10, 10): its tip at (0, 10, -10), the far face, its collar at z = 10, the near face, and its stud at (0, 10, 10) pointing along +z, out of the brick's side.
Unturned, it is not seated. A `3024.dat`, Plate 1 x 1, turned with `1 0 0 / 0 0 1 / 0 -1 0` so that its anti-stud faces -z, fitted from (2, 12, 20), seats at (0, 10, 18) on that stud: a plate held on the side of a brick through a half pin. `overlap.check` finds nothing.

### Compatibility of pins and axles

| Kind | Mates with | Axes | Correction | Freedom left | Taken when seated |
| --- | --- | --- | --- | --- | --- |
| `pin`, `pin_friction` | `pin_hole` | parallel either way | onto the hole's line, the collar at its face or 10 LDU steps further in | hinge about the pin | by stretches |
| `pin_hole` | `pin`, `pin_friction`, `axle` | parallel either way | as seen from the shaft | hinge | whole |
| `axle` | `axle_hole`, `pin_hole` | parallel either way, crosses a whole number of quarter turns apart for `axle_hole` | onto the hole's line, at a grid step from the axle's middle | slide in an axle hole, hinge in a pin hole | by stretches |
| `axle_hole` | `axle` | as for `axle` | as seen from the axle | slide | whole |

Not paired, on purpose: a pin does not go into an axle hole (a round shaft in a cross bore has nothing to hold), a pin or an axle does not go into an anti-stud or a stud tube, and a bar of 8 LDU does not go into a pin hole of 12.

### Still left for later

- Ball joints and their sockets were here until 0.13.0; "Ball joints" below models them.
- Gears meshing: two gears' teeth turning one another, which is a relation between two turns, not a seat.
- Flexible parts: hoses, strings, chains, and rubber bands round two pulleys.
- The pins and holes of other systems of sizes (the Scala pin, the larger scale's pins), turning limits, friction as a held angle, and the click steps some axle connectors make.

## Ball joints

Added in 0.13.0 for issue 17 [S66 in `PROVENANCE.md`]: a 1 x 2 plate with a joint-8 ball and a socket (14419) would not join another. The library calls the joint joint-8, the ball its male half and the socket its female half [S68]. One module, `backend/app/connect/kinds/ball.py` with its data in `ball.json`, registers two kinds, `ball` and `ball_socket`, which mate with each other only.

### Deriving balls and sockets

- `ball`: `joint8ball.dat`, unscaled, gives a ball at its origin, the centre of its sphere of radius 8 LDU, with its axis along its bar (+Z) [PART-4]. Parts that draw their ball with the plain sphere `8-8sphe.dat` (14419 does) are caught too: a reference to `8-8sphe.dat` scaled evenly by 7.5 to 8.5 gives a ball at the sphere's centre with radius the scale. A sphere scaled unevenly, or to another size, gives nothing.
- `ball_socket`: `joint8socket1.dat`, `joint8socket2.dat` and `joint8socket3.dat`, unscaled, each give a socket at their origin, where a ball's centre sits when held [PART-4], with radius 8. `joint8socket1.dat` holds `joint8socket3.dat`; the walk stops at the first claimed file, so it gives one socket, not two.
- The length field of these connectors holds the radius. Both kinds count in the body box.

### The mate of a ball in a socket

A ball and a socket mate when their radii differ by no more than 0.6 LDU: the correction moves the ball's centre onto the socket's, whatever the two axes are, and the freedom left is `ball`, a turn about that point. Since a ball turns every way, no axis has to line up first, so a part held by a socket seats on a ball in any rotation the person gave it.

### Turning a part on a ball

When the selection hangs on one ball joint (every ball pair it has meets at one point), the pivot is that point with all three axes (`spec/SPEC.md` 5.2), and a turn about it is never lifted off the ground, as for a hinge: the ground stops it.

### Where it will be wrong

- Tow balls and other spheres of radius 8 count as balls, since nothing in a sphere says which joint it belongs to; a few decorative spheres of that size are counted too (a parasol stand, a turntable base). A socket for a tow ball drawn without one of the socket primitives is not derived. Those sockets (3183a, 3730, 3491 and kin) are drawn from plain triangles; an automatic sphere fit to their vertices gave centres 6 to 16 LDU apart for three plates whose sockets are alike, so it was dropped. Instead each socket is measured by hand and written as a `ball_socket` override in `overrides.json`, the reason naming the measurement: 3183a, 3183b, 3183c and 3730 from their edge lines (the bore and the lip that holds the ball), 3491 and 3613 by sampling the socket's surface about a centre until no surface comes nearer than the bore radius and the surface wraps at least 80 in 100 directions round it, then joining each onto a tow ball and seeing it enclosed in the see-through view. In 0.14.0 every remaining part whose title names a tow ball socket was searched the same way, over a 1 LDU grid through its whole box (a search that, run on the six above, finds each of their centres and nothing else). 3779 places its socket's drawn axis through solid wall: surface comes within 1 LDU of every point along it, and the clearest point nearby is wrapped 69 in 100 at 6 LDU. For 30396 and 51482 (locking hinges) no point clears more than 6.2 LDU, so a radius 8 ball has no cavity in their shapes. 6571's two candidates are wrapped only 74 and 75 in 100. None of these four passed, so in 0.14.0 none seated. Decided again in 0.15.0, after looking at the four parts beside a tow ball: none of their sockets is a cup. 30396 and 51482 grip the ball between two flat lips, each with a 3.7 LDU hole, opening toward +z. 3779 holds it between two walls with 3.2 LDU holes, opening upward. 6571's two ends are slotted cages. A clip or cage is open by design, so the 80 in 100 wrap that cups reach was the wrong test. The search was run again keeping points 6.3 to 8.6 LDU clear and wrapped at least 50 in 100, then pinned on each part's plane of symmetry. It found (0, 0, 10) for 30396 and 51482 (7.89 LDU clear, on the axis of both lip holes), (20, -12, 0) for 3779 (7.95 LDU clear, on the axis of its side holes), and (0, -20, 0) and (0, 20, 0) for 6571 (7.85 LDU clear). The mouth of each is the mean of the directions left open round it. All four are written as `ball_socket` overrides. Each joined a 3731's ball in the engine, way 0 of 24, and was seen holding it in the window. The 0.14.0 result for 3779, a candidate at (13, -10, 0), was the middle of the drawing and not the socket. Run on 3183a, the new search still finds its measured centre within 2 LDU (1.9).
- Built in 0.15.0, the limits of a friction socket. 0.14.0 called the help notes of `joint8socket1` and `joint8socket3` too thin to build from. Worked through, their two example placements of `joint8ball` say more. The ball at rest sits with the matrix (1, 0, 0; 0, -1, 0; 0, 0, -1), its stem (the ball's +z, where the bar is drawn) along the socket's -z. The first example is that rest turned 35 degrees about the socket's y, the swing in the horizontal plane. The second is the rest turned 90 degrees about x, which stands the stem upright along the socket's -y, then 5 degrees about z, the lean allowed when upright. The socket entries in `kinds/ball.json` carry `rest` (0, 0, -1) and `limit` `slot`, so a derived socket's connector holds its rest direction as `ref`.
  - Rise is the stem's angle from level toward the socket's axis, and side is its angle out of the plane of rest and axis. Side is allowed up to 35 degrees while level, narrowing in step with the rise to 5 degrees upright. Rise is allowed to 90 degrees both ways, since the notes do not say the slot runs only one way, plus the 5 degrees upright lean and half a degree of slack. Turning further toward the socket's back is refused.
  - `part.rotate` refuses a turn that ends outside with a sentence naming both parts and the angles. The join planners add 500 to the score of a way outside, so allowed ways come first, and add 0.01 per degree away from rest, so a ball goes in level. `part.join` and `part.place_joined` refuse a way outside. `part.ball_leans` reports the angles, and the setting `ball_limits` (`joint.ball_limits`, Preferences, Building) switches the limits off.
  - Free sockets (`joint8socket2`) and every override socket (the tow ball sockets) have no limit. Seen in the engine: a `14419` in a `14418` sat level, swung 30 degrees and was refused at 40, and in a `14704` raised 40 degrees was refused a 30 degree swing, where the narrowed allowance is about 22. In the window, R on a ball turned 90 degrees sideways was refused in the status bar.

### What the library gains

In the release of [PART-4], 45 parts gain a ball or a socket found this way, 40 with a ball and 6 with a socket, among them 14417, 14418, 14419, 14704, 3170, 22484 and 63082.

## Turntables

Added in 0.13.0 (issue 17 asked for FormBlocks to match a full building program, and a turntable that does not turn was the last joint `SPEC.md` listed as later). A turntable is two parts that turn about the vertical axis through their middle. The library draws them without hinge primitives, but it also ships each pair assembled (`3403c01`, `3680c01`, `4508c01`, `30516c01`, `61485c01`), and those files say exactly where the two halves meet [PART-4]. Three families are added to the hinge module's data (`hinge.json`, version 2) and the joints are written into the overrides file, one entry per part, each naming the assembled file it was measured from:

| Family | Base | Top | Joint in each part's own axes |
| --- | --- | --- | --- |
| `turntable_4` | `3403`, `30516`; since 0.14.0 the dimpled base `3404c` and the round base `3404e` | `3404` (and `30658`, which draws `3404` at its origin); since 0.14.0 the dimpled top `3404b` and the round top `3404d` (and `3404bc01`, `3404bc02`, `3404dc01`, `3404dc02`, which draw them at their origin) | origin for `3403`, `3404`, `3404b`, `3404c`, `3404d` and `3404e`; (0, -16, 0) for `30516` |
| `turntable_2` | `3680`, `4508` | `3679` | origin |
| `turntable_flat_4` | `61485` | the round plate `60474` | (0, -8, 0) for `61485`, origin for `60474` |

Each joint's axis is y. The halves mate as hinge halves do (axes parallel, points together, freedom a turn about the axis), so a top held near its base seats on it, `part.pivot` on the top answers the axis with `joint` `turntable`, and the dial shows the one ring. Halves of different families never pair. Corrected in 0.14.0: 0.13.0 named the dimpled and round 4 x 4 parts the wrong way round and left them out as having no assembled pair. The library's `3404cc01`, `3404cc02`, `3404ec01` and `3404ec02` are those pairs: each places a top with its connector (`3404bc01` and the rest, which draw `3404b` or `3404d` at their origin) and the base `3404c` or `3404e` both at the origin. So all four are in the `turntable_4` family. Seen in the engine: `3404bc01` held 2 LDU above a `3404c`, `3404dc01` above a `3404e`, and `3404b` above a `3404e` each seated on the base's joint. `27448` and `65146` have no assembled pair in the library and are left out too.

## The grid fallback

When the snap finds no seat, when snapping is off, or when the part has no connectors, the raw pose is rounded to a grid. The person picks the step, named as in `spec/NAMES.md`; Stud is the default. The steps and their values are the same as in `spec/SPEC.md` section 7.2.

| Step | Across (x and z) | Up and down (y) |
| --- | --- | --- |
| Stud | 20 LDU | 8 LDU |
| Plate | 10 LDU | 8 LDU |
| Fine | 1 LDU | 1 LDU |

Why these values [LDRAW for the dimensions; the choice is ours]:

- 20 is the stud pitch, so at the Stud step every regular part lands where it could have snapped.
- 8 is a plate's height and 24, a brick's, is three of them, so stacked bricks and plates all land on the vertical grid at both the Stud and the Plate step. A vertical step of 24 would put a brick resting on a plate 8 LDU off the grid.
- 10 is half the pitch: the offset of a part centred between two studs, such as a part held by a single central tube.
- 1 is the unit itself; official files are written to whole or few-decimal LDU [LIB], and finer placement has no use in building.
- The grid rounds position only. Turns are made by the person, a quarter turn or the fine angle at a time (`spec/SPEC.md` section 5.2), and the grid never rounds a rotation.

What is rounded:

- Across: the least x and least z of the part's footprint (as in rule G, step 2, after the part's rotation) are rounded to the step. For regular parts this puts the studs on the lines 10 + 20k at the Stud step, the same lattice the studs of other regular parts lie on, whatever the part's size. Rounding the origin instead would put a 1 x 1 part's stud, at its origin, on 20k, and a 2 x 4 brick's studs on 10 + 20k: they would not line up.
- Up: the bottom plane `yb` (after rotation) is rounded to the step, so parts rest on the ground at y = 0 and on each other's top faces.
- An upright part without a footprint of whole cells but with anti-studs from rule G on its body (see "Rule G on the body the studs belong to") is rounded across by its body: the corner of the cell of its first such anti-stud (in the sorted list), turned with the part, less 10 in x and z, is rounded to the step. Every cell of the body is on the pitch, so at the Stud step its studs land on the lines 10 + 20k as a regular part's do, and the side feature hangs off the lattice. Decided in 0.6.0; before, such a part was rounded by its bounding box and its studs fell up to 6 LDU off the lattice.
- A part without a footprint of whole cells and without a body grid is rounded by its bounding box's least corner instead across; up, an upright part still rounds its own bottom plane, so it rests on the ground at y = 0 like any other.
- "After the part's rotation" is exact for an upright part, one turned only about the vertical, as the person turns parts a quarter turn at a time: the footprint's four corners are turned and their least x and z rounded. A tipped or rolled part (turned about x or z) has a different face lowest, which the measures kept for a part do not describe; it is rounded by its turned bounding box instead: the box's least x and least z across, its greatest y (its lowest point) up, the same fallback as a footprint that is not whole cells.
- The translation is computed as the rounded target less the turned reference point, so a part lands on exact numbers. A part with no measures (one not in the library) has its origin rounded.
- The grid's origin is the submodel's origin.

## The overrides file

Some parts mislead the derivation. Their fixes live in one file in the repository, `backend/app/connect/overrides.json`, in FormBlocks' own format, written by FormBlocks contributors from the official part files, and licensed Apache-2.0 with the rest of the repository. It is the place the community's corrections land. It holds no data from any other program.

### Format

```json
{
  "format": "formblocks-connector-overrides",
  "version": 1,
  "license": "Apache-2.0",
  "copyright": "FormBlocks contributors",
  "entries": [
    {
      "file": "3001.dat",
      "description": "Brick  2 x  4",
      "checked_against": "2026-10",
      "author": "Name [handle]",
      "date": "2026-11-26",
      "license": "Apache-2.0",
      "reason": "Why the derived connectors are wrong for this file.",
      "mode": "patch",
      "remove": [
        { "kind": "anti_stud", "position": [0, 24, 0] }
      ],
      "add": [
        { "kind": "stud", "position": [0, -24, 0], "axis": [0, -1, 0] }
      ]
    }
  ]
}
```

The example shows the shape only; it is not a correction to 3001, whose derived connectors are right (Example 1).

### Header of the file

| Field | Rule |
| --- | --- |
| `format` | Exactly `formblocks-connector-overrides`. |
| `version` | `1`. A reader refuses a version it does not know. |
| `license` | `Apache-2.0`, the repository's licence. |
| `copyright` | Who holds it. |
| `entries` | A list, sorted by `file`; at most one entry per file. |

### Header of each entry

Every entry carries its own header, so it can be reviewed, credited and moved on its own:

| Field | Rule |
| --- | --- |
| `file` | The library file it corrects, as named in the library (lower case, `/` for folders, as `s/3001s01.dat`). It may be a part, a sub-part or a primitive. |
| `description` | The file's first line as it was when the entry was written. |
| `checked_against` | The library release the entry was checked against, `YYYY-RR`. |
| `author` | Who wrote the entry: a real name, and a handle in brackets if wanted. |
| `date` | When, `YYYY-MM-DD`. |
| `license` | `Apache-2.0`. An entry with any other value is refused, so a contribution cannot bring in data under another licence. |
| `reason` | One or two sentences: what the derivation gets wrong and how this was checked against the part's geometry. |
| `mode` | `patch` or `replace`. |

### What an entry does

- `patch`: start from the derived connectors of `file`, then apply `remove`, then `add`.
  - `remove` is a list of matchers. A matcher has `kind` and `position` and may have `axis`; it removes every derived connector of that kind within 0.5 LDU of the position (and, if an axis is given, with an axis within 5 degrees of it, or of its opposite for a kind whose axis is a line: a clip, a bar or a hinge half). A bar is matched by its `position`, the first end of its free length. A matcher that removes nothing is reported as stale.
  - `add` is a list of connectors in the form of "What a connector is"; `source` is set to `override`.
- `replace`: ignore the derivation for `file` and use `connectors`, a full list in the same form. An empty list means the file has no connectors.
- Where it applies: during the walk, when the walk reaches `file`, the entry's result, in `file`'s own coordinates, takes the place of what the derivation would have collected inside `file`, and is carried up through the transforms above it. So an entry for a sub-part fixes every part that uses it, and an entry for a part fixes it wherever it is placed. Rule G runs on the whole part after the walk and is then subject to the part's own entry only.
- Positions and axes are in the part's own LDraw coordinates, LDU, as in the examples.

### Checks when the file is read

- The header fields are present and valid; every vector has three numbers; axes are not zero and are normalised on reading.
- A `kind` that is not registered keeps the entry but leaves that connector inactive, so entries for a later kind can be written before its module exists.
- When the library's copy of `file` has a different first line than `description`, or a later `UPDATE` than `checked_against`, the entry still applies and the part is listed by `./formblocks cli` as "override to recheck".
- Overrides change the connectors' cache key, so editing the file recomputes only the parts it names, and the parts that use the files it names.

## The overlap check

The coarse check named the overlap check in `spec/NAMES.md`; what the person sees of it is in `spec/SPEC.md` section 8. Optional, off by default, with a switch in the window and a flag on the commands. It is the first thing dropped if the calendar slips (development plan, Phase 5).

### What it compares

- Each part gets a body box: the bounding box, in part coordinates, of its triangles that do not come from a stud primitive (the walk knows which do). Studs are left out because a seated stud stands inside the cavity of the part above, and counting it would make every seated pair collide. For the examples: 3001, x -40 to 40, y 0 to 24, z -20 to 20; 3023b, x -20 to 20, y 0 to 8, z -10 to 10; 3068b, x -20 to 20, y 0 to 8, z -20 to 20; 3039, x -20 to 20, y 0 to 24, z -30 to 10 [PART].
- Each part also gets body slabs, decided in 0.4.0: the same triangles cut into horizontal slabs 4 LDU thick, counted up from the bottom plane, each slab the x and z extent of the triangles clipped to it, and neighbouring slabs with the same extent joined into one. A brick, a plate or a tile has one slab, its body box; a slope's slabs step down under its sloped face, so the wedge of open air above the face is no longer solid. 3039 has five: x -20 to 20 in each, z from -30 at y 16 to 24 up to -14 at y 0 to 4, each to z = 10.
- Each box and slab is shrunk by 0.5 LDU on every side (a slab's top and bottom only where they are the body box's), so parts that touch face to face, as a seated brick on a brick or two bricks side by side, do not collide.
- The boxes are placed by their placement as oriented boxes. The dragged part's body box is tested first against the body boxes of placements found near it in the spatial hash with the separating axis test for two oriented boxes (the three face axes of each and the nine cross products); when two body boxes overlap, every slab of one is tested against every slab of the other, and the pair overlaps only when two slabs do. The depth reported is the deepest of those slab overlaps.
- Before and after, on the 2026-10 library: the sample car `models/car.ldr` went from 21 overlapping pairs to 20 (the seat 4079, whose back leans out over the plate 3021 beside it, no longer counts, and the steering wheel in the windscreen 3823 went from 13.7 to 7.5 LDU, what is left being the cavity under the windscreen's base); the house of the driving pack's example stays at 0; a 1 x 1 plate held in the open space over the face of a 3039 is no longer flagged (it was 7 LDU), and one that cuts into the face still is.
- With the check on, a pose (snapped or on the grid) whose box overlaps another is not taken: the ghost keeps the last pose it had that did not overlap and is marked as blocked while the pointer stays over the overlapping place, so a drop never makes an overlap (`spec/SPEC.md` section 4.2). With it off, nothing is tested.
- Since 0.5.0 the box and slabs are the quick first test and the outline for nested pairs; overlap is decided by real solids (SPEC.md 8.2), so resting no longer lifts a part out of a hollow.

### Why it can be wrong

- A slab is solid across its whole extent. The space above a slope's face is followed only to within one slab, 4 LDU; the inside of an arch, a tyre's hole, the cavity under a part, the space under a bracket's arm or inside a hollow part all still count as solid, because a slab's extent spans the walls on both sides, so a part fitted there legitimately is flagged. The 20 pairs left on the sample car are all of this kind: rims inside tyres, wheel pins inside rims, mudguards over tyres, hinge lugs inside their partners, the seat's back against the roof holder's frame, and the steering wheel under the windscreen.
- Parts placed inside another's cavity on purpose, such as a small part tucked inside a hollow brick, are flagged.
- A part turned at an angle that is not a multiple of 90 degrees has a box much larger than its shape; the oriented test helps but a long diagonal part still over-reports.
- Studs are not in the boxes, so a stud pushed into a solid face is not found here; the blocked-stud test of the snapping rule finds the common case on the bottom plane only.
- It never reports parts that would not physically fit for reasons below 0.5 LDU.

## Compatibility between kinds

Decided in 0.5.0. Which kinds pair is declared by each module (`mates_with`) and made symmetric by the registry; nothing else pairs. The ground is a `stud` lattice, so only kinds that pair with `stud` ever seat on it.

| Kind | Mates with | Axes | Correction | Freedom left | Taken when seated |
| --- | --- | --- | --- | --- | --- |
| `stud` | `anti_stud` | opposed | point to point | spin, 90 degrees | whole |
| `anti_stud` | `stud` | opposed | point to point | spin, 90 degrees | whole |
| `clip` | `bar` | parallel either way | onto the bar's line, at a grid step along it | hinge about the bar | whole |
| `bar` | `clip` | parallel either way | as for `clip`, seen from the bar | hinge about the bar | by stretches |
| `hinge_click_1` | `hinge_click_2` | parallel either way | point to point | hinge | whole |
| `hinge_plate_2` | `hinge_plate_3` | parallel either way | point to point | hinge | whole |
| `hinge_arm_2` | `hinge_arm_3` | parallel either way | point to point | hinge | whole |
| `hinge_brick_top` | `hinge_brick_base` | parallel either way | point to point | hinge | whole |
| `hinge_swivel_top` | `hinge_swivel_base` | parallel either way | point to point | hinge | whole |
| `pin`, `pin_friction` | `pin_hole` | parallel either way | onto the hole's line, the collar at its face or 10 LDU steps further in | hinge about the pin | by stretches |
| `pin_hole` | `pin`, `pin_friction`, `axle` | parallel either way | as seen from the shaft | hinge | whole |
| `axle` | `axle_hole`, `pin_hole` | parallel either way; crosses a whole number of quarter turns apart for `axle_hole` | onto the hole's line, at a grid step from the axle's middle | slide in an axle hole, hinge in a pin hole | by stretches |
| `axle_hole` | `axle` | as for `axle` | as seen from the axle | slide | whole |
| `ball` | `ball_socket` | none | centre to centre, radii within 0.6 LDU | ball, a turn about the centre | whole |
| `ball_socket` | `ball` | none | as seen from the ball | ball | whole |
| `turntable_4_base`, `turntable_2_base`, `turntable_flat_4_base` | the top of the same family | parallel either way | point to point | hinge about y | whole |

The `axle_hole` row and the three above it were added in 0.6.0 with the pin and axle modules; "Pins and axles", "Compatibility of pins and axles", gives their reasons and what they leave unpaired. No pair crosses between the stud, clip, hinge and shaft families: a pin does not go into an anti-stud or a stud tube, a bar of 8 LDU does not go into a pin hole of 12, and a clip does not grip a pin or an axle. The two ball rows were added in 0.13.0 ("Ball joints"); a ball pairs with nothing but a socket.

Not paired, on purpose:

- A clip does not take a stud: a stud is 12 LDU across and a clip holds 8.
- A bar does not go into an anti-stud. A bar of 8 LDU does fit some round receptacles, the inside of an open stud (`stud2.dat`, inner radius 4) and holes made for bars; that is a later pair, `bar` with a bar hole, once those holes are found from geometry.
- Halves of different hinge families never pair, even where a half of one would come near a half of another; their sizes differ (see "Three families").
- A clip does not grip a hinge finger, a plate's edge or a rod of another size; the library's `clip4.dat`, made for a sign and a click hinge, is left out for that reason (see "Deriving clips").

A part may carry connectors of several kinds, and one drop may join pairs of several kinds at once: a plate with a clip seated both on a stud below and on a bar beside it counts every pair in `n(d)`.

## Left for later

What 0.6.0 does not model, each a later module registered with the service, written into this document first. Pins, pin holes, axles and axle holes, the first two items of this list until 0.5.0, are modelled since 0.6.0 ("Pins and axles"); its "Still left for later" lists what those kinds leave out.

- Ball joints were here until 0.13.0; "Ball joints" models joint-8 balls and sockets, and the larger balls of other systems are still to come.
- A bar into a hole made for it or into an open stud (see "Compatibility between kinds").
- Hinge turning limits, the click positions of click hinges (the 22.5 degree steps of the dual finger read in "Deriving hinge halves"), and hinges of the larger scale.
- Flexible parts: hoses, strings and chains.
- Gears meshing, pins and holes of other systems of sizes, friction as a held angle and the click steps of axle connectors (see "Pins and axles", "Still left for later").
- A side of more than one direction: a bar whose part lies on two opposite sides, or a clip whose body does not lie straight behind its opening (see "Deriving bars", "Where it will be wrong").

## The optional shadow library

Since 0.10.0 a person may add a third-party shadow library of connection data, a folder of `.dat` files beside `parts` and `p` that carry `0 !LDCAD SNAP_...` lines. It is never bundled, never fetched by an agent and never read until the person fetches it with the consent its card shows (Preferences, Library and agents) or chooses a folder of theirs. `app/connect/shadow.py` reads it; `app/services/shadow_host.py` finds, fetches and forgets it.

### When it is read

Only when it is installed, and only for a part the shadow library has a file for: a model whose parts it does not cover derives exactly as without it. For a covered part the service walks the part's own subfile lines and reads the shadow file of the part and of every file it uses, in the part's axes, so data given for a primitive (`p/`) reaches every part that uses it. Its connectors are added to the ones FormBlocks derives before the kinds settle, so a pin hole or an axle both give joins into one; nothing FormBlocks derives is taken away. The cache keys of covered parts and the spatial hashes carry the shadow library's stamp, so installing, changing or removing it derives again.

### What it maps

| Shadow line | Becomes |
| --- | --- |
| `SNAP_CYL` with an `A` section, male | `axle`, its cross from the snap's X axis |
| `SNAP_CYL` with an `A` section, female | `axle_hole` |
| `SNAP_CYL` of `R` sections, male, radius 3.5 to 4.5 | `bar` |
| `SNAP_CYL` of `R` sections, female, radius 5.5 to 6.5, at least 10 LDU | `pin_hole` |
| `SNAP_CLP` of radius 3.5 to 4.5 | `clip`, no opening direction |
| `SNAP_SPH` of radius 2 to 20, male; female | `ball`; `ball_socket`, at its position, the radius as its length (added in 0.13.0) |
| `SNAP_INCL` | the snaps of the file it names, at its position, for each place of its grid |
| `SNAP_CLEAR` | no snaps from the files below it, or only those of the `id` it names |
| `SNAP_FGR`, `SNAP_GEN` and every other cylinder | nothing; counted as skipped |

A cylinder runs along the snap's Y axis from `pos`, or about it with `center=true`; `grid` repeats a snap across its X and Z axes, `C` centring a count. Studs and anti-studs stay FormBlocks' own, which already derive well.

### Where it will be wrong

The shadow library is made and kept by others. It can lag behind the parts library, may or may not be maintained, and a change on its side can break or change how parts connect; that is on its maintainers, and the window says so beside it. FormBlocks was written without reading its files: the mapping above follows the line syntax alone and is checked against test files of our own, so a part whose shadow data means something else is drawn with the connectors listed and no more. Removing the library returns every part to FormBlocks' own connections.

## Adding a kind

A connector kind is a module that registers itself with the connection service. The service never names a kind; adding a pin, an axle, a clip or a hinge adds a module and, where needed, override entries, and changes nothing else.

### Where modules live

- `backend/app/connect/kinds/`, one module per kind or per family of kinds (`stud.py` registers `stud` and `anti_stud`). The service imports every module in that package at start, the way the engine finds its routers, and each module calls `register(...)` once.
- A module's data (its primitive lists, its tolerances) sits beside it as JSON, so a list can be corrected without touching code.

### What a module provides

| Member | Purpose |
| --- | --- |
| `name` | The kind's name, as written in connectors and overrides. |
| `mates_with` | The kinds it pairs with. The service makes the pairing symmetric. |
| `claims(file_name)` | True for the primitive files that are this kind's connectors (`stud.dat` for `stud`, the tube list for `anti_stud`). The walk does not descend into a claimed file. |
| `from_reference(file_name, M)` | The connectors one claimed reference makes, in part coordinates, given the accumulated transform. Rule T is this hook for `anti_stud`; the stud walk is this hook for `stud`. |
| `settle(mesh, own)` | Optional. Corrects the connectors this kind's `from_reference` made, once the walk is over and the bottom plane is known, before any `from_mesh`; it may move or drop them. The last step of rule T (a tube's free end moved down to the bottom plane, or dropped when higher) is this hook for `anti_stud`, because the bottom plane is not known while the walk runs. Without it a kind's connectors stay as the walk made them. |
| `from_mesh(mesh, connectors)` | Optional. Connectors found from the whole flattened part after the walk. Rule G is this hook for `anti_stud`. |
| `version`, `body` | The kind's version, part of the cache key (see "Caching and inspection"); and whether the triangles of files it claims count in the overlap check's body box (false for studs, true for tubes). |
| `mate(a, b)` | Given `a` of this kind and `b` of a kind in `mates_with`, both in model coordinates: `None`, or a mate: the rigid correction (rotation and translation) that brings `a` onto `b`, the residual distance, and the freedom left. Added in 0.5.0: a mate may also say where along a sliding partner it sits (`at`, in LDU from the partner's `position`) and half the stretch it takes there (`span`), which is how a bar is shared between clips. |
| `takes_step` | Added in 0.5.0. When true, `mate(a, b, step)` is also given the grid step's across value, for kinds whose seat moves in grid steps (`clip` and `bar`). The snap passes it when proposing a seat and passes 0, no step, when counting pairs. |
| `spans` | Added in 0.5.0. When true, a connector of the kind is a segment from `position` along `axis` for `length` (`bar`), so the snap measures reach and mating distance to the segment, keeps it by its whole length, and takes it stretch by stretch. |

### Freedom

A mate reports what motion the pair still allows, and the snapping rule uses it only to decide which turns the person may make about the anchor:

- `spin(step)`: turning about the shared axis in steps (90 degrees for a stud on a grid of studs; 0 for free turning).
- `slide(min, max)`: sliding along the shared axis, using `length`.
- `hinge(axis, min, max)`: turning about a given axis within limits, using `ref`.
- `ball`: turning every way about the shared point, added in 0.13.0 for ball joints.
- `fixed`.

### How the service uses a module

- The walk asks every registered module `claims` for each reference and calls `from_reference` on the ones that claim it; then it calls each module's `settle` with its own connectors, then each `from_mesh`; then connectors of one kind closer than 0.5 LDU are merged, the walk's first; then the part's own override entry applies.
- Candidate pairs come from the registered pairings, the reach, and `mate`; counting, blocked tests, tie-breaking and hysteresis stay as in "Snapping while a part is dragged". A module may add a blocked test of its own through an optional `blocks(connector, other_part)` member; the stud module's blocked-stud test is that member.
- Overrides may name the new kind as soon as the module exists; entries written earlier become active then.
- The `ref` and `length` fields already exist in every connector, so later kinds need no change to the connector shape, the overrides format, or the cache.

### What a later kind must do first

Before a module's primitive list is written, its author reads the official primitive files it will claim, records their geometry in the module's notes as this document does for studs, and works at least three real parts through it. No list may be copied from another program's connection data.

## Caching and inspection

- A part's connectors are computed in the same walk that flattens its mesh and are stored with it in the cache in the data folder.
- The cache key is the library release and archive checksum [LDRAW], the part's file name, the hash of the overrides entries that the walk met for this part, and the version of each registered kind module. Any change to one of these recomputes only the parts it touches. The kinds count as one set, names and versions together: a kind given a new version, a kind added and a kind taken away each recompute every part, because any kind may claim files or read the mesh of any part (0.6.0's rule G on the body reads the stud kind's connectors, and a new kind's claims stop the walk descending).
- Per placement, connectors in model coordinates are computed on demand from the cached list and the placement's transform, and kept in the spatial hash until the placement changes.
- The catalogue command `part.connectors`, run as `./formblocks cli run part.connectors part=<part>` (there is no `cli connectors` subcommand), answers a part's connectors as the tables in "Worked examples" list them, with each one's `source`, the counts of each kind, the body box, the body slabs when there are more than one, and the footprint; the same command is the MCP tool `cmd_part_connectors`, read-only. It is how an override's author checks an entry, and how this document's examples can be checked once the engine exists.

## Sources

All read on 26 November 2026. Everything not marked with a key is FormBlocks' own design.

- [LDRAW] `spec/LDRAW.md` in this repository, which gives the ldraw.org source of each LDraw fact used here (units, axes, dimensions, line types, the transform, back-face culling, lookup, release names).
- [LIB] LDraw.org Official Parts Library Specifications, revision 2.4, 3 February 2023: the origin and stud orientation rule for parts. https://www.ldraw.org/article/512.html
- [PRIM] Primitives Reference, ldraw.org wiki: the names and descriptions of the stud, tube and underside primitives. https://wiki.ldraw.org/wiki/Primitives_Reference
- [PART] Official library files fetched one by one from `https://library.ldraw.org/library/official/parts/` and `https://library.ldraw.org/library/official/p/`. Parts and sub-parts: `3001.dat`, `s/3001s01.dat`, `3003.dat`, `s/3003s01.dat`, `s/3003s02.dat`, `3023.dat`, `3023b.dat`, `s/3023bs01.dat`, `3039.dat`, `s/3039s01.dat`, `3068b.dat`, `s/3068bs01.dat`.
  Primitives: `stud.dat`, `studa.dat`, `stud2.dat`, `stud3.dat`, `stud4.dat`, `stud4a.dat`, `stud4o.dat`, `stud6.dat`, `stud9.dat`, `stud10.dat`, `stud12.dat`, `stud13.dat`, `stud15.dat`, `stud16.dat`, `stud17.dat`, `stud17a.dat`, `stud23.dat`, `stud26.dat`, `studel.dat`, `studh.dat`, `studp01.dat`, `studx.dat`, `stud2s.dat`, `stud-logo.dat`, `stud2-logo.dat`, `ridge.dat`, `stug-1x2.dat`, `stug-2x2.dat`, `stug2-1x2.dat`, `box3u2p.dat`, `box3u4a.dat`, `box4.dat`, `box4-4a.dat`, `box4t.dat`, `box5.dat`, `4-4cyli.dat`, `4-4ring3.dat`, and the circle, disc and edge primitives these reference. All carry `0 !LICENSE Licensed under CC BY 4.0 : see CAreadme.txt`.
- [PRIM-M] Primitives Reference, ldraw.org wiki, read again on 27 November 2026 for its "Miscellaneous primitives" section: the entries under Arm, Click-lock, Clip, Handle and Hinge, and the cylinder entries (`n-fcyli`, `n-fcylo`, `n-fcylc`). https://wiki.ldraw.org/wiki/Primitives_Reference
- [PART-2] Official library files of the 2026-10 release, read on 27 November 2026 from the complete library unpacked on a check machine (never committed). Primitives: `clip1.dat` to `clip16.dat`, `clh1.dat` to `clh15.dat`, `clh2c.dat`, `clh3q.dat`, `clh5s.dat`, `clh6c.dat`, `clh6d.dat`, `clh6u.dat`, `clh-base.dat`, `clh-finger.dat`, `h1.dat`, `h2.dat`, `arm1.dat`, `arm2.dat`, `arm3.dat`, `phandle1.dat`, `phandle2.dat`, `handle.dat`, `handle2.dat`, `4-4cyli.dat`, `4-4cylo.dat`, `4-4cylc.dat` and the part-circle cylinders, cones and discs these reference. Parts and sub-parts: the ones the clip, bar and hinge examples name. Every file carries `0 !LICENSE Licensed under CC BY 4.0 : see CAreadme.txt`. The numbers were taken by a throwaway script kept outside the repository, which walked the files with the walk of this document.
- [PART-4] Official library files of the release in `complete.zip` as fetched on 12 December 2026, read from the complete library unpacked on a check machine (never committed). Primitives: `joint8ball.dat`, `joint8socket1.dat`, `joint8socket2.dat`, `joint8socket3.dat`, `8-8sphe.dat`. Parts: 14417, 14418, 14419, 14704, 3170, 22484, 63082 and the other parts counted in "Ball joints", "What the library gains"; the turntable parts and assembled files named in "Turntables"; the dimpled and round turntables `3404b`, `3404c`, `3404d`, `3404e` and their assembled files `3404bc01`, `3404bc02`, `3404cc01`, `3404cc02`, `3404dc01`, `3404dc02`, `3404ec01`, `3404ec02` (0.14.0); and the tow ball socket parts 3183a, 3183b, 3183c, 3730, 3491, 3779, 3613, 30396, 51482 and 6571, of which the six measured for the overrides are named in "Ball joints" and the rest were searched and not used (see "Ball joints", "Where it will be wrong"). Every file carries a CC BY 4.0 or CC BY 2.0 and CC BY 4.0 licence line. Counted by a throwaway script kept outside the repository that ran FormBlocks' own derivation over the parts that name these files.
- [ours] Hand arithmetic and a throwaway script, kept outside the repository and not part of FormBlocks, that walked the fetched files with the rules in this document; its output matched every number in the worked examples and the brick-on-brick snap table.

No program other than that script, and no other program's data, documentation or connection format, was used.
