---
name: add-connector-kind
description: Adds a connector kind to FormBlocks' connection model as a module that registers itself in backend/app/connect/kinds/, with its data beside it as JSON. Use when adding a joint beyond studs, anti-studs, clips, bars, the hinge families, pins and axles, such as ball joints or gears, when correcting the primitive list of an existing kind, or when a part's connectors come out wrong.
---

# Add a connector kind

Load `sub-skills/laws-and-logs/SUB-SKILL.md` and `sub-skills/clean-room-and-spec/SUB-SKILL.md` first. The mechanics are `spec/CONNECTIONS.md`, "Adding a kind"; this page is the working order. The connection service never names a kind: adding one adds a module, and changes nothing in the service, the connector shape, the overrides format or the cache.

## Before any code

1. Write the kind into `spec/CONNECTIONS.md` first, in its own commit: what it is, what it mates with, the freedom a mate leaves, how it is found in a part's geometry.
2. Read the official primitive files the kind will claim, from the library (`FORMBLOCKS_LDRAW_DIR` on a check machine, `sub-skills/parts-library-and-scratch/SUB-SKILL.md`), and record their geometry in your own words, as `spec/CONNECTIONS.md` does for studs.
3. Work at least three real parts through the rule by hand before writing the module, and keep the numbers for the check below.
4. Never copy a primitive list, a tolerance or a connection table from another program's data; the list comes from reading the library's own primitives.

## Where the module lives

- `backend/app/connect/kinds/[kind].py`, one module per kind or per family of kinds (`pin.py` holds three pin kinds, `axle.py` two, and `_shaft.py` is the measuring they share). `kinds.load()` imports every module in the package whose name does not start with `_`, in name order, so no list is edited anywhere.
- The module's data (primitive file names, tolerances) sits beside it as `[kind].json` and is read when the module loads, so a list can be corrected without touching code. A data file that cannot be read stops the engine with a sentence naming the file.
- At the end of the module, one call per kind: `PIN = register(PinKind())`.

## What the module provides

A subclass of `Kind` from `backend/app/connect/kinds/__init__.py`:

| Member | Purpose |
| --- | --- |
| `name` | The kind's name: lower case letters, digits and `_`. `register` refuses anything else, and refuses a second module registering the same name. |
| `mates_with` | The kinds it pairs with; the registry makes pairing symmetric. |
| `version` | Part of the connector cache key. Raise it whenever the kind's rule or data changes, so cached parts are derived again. |
| `body` | Whether the triangles of files it claims count in the overlap check's body box. |
| `claims(file_name)` | True for the primitive files that are this kind's connectors; the walk does not descend into a claimed file. |
| `from_reference(file_name, transform)` | The connectors one claimed reference makes, in part coordinates. |
| `settle(mesh, own)` | Optional: correct this kind's connectors once the walk is over and the bottom plane is known. |
| `from_mesh(mesh, connectors)` | Optional: connectors found from the whole flattened part. |
| `mate(a, b)` | `None`, or a `Mate`: the correction that brings `a` onto `b`, the residual, and the `Freedom` left (`Freedom.spin`, `slide`, `hinge` or `fixed`). `axial_mate` covers round connectors on a shared axis. |
| `blocks(connector, other)` | Optional: a blocked test of the kind's own, as the stud's blocked-stud test is. |
| `line` | True when the connector is a line, not a facing: its axis has no sign, the mate compares lines (clips, bars and hinge halves). |
| `takes_step` | True when the seat moves in grid steps: `mate(a, b, step)` is then also given the grid step's across value, and gets 0 when pairs are only being counted. |
| `spans` | True when a connector is a segment from `position` along `axis` for `length` (a bar): reach and mating distance are measured to the segment, the spatial hash keeps it by every cell it passes, and it is taken stretch by stretch. A `Mate` then says where along the partner it sits (`at`) and half the stretch it takes (`span`). |

`kinds/clip.py` (clip and bar) and `kinds/hinge.py` (the five hinge families, three read from primitives and two from overrides only) are the worked examples; each has its numbers in `clip.json` or `hinge.json`. `mates_with` is declared once per kind and the registry makes it symmetric, so a half pairs only with the other half of its own family.

`kinds/pin.py` (`pin`, `pin_friction`, `pin_hole`) and `kinds/axle.py` (`axle`, `axle_hole`), with `_shaft.py` for what they share, are the worked examples of a kind built in two passes. No primitive draws a whole hole, so `claims` and `from_reference` make one piece per open face (a face point and the inward direction), and `settle` joins the pieces once the walk is over: two faces that look at each other on one line, nearest first and at most `max_depth` apart, become one hole; a face left alone has its bore probed for its depth. A hole is a point with a depth: its `position` is the middle of the bore, its `axis` runs along it, its `length` is the depth from face to face, and the mate puts a pin's collar at the hole's near face, half the depth from `position` (`spec/CONNECTIONS.md`, "The mate of a pin in a hole"). A pin or an axle is a segment (`spans`), so a long one can take two holes.

`version` is read from the top of the kind's JSON file (`"version"` in `pin.json`, `axle.json`, `clip.json`), not written in the module: raise it there in the same commit whenever the kind's rule or its data changes, and every cached part is derived again.

Connectors already carry `ref` (for kinds whose turn about the axis matters) and `length` (for kinds that slide), so the connector shape does not change.

## Overrides

`backend/app/connect/overrides.json` corrects the derivation for single parts. Entries may name the new kind as soon as the module exists. Each entry changes the cache key of the parts it touches.

## Check

1. Selfcheck: `backend/venv/bin/python backend/formblocks_engine.py --selfcheck` imports the kinds.
2. With a library in reach, `./formblocks cli run part.connectors part=[number]` for each part you worked by hand: the counts, positions, axes and `source` must match your numbers. Run it with a throwaway data folder (`--settings-dir ''`) so no old cache answers.
3. Place two parts that should mate with `part.fit` and `part.place` and read `seated` and `joined`; run `overlap.check`.
4. Check the stud kind still answers as before: `part.connectors` for `3001` gives 8 studs and 11 anti-studs, as `spec/CONNECTIONS.md` Example 1 works out. `part.connectors` takes `kind` to list one kind, and its counts always cover every kind.
5. A mate that is a line needs the half turned first: snapping never turns a part. Check a pair with `part.fit` once turned and once not, as `spec/CONNECTIONS.md`, "Worked snaps: a clip along a bar, and hinge halves", does, and read `seated`.
6. Log the kind, its sources and the parts you checked in `backend/app/connect/HASHOUT_LOG.md`, in the same commit as the module.
