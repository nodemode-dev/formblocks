# LDraw in FormBlocks

What the FormBlocks engine needs in order to read and write LDraw files and to use the LDraw.org parts library. Every statement below was read on ldraw.org or its library and forum hosts on 26 November 2026, or was measured in an official library file fetched that day, and carries the key of its source in square brackets. The keys are listed under "Sources" at the foot. A statement marked [ours] is FormBlocks' own decision, not LDraw's. Anything that could not be confirmed is listed under "Not verified" and must not be built on until it is.

Version 0.1.0. Written for the Phase 2 (parts library) and Phase 3 (document) work in the development plan.

## Conventions in this document

- LDU is the LDraw unit. All lengths are in LDU unless a unit is named.
- Coordinates are written `(x, y, z)` in LDraw's own axes unless the text says "scene".
- File names are written as they appear in a type 1 line, so a sub-part may be written with a backslash, `s\3001s01.dat`, as the library writes it [PART].
