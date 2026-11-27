# FormBlocks viewport · HASHOUT log

Why the 3D view is the way it is. Newest entry first.

## The 3D library at FormCAD's version · 0.3.0 (package.json, package-lock.json)

The viewport draws with `three` 0.186.1, MIT, the exact version FormCAD pins, so the family's two 3D windows share one library and one set of examples (the orbit controls and the line helpers live under `three/examples/jsm`). It is a runtime dependency because the built window ships it.
