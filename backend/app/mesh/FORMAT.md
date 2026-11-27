# The part mesh byte layout

Version 1, introduced in 0.2.0. `PartMesh.to_bytes()` writes it, `PartMesh.from_bytes()` reads it, the engine stores it in its mesh cache and serves it to the window, and the window reads it straight into typed arrays.

## Rules

- Every number is little-endian.
- `f32` is an IEEE 754 single, `i32` and `u32` are 32-bit integers, `u16` 16-bit, `u8` one byte.
- Every section starts at an offset that is a multiple of 4, so the window can take a `Float32Array`, `Int32Array` or `Uint32Array` view on the buffer at that offset without copying. A section whose length is not a multiple of 4 is followed by zero bytes up to the next multiple of 4.
- Coordinates are in the scene's axes, right-handed with +Y up, in LDraw units (1 scene unit is 1 LDU); the half turn from LDraw's axes has already been applied. The window never converts again.
- Triangles are counter-clockwise seen from outside; a normal points outward.

## Header (64 bytes)

| Offset | Type | Field |
| --- | --- | --- |
| 0 | 4 bytes | magic, the ASCII text `FBMH` |
| 4 | u16 | layout version, `1` |
| 6 | u16 | header length in bytes, `64` |
| 8 | u32 | `T`, the number of triangles |
| 12 | u32 | `E`, the number of edge line segments |
| 16 | u32 | `O`, the number of optional line segments |
| 20 | u32 | `G`, the number of colour groups |
| 24 | u32 | `N`, the length of the part name in bytes |
| 28 | u32 | `W`, the length of the warnings text in bytes |
| 32 | 6 x f32 | bounds: minimum x, y, z, then maximum x, y, z |
| 56 | u32 | quality: `0` standard, `1` low, `2` high |
| 60 | u32 | the length of the whole buffer in bytes, header included |

## Sections, in this order, starting at byte 64

| Section | Type | Count | Meaning |
| --- | --- | --- | --- |
| groups | i32, u32, u32 | `G` x 3 | one run of triangles in one colour: colour code, first triangle, number of triangles |
| positions | f32 | `T` x 9 | three corners per triangle, x y z each |
| normals | f32 | `T` x 9 | the triangle's flat normal, repeated for each of its three corners |
| colours | i32 | `T` | the triangle's colour code |
| edges | f32 | `E` x 6 | two ends per segment, x y z each |
| edge colours | i32 | `E` | the segment's colour code |
| optional edges | f32 | `O` x 6 | the two ends of the drawn segment |
| optional controls | f32 | `O` x 6 | the two control points of the same segment |
| optional colours | i32 | `O` | the segment's colour code |
| two-sided | u8 | `T`, padded to 4 | `1` when the triangle must be drawn without culling, with its normal turned toward the viewer; `0` otherwise |
| name | UTF-8 | `N`, padded to 4 | the part as it was asked for, such as `3001` |
| warnings | UTF-8 | `W`, padded to 4 | lines separated by a line feed, empty when there are none |

The buffer ends after the warnings and its length equals the value at offset 60.

## Offsets

With `pad(n)` the smallest multiple of 4 that is at least `n`, each section starts where the one before it ends:

| Section | Starts at | Length in bytes |
| --- | --- | --- |
| groups | `64` | `12 G` |
| positions | `64 + 12 G` | `36 T` |
| normals | positions + `36 T` | `36 T` |
| colours | normals + `36 T` | `4 T` |
| edges | colours + `4 T` | `24 E` |
| edge colours | edges + `24 E` | `4 E` |
| optional edges | edge colours + `4 E` | `24 O` |
| optional controls | optional edges + `24 O` | `24 O` |
| optional colours | optional controls + `24 O` | `4 O` |
| two-sided | optional colours + `4 O` | `pad(T)` |
| name | two-sided + `pad(T)` | `pad(N)` |
| warnings | name + `pad(N)` | `pad(W)` |

So the whole length is `64 + 12 G + 76 T + 28 E + 52 O + pad(T) + pad(N) + pad(W)`. For part 3001 today (`T` 700, `E` 472, `O` 224, `G` 1, name `3001.dat`, no warnings) that is 78,848 bytes.

## Colour codes

- `16`: the colour of the placement that uses the part.
- `24`: the edge colour of that placement's colour.
- Any other number: a fixed colour, either a code from the library's `LDConfig.ldr` or a direct colour `0x2RRGGBB`.

Triangles are sorted into runs: colour 16 first, then 24, then fixed colours in increasing order of code; the groups list those runs. Edge and optional segments are sorted the same way.

## Reading it

A reader checks the magic, the version, the header length and that the length at offset 60 equals the buffer's length and the sum of the sections; a buffer that fails any check is refused, never read in part. A later layout changes the version number; a reader refuses a version it does not know.
