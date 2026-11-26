# LDraw in FormBlocks

What the FormBlocks engine needs in order to read and write LDraw files and to use the LDraw.org parts library. Every statement below was read on ldraw.org or its library and forum hosts on 26 November 2026, or was measured in an official library file fetched that day, and carries the key of its source in square brackets. The keys are listed under "Sources" at the foot. A statement marked [ours] is FormBlocks' own decision, not LDraw's. Anything that could not be confirmed is listed under "Not verified" and must not be built on until it is.

Version 0.1.0. Written for the Phase 2 (parts library) and Phase 3 (document) work in the development plan.

## Conventions in this document

- LDU is the LDraw unit. All lengths are in LDU unless a unit is named.
- Coordinates are written `(x, y, z)` in LDraw's own axes unless the text says "scene".
- File names are written as they appear in a type 1 line, so a sub-part may be written with a backslash, `s\3001s01.dat`, as the library writes it [PART].

## Text and line structure

- Files carry the extension `.ldr` (the default), `.dat` or `.mpd` [FF]. Every file in the official parts library uses `.dat` [LIB].
- Files must be UTF-8, and a byte order mark must not appear [FF]. The reader still accepts a leading BOM and strips it, because files written by older programs exist [ours].
- One command per line, no line length limit; optional leading whitespace, then whitespace-separated tokens [FF]. Lines end with CR LF; files with LF alone should also be read [FF]. The writer emits CR LF [ours]. The library itself ships CR LF text: `CAreadme.txt` as fetched is CR LF [CA].
- The first token is the line type. A line whose type is not valid is ignored [FF].
- In a type 1 line the file name is the rest of the line after the matrix: leading and trailing whitespace is ignored and the name is not split on spaces [FF]. Names should not exceed 255 characters and should avoid `&`, `#`, `|` and `?` [FF].
- File names are case-insensitive; official files are issued with lower-case names only [LIB]. Official part names are at most 25 characters and use `a-z`, `0-9`, `_` and `-` [LIB]. The resolver compares names in lower case and treats `\` and `/` as the same separator [ours]; the format's own examples use `\` (`s\subpart.dat`, `48\hires.dat`) [FF].
- META keywords are written in capitals [FF].

## The six line types

| Type | Form | Meaning |
| --- | --- | --- |
| 0 | `0 // <comment>` or `0 !<META> <parameters>` or `0 <META> <parameters>` | Comment or META command. `0 //` is the preferred comment form; a bare `0 <text>` comment is deprecated [FF]. |
| 1 | `1 <colour> x y z a b c d e f g h i <file>` | Reference to a sub-file, placed by the matrix and position [FF]. |
| 2 | `2 <colour> x1 y1 z1 x2 y2 z2` | A line, normally colour 24 [FF]. |
| 3 | `3 <colour> x1 y1 z1 x2 y2 z2 x3 y3 z3` | A filled triangle [FF]. |
| 4 | `4 <colour> x1 y1 z1 x2 y2 z2 x3 y3 z3 x4 y4 z4` | A filled quadrilateral [FF]. |
| 5 | `5 <colour> x1 y1 z1 x2 y2 z2 x3 y3 z3 x4 y4 z4` | An optional (conditional) line [FF]. |

Rules for each:

- Type 0. If the first line of a file is type 0, the rest of that line is the file's title, and this overrides any META reading of that line [FF].
- Type 1. The twelve numbers are the top three rows of a 4 by 4 transform written as `a b c x / d e f y / g h i z / 0 0 0 1`; a point `(u, v, w)` of the sub-file becomes `u' = a*u + b*v + c*w + x`, `v' = d*u + e*v + f*w + y`, `w' = g*u + h*v + i*w + z` [FF]. Colour 24 must never be used on a type 1 line [FF]. In official parts the matrix must not be singular and must not have a row or column of zeros [LIB].
- Type 2. Official parts use colour 24 on every type 2 and type 5 line [LIB].
- Type 3 and 4. Official parts must not colour a triangle or quadrilateral with 24 [LIB]. A quadrilateral's points are in order around its edge, in one plane, not a bow-tie, and not concave [FF]; official concave quads are split into triangles, and quads are coplanar within 3 degrees [LIB]. The flattener therefore splits a quad `p1 p2 p3 p4` into the triangles `p1 p2 p3` and `p1 p3 p4` [ours].
- Type 5. Points 1 and 2 are the line; points 3 and 4 are control points that are never drawn. The line is drawn only when the two control points, projected to the screen, fall on the same side of the projected line [FF].

## Units and axes

- Lengths are in LDraw units. 1 LDU is given as 1/64 inch and as 0.4 mm, and the specification says these real-world figures are approximations [FF].
- LDraw is right-handed with -Y up [FF]. So the top of a brick has the smaller y, and its underside the larger: part 3001 has its top face at y = 0 and its bottom at y = 24 [PART].
- In official parts with studs, the studs point up (-y) and underside tubes point down (+y); the origin is centred on the topmost group of studs, with the bottom of the studs at y = 0 [LIB]. Part 3001's eight studs stand on y = 0 at x = -30, -10, 10, 30 and z = -10, 10 [PART].
- The scene keeps the LDU as its unit: 1 scene unit is 1 LDU, so there is no scale factor anywhere [ours]. The 0.4 mm figure is used only where a real-world size is shown to the person [ours].

## The one conversion to a +Y-up scene

The window's 3D scene is right-handed with +Y up [ours, following the 3D library the family already uses]. LDraw coordinates become scene coordinates by a half turn about the X axis:

```
        | 1   0   0 |
    C = | 0  -1   0 |        (x, y, z)  ->  (x, -y, -z)
        | 0   0  -1 |
```

- `C` is a rotation (determinant +1) and is its own inverse [ours, by arithmetic]. It keeps every triangle's winding and every part's handedness.
- Negating y alone would also put up at +Y, but its determinant is -1: it would mirror every model and reverse every triangle's winding. It must not be used [ours, by arithmetic].
- Where it is applied, once: in the engine, in the single function that turns engine state into render data for the window. That function maps mesh vertex positions and normals by `p' = C p` and every placement's 4 by 4 transform by `M' = C M C`; because `C C` is the identity, `M' (C p) = C (M p)`, so a part's mesh and its placement stay consistent [ours]. Positions sent back by the window (a pick point, a drag ray) pass through the same function's inverse, which is again `C`, before any command sees them [ours].
- Everything else stays in LDraw axes: the document, the commands, files, the connection model, the command line and the MCP tools [ours]. The window never converts a second time [ours].
