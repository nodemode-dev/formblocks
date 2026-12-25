# LDraw and Meshes

FormBlocks' models are LDraw files, and its parts are LDraw part files. Two engine packages handle them: `backend/app/ldraw/` reads and writes model files line by line (keeping what it does not understand), and `backend/app/mesh/` flattens a part and its sub-files into one mesh of triangles and edge lines, cached on disk and sent to the window as a compact binary buffer. `spec/LDRAW.md` is the specification for both.

## Layout

| Path | What lives there |
|---|---|
| `backend/app/ldraw/lines.py`, `header.py`, `meta.py`, `text.py`, `numbers.py`, `errors.py` | LDraw line types, headers, meta commands, text and number handling, readable errors |
| `backend/app/ldraw/model_file.py` | `read_model_file`, `new_model_file`, `write_model_file`: a model with its submodels, as `.ldr`, `.mpd` or the `.fblk` project |
| `backend/app/ldraw/mpd.py` | Multi-part documents: `0 FILE` sections, names, which submodels are reachable |
| `backend/app/ldraw/steps.py`, `bfc.py`, `colours.py`, `colour_table.py` | Steps, back-face culling, colours and the library's colour table (`LDConfig.ldr`) |
| `backend/app/ldraw/formblocks.py` | FormBlocks' own meta lines (hidden parts, cameras, lights and scene settings, animations and camera paths, pivots, the manual's look and layout), which other programs ignore |
| `backend/app/mesh/flatten.py`, `walk.py`, `transforms.py`, `piece.py` | Walking a part's sub-files and flattening them with their transforms |
| `backend/app/mesh/mesh.py`, `codec.py`, `finish.py`, `shared.py` | `PartMesh`, its byte layout, surface finishes, shared pieces |
| `backend/app/mesh/cache.py`, `cachekey.py` | The mesh cache in the data folder, keyed by the library update |
| `backend/app/mesh/scene.py`, `ray.py`, `colours.py`, `sources.py` | Scene assembly, picking rays, colour groups, where a part's files are found |
| `backend/app/mesh/FORMAT.md` | The mesh byte layout (version 1, magic `FBMH`) |
| `frontend/src/view/mesh-format.ts`, `model-scene.ts`, `batch.ts`, `materials.ts`, `smooth-normals.ts` | The window reading meshes into WebGL buffers, batching, materials, smooth shading |

## How it works

A model file is a list of records: part references with colour, place and rotation, steps, submodels and meta lines. A model refers to parts by number and never holds a library part's lines, so a model is small and opens in any LDraw program that has the library. The `.fblk` project is the same text plus FormBlocks' meta lines. A part the library lacks is kept in the model, listed as missing and drawn as a marked box.

When the window needs a part, the engine flattens it once (the walk also finds its connectors · see [[Connections-and-Snapping]]), writes it to the cache keyed by the library update and the quality, and serves the buffer. Coordinates are already in the scene's axes (+Y up, 1 unit = 1 LDU), so the window takes typed-array views on the buffer without copying.

## The contract

1. Unknown lines in a model are kept and written back; nothing in a file is dropped silently.
2. FormBlocks' own data goes in its meta lines; `.ldr` and `.mpd` saves stay readable by other LDraw programs (hidden parts are written like all others; which parts are hidden, the grid, the plan and the parts bin are left out; cameras, lights, scene settings, animations, camera paths, pivots and the manual are kept). A model that uses none of the newer things is written byte for byte as before.
3. A change to the mesh layout bumps its version in `backend/app/mesh/FORMAT.md` and the cache key, and the window's reader changes with it.
4. Texture numbers after the points of a triangle or quad line are kept when written back (v0.26.0).

## Gotchas

- A file that starts with a `0 FILE` line takes its title from the next line (v0.26.0).
- The first use of a library reads every part file once to build the index; later starts reuse it.

## Related

[[Parts-Library]] · [[Connections-and-Snapping]] · [[Manual-Files]]
