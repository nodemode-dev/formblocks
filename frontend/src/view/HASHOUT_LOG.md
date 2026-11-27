# FormBlocks viewport · HASHOUT log

Why the 3D view is the way it is. Newest entry first.

## The mesh bytes become views, not copies · 0.3.0 (mesh-format.ts)

`decodeMesh` reads layout version 1 of `backend/app/mesh/FORMAT.md` and refuses the whole buffer on any failed check (magic, version, header length, the total at offset 60 against the buffer and against the sum of the sections), never reading a part of it. Every section starts on a multiple of 4, so each array is a typed-array view on the fetched buffer with no copy. Those views use the machine's byte order; every machine the desktop shell runs on is little-endian, which is the layout's order, so no swap is written. The optional lines and their control points are decoded even though the first viewport does not draw them, so the decoder is the whole layout and nothing else has to read the bytes again. Checked with Node on the engine's mesh of 4315: 800 triangles, bounds -40, -8, -10 to 40, 4, 18, and a buffer cut by 4 bytes is refused.

## The 3D library's types at FormCAD's version · 0.3.0 (package.json, package-lock.json)

`@types/three` 0.186.0, MIT, as FormCAD has it: the type package lags the library by its patch number, and 0.186.0 is the one written for the 0.186 line. A development dependency only, since the types are erased by the build.

## The 3D library at FormCAD's version · 0.3.0 (package.json, package-lock.json)

The viewport draws with `three` 0.186.1, MIT, the exact version FormCAD pins, so the family's two 3D windows share one library and one set of examples (the orbit controls and the line helpers live under `three/examples/jsm`). It is a runtime dependency because the built window ships it.
