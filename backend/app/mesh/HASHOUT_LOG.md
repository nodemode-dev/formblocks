# HASHOUT_LOG · backend/app/mesh

Reasons behind the part flattener and its cache, newest first. The rules it follows are in `spec/LDRAW.md` ("Back-face culling", "What the flattener does", "The one conversion to a +Y-up scene"); this log holds only the choices made while writing the code.

## A part that cannot be flattened names what is missing · 0.2.0 (errors.py)

`MeshError` carries the part asked for, a plain reason, and, when a file could not be found, the reference as it was written and the chain of files that led to it, so the person sees `s\3001s01.dat` and where it was named instead of a bare "not found". A missing sub-file anywhere in the tree fails the whole part rather than giving a mesh with a hole: an official part is complete, so a hole means a broken library, and a mesh with a hole would be cached and shown as if it were right. The model layer draws such a placement as a marked box, as `spec/LDRAW.md` asks for a reference it cannot find. `as_dict` is the shape the routers and the command line answer with.
