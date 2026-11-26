# HASHOUT_LOG · backend/app/mesh

Reasons behind the part flattener and its cache, newest first. The rules it follows are in `spec/LDRAW.md` ("Back-face culling", "What the flattener does", "The one conversion to a +Y-up scene"); this log holds only the choices made while writing the code.

## A placement as a rotation and an offset · 0.2.0 (transforms.py)

A type 1 line is kept as its 3 by 3 matrix and its position rather than a 4 by 4, because every use here is "turn these points, then move them", done on a whole array at once (`points @ R.T + t`), and the bottom row of the 4 by 4 is always `0 0 0 1`. The determinant answers the two questions `spec/LDRAW.md` asks of a reference: singular (within 1e-9, the threshold the reader's warnings use) and mirroring (negative). Arithmetic is in float64 throughout the walk and narrowed to float32 only at the end, so a part nested five levels deep does not gather rounding from each level.

## A part that cannot be flattened names what is missing · 0.2.0 (errors.py)

`MeshError` carries the part asked for, a plain reason, and, when a file could not be found, the reference as it was written and the chain of files that led to it, so the person sees `s\3001s01.dat` and where it was named instead of a bare "not found". A missing sub-file anywhere in the tree fails the whole part rather than giving a mesh with a hole: an official part is complete, so a hole means a broken library, and a mesh with a hole would be cached and shown as if it were right. The model layer draws such a placement as a marked box, as `spec/LDRAW.md` asks for a reference it cannot find. `as_dict` is the shape the routers and the command line answer with.
