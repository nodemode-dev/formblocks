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
