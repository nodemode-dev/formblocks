# Hashout log · backend/app/connect

Reasons behind the connection service, newest first. The rules themselves are in `spec/CONNECTIONS.md`; this log holds the choices made while writing the code and the places where the specification was silent or had to be read one way.

## The connector record · 0.2.0 (connector.py)

`Connector` holds the six fields of "What a connector is" and nothing else. `make` is the only way one is built, so the rounding the specification asks for (positions to 0.001 LDU, axes normalised) happens in one place; axes are also rounded to nine places so a turned axis reads `(0, 1, 0)` and not `(1e-17, 1, 0)`. The sort key is kind, then y, then z, then x, as written. `merge` drops a connector within 0.5 LDU of one of the same kind already kept, through a hash of 0.5 LDU cells so a 48 by 48 baseplate's 2,304 studs merge in linear time. `from_dict` is shared by the overrides file and the disk cache and says which field is wrong. `opposed` is the mating test on axes (`dot <= -cos 5 degrees`).

## Vectors and matrices as small tuples · 0.2.0 (vec.py, __init__.py)

The connection service works on 3 by 3 matrices and points, a few hundred at a time, so it uses tuples and plain functions instead of an array library; the package then imports nothing outside the standard library and can run in the command line and in the MCP server without the engine's mesh dependencies. Matrices are row-major in the order an LDraw type 1 line writes them (`a b c d e f g h i`), so a matrix read from a file goes in unchanged. `Pose` is a rotation and a translation, the 4 by 4 transform `P` of the specification without its constant last row. `rotation_about` makes a quarter turn with exact sines and cosines and snaps entries within 1e-9 of 0 or 1, so four quarter turns give the identity exactly and a turned part's connectors stay on whole LDU. A positive quarter turn about `(0, 1, 0)` maps `(x, z)` to `(z, -x)`, the turn the specification's snap table uses.
