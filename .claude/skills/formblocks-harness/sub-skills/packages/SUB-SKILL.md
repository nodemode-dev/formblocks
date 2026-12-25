---
name: packages
description: Maps FormBlocks' engine packages (ldraw, library, mesh, connect, the model in doc, the commands in cmd and the manual maker, then services, automation and routers), what each holds and the order they may depend on each other. Use before changing engine code, when deciding where new code belongs, when an import would point the wrong way, or when looking for the code behind a behaviour.
---

# The engine's packages

The engine in `backend/app/` is a stack of packages. Each may import from the ones below it and never from the ones above, so the LDraw reader can be used without a web server and the connection model without the window.

## Dependency order, bottom up

| Order | Package | Holds | May import |
| --- | --- | --- | --- |
| 1 | `ldraw/` | The LDraw reader and writer: lines, headers, colours and the colour table, MPD documents, steps, back-face culling, FormBlocks' own `!FORMBLOCKS` lines. | the standard library only |
| 1 | `core/` | Configuration (ports, the data folder, the dist folder), the guard and the window key, settings and the checks of the bigger ones (`panel_layout.py`, `my_panels.py`), `is_android`, `is_ios` and `is_mobile`, logging. | the standard library only (the guard is plain ASGI middleware) |
| 2 | `library/` | Finding a library folder, the consent-gated fetch and unpack, the manifest, the parts index and its search, categories, the colour table, the file resolver. | the standard library only; no web framework |
| 3 | `mesh/` | A part flattened into one mesh with numpy, cached in the data folder by library update, quality and part; `scene.py`, the one place -Y-up LDraw becomes the window's +Y-up scene. `FORMAT.md` describes the cache's file format. | `ldraw`, `library`, numpy |
| 3 | `connect/` | Connector kinds in `connect/kinds/` (each a module that registers itself; `stud.py` registers `stud` and `anti_stud`, its data in `stud.json`), deriving connectors, the spatial hash, snapping, the grid fallback, the overlap check, `overrides.json`. | `ldraw`, `library`; it walks parts itself and does not import `mesh` |
| 4 | `doc/` | The open model: submodels, steps and placements (`model.py`), the document with its lock, revision, view and undo history (`document.py`, `history.py`, `changes.py`), reading and writing files (`files.py`, `convert.py`), the parts list's tally and CSV (`partslist.py`), what else a model keeps (`camera.py`, `lights.py`, `scene.py`, `animations.py`, `manual_layout.py`), several open models (`tabs.py`), transforms and the JSON views. | `ldraw`, `core` |
| 5 | `manual/` | The building manual: steps to laid out pages, pictures asked of the window, the HTML and FormDesign writers (`sub-skills/manual-maker/SUB-SKILL.md`). | `doc`, `library`, `mesh`, `connect`, `services`; of `cmd` only the picture lock, the join helpers and `CommandError` |
| 5 | `cmd/` | The one command catalogue: `registry.py` (`@command`, `Param`, `CommandError`), `runner.py` (runs a command by its kind), `args.py` (shared checks), `fitting.py` (placing through the connection model), `placing.py` (drags and pointer rays) and one module per area in `cmd/commands/`. | `doc`, `library`, `connect`, `services` |
| 6 | `services/` | Long-lived holders: `library_host.py` (the one `LibraryService`, its fetch job and index build), `connect_host.py` (the connection service and spatial hashes), `picking.py` and `warmer.py` (rays met on real triangles), `model_info.py`, `consent.py` (the person's choice for outside agents), the dock's `terminal.py`, `agent_programs.py`, `agent_lookup.py` (the family finder), `agent_feed.py` (the Outside agents tab) and `chat.py`, the animation types and presets on this computer (`anim_library.py`, `anim_presets.py`), FormDesign and FormShot (`formdesign_link.py`, `formshot_link.py`), and what a phone needs (`export_place.py`, `library_place.py`, `window_store.py`). | everything below |
| 7 | `automation/` | The MCP server (`mcp.py`, `forms.py`), the stdio bridge (`stdio.py`) and the command line (`cli.py`), all reaching commands through `cmd`. | everything below |
| 7 | `routers/` | The HTTP routes, each listed once in `ROUTERS` in `main.py`. | everything below |

`main.py` builds the app and mounts the routers and the built window; `backend/formblocks_engine.py` is the entry for the server, `--selfcheck`, `mcp` and `cli`, `backend/formblocks_android.py` and `backend/formblocks_ios.py` the entries inside the two mobile apps.

## Where new code goes

- A new LDraw line or META command: `ldraw/`, with its rule in `spec/LDRAW.md` first.
- Anything about finding, indexing or searching library files: `library/`. Keep it free of FastAPI and numpy.
- Geometry for drawing: `mesh/`. Geometry for connecting: `connect/`.
- A new connector kind: a module in `connect/kinds/` (`sub-skills/add-connector-kind/SUB-SKILL.md`).
- Anything that changes the model: a command in `cmd/commands/` (`sub-skills/add-command/SUB-SKILL.md`), never a route.
- Something more a model keeps: its shape and checks in `doc/`, a `0 !FORMBLOCKS` line in `ldraw/formblocks.py` with its rule in `spec/LDRAW.md` first. A file without it must be read and written byte for byte as before, and an older FormBlocks must keep the line it does not know.
- Something the person keeps for every model: a setting in `core/settings.py`, or a file in the data folder through a service.
- Something the window must reach that is not a command: a router (`sub-skills/add-router/SUB-SKILL.md`).

## Logs beside the code

`ldraw/`, `library/`, `mesh/` and `connect/` each keep a `HASHOUT_LOG.md` of their own; everything else logs in `backend/HASHOUT_LOG.md`. Read the log of the package you change before changing it, and add the reason for your change there in the same commit, newest entry first.

## Checking the order

An import that points upward (say `library` importing from `doc`) is a defect even when it works. A quick look: `grep -rn "^from app\." backend/app/[package]` lists what a package imports; every name should be from a package below it in the table.
