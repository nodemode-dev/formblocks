# HASHOUT_LOG · backend/app/mesh

Reasons behind the part flattener and its cache, newest first. The rules it follows are in `spec/LDRAW.md` ("Back-face culling", "What the flattener does", "The one conversion to a +Y-up scene"); this log holds only the choices made while writing the code.

## Colours 16 and 24 stay symbolic until a fixed colour is reached · 0.2.0 (colours.py)

A part is flattened with no colour of its own, so the mesh keeps 16 for "the colour the placement gives" and 24 for "that colour's edge", and the window fills both in per placement. Only a reference that fixes a colour (a white dot stud, an electric contact in colour 494) resolves the 16 and 24 below it, using `spec/LDRAW.md`'s rule: 16 takes the current colour, 24 its edge. The edge is a code read from `LDConfig.ldr` through the LDraw reader's colour table, whose `edge_code` turns an RGB edge into a direct colour, so every colour in the mesh stays one integer. The edge of 16 is 24 and the edge of 24 is 24, so a symbolic colour never turns into a made-up one. The format gives no edge for a direct colour or an undefined code (listed as not verified), so both take `0x2333333`, the `#333333` the library service shows for them. The table is read once per `LDConfig.ldr` size and time.

## The one conversion lives here, applied once at the end of a flatten · 0.2.0 (scene.py)

The lead's brief asks for meshes in the scene's +Y-up axes, and `spec/LDRAW.md` asks that the half turn about X, `(x, y, z) -> (x, -y, -z)`, is applied in one place in the engine. That place is `to_scene`, called once on the finished arrays of a part, after the walk, so the walk itself, the winding rule and every placement inside a part stay in LDraw axes exactly as the specification writes them. Since the turn has determinant +1 it keeps every winding and every outward normal; negating y alone would mirror. The same matrix is its own inverse, so `from_scene` is the turn again; it is the inverse the window's picks and drag rays pass through. A model's placements are the document lane's to convert with `M' = C M C`; this module only owns the matrix.

## A placement as a rotation and an offset · 0.2.0 (transforms.py)

A type 1 line is kept as its 3 by 3 matrix and its position rather than a 4 by 4, because every use here is "turn these points, then move them", done on a whole array at once (`points @ R.T + t`), and the bottom row of the 4 by 4 is always `0 0 0 1`. The determinant answers the two questions `spec/LDRAW.md` asks of a reference: singular (within 1e-9, the threshold the reader's warnings use) and mirroring (negative). Arithmetic is in float64 throughout the walk and narrowed to float32 only at the end, so a part nested five levels deep does not gather rounding from each level.

## A part that cannot be flattened names what is missing · 0.2.0 (errors.py)

`MeshError` carries the part asked for, a plain reason, and, when a file could not be found, the reference as it was written and the chain of files that led to it, so the person sees `s\3001s01.dat` and where it was named instead of a bare "not found". A missing sub-file anywhere in the tree fails the whole part rather than giving a mesh with a hole: an official part is complete, so a hole means a broken library, and a mesh with a hole would be cached and shown as if it were right. The model layer draws such a placement as a marked box, as `spec/LDRAW.md` asks for a reference it cannot find. `as_dict` is the shape the routers and the command line answer with.
