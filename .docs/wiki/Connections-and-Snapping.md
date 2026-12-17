# Connections and Snapping

The connection service is what makes a part seat: it finds every part's connectors from the part's own shape (studs, anti-studs, clips and bars, hinge halves, pins and pin holes, axles and axle holes, balls and sockets, turntables), pairs compatible connectors while a part is held or dragged, and judges overlaps on real shapes. It lives in `backend/app/connect/`; its specification is `spec/CONNECTIONS.md`, and its reasons are in `backend/app/connect/HASHOUT_LOG.md`.

## Layout

| Path | What lives there |
|---|---|
| `backend/app/connect/service.py` | The service: connectors of a part (computed once with its mesh and cached), candidate pairs |
| `backend/app/connect/walk.py`, `derive.py`, `connector.py` | Walking a part's sub-files, asking each kind which primitives it claims, deriving connectors |
| `backend/app/connect/kinds/` | One module per kind with its data beside it: `stud.py`, `clip.py`, `hinge.py`, `pin.py`, `axle.py`, `ball.py` and their `.json` files; `_shaft.py`, `_probe.py` helpers |
| `backend/app/connect/snap.py`, `fit.py`, `grid.py`, `ground.py`, `held.py`, `support.py` | Snapping a held part, squaring up and settling, grid steps (Stud, Plate, Fine, Free), the ground lattice, what is under the pointer, what a part rests on |
| `backend/app/connect/overlap.py`, `solid.py`, `shape.py`, `spatial.py` | The overlap check on body boxes, slabs and real solids; the spatial hash |
| `backend/app/connect/overrides.json`, `overrides.py` | Corrections for parts whose shape the rules read wrongly |
| `backend/app/connect/shadow.py` | Connection data from the optional shadow library |
| `backend/app/connect/cache.py`, `report.py` | The connector cache and inspection |
| `backend/app/services/connect_host.py` | The engine's side of the service |
| `frontend/src/view/ghost.ts`, `join-marks.ts`, `turn-dial.ts`, `move-handles.ts` | The window's ghost, connection marks, the pivot dial and move handles |

## How it works

A part's connectors are found in the same walk that flattens its mesh: each kind module says which primitive files it claims and what connectors one reference makes, then may settle them and find more from the whole mesh. Connectors of one kind closer than 0.5 LDU merge. While a part is held, the snap proposes seats from the registered pairings within reach; each kind's `mate` returns the correction that brings one connector onto the other and the freedom left (spin in steps, slide, hinge within limits, ball, fixed). Snapping never turns a part. With no seat in reach the part falls back to the grid step.

The overlap check compares parts' real shapes: parts overlap when they cut more than 1 LDU into each other, and a part resting in a hollow it fits (a rim in its tyre) is a nested pair, counted apart. The status bar switches Snap, Overlap, Nested, Floor, Limits and Marks change how strict this is.

## The contract

1. A new kind is a module in `backend/app/connect/kinds/` that registers itself; the service never names a kind.
2. Before a module's primitive list is written, read the official primitive files, record their geometry, and work at least three real parts through it. Never copy another program's connection data.
3. A kind's `version` is part of the cache key: change it when its output changes, so cached connectors are rebuilt.
4. Corrections go in `overrides.json`, not in code.

## Gotchas

- A part turned off the 90 degree steps has a body box much larger than its shape; the solid test helps, but long diagonal parts can still over-report.
- Ball socket limits apply only to friction sockets, and the Limits switch turns them off (v0.26.0).
- Gears, flexible parts and hinge or beam limits are not built (`spec/CONNECTIONS.md`, Left for later).

## Related

[[Engine-and-Commands]] · [[LDraw-and-Meshes]] · [[Manual-Placing-and-Editing]]
