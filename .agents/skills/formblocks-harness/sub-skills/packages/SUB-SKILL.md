---
name: packages
description: Maps FormBlocks' engine packages (ldraw, library, mesh, connect, the model in doc and the commands in cmd, then services, automation and routers), what each holds and the order they may depend on each other. Use before changing engine code, when deciding where new code belongs, when an import would point the wrong way, or when looking for the code behind a behaviour.
---

# The engine's packages

The engine in `backend/app/` is a stack of packages. Each may import from the ones below it and never from the ones above, so the LDraw reader can be used without a web server and the connection model without the window.

## Dependency order, bottom up

| Order | Package | Holds | May import |
| --- | --- | --- | --- |
| 1 | `ldraw/` | The LDraw reader and writer: lines, headers, colours and the colour table, MPD documents, steps, back-face culling, FormBlocks' own `!FORMBLOCKS` lines. | the standard library only |
| 1 | `core/` | Configuration (ports, the data folder, the dist folder), the guard and the window key, settings, logging. | the standard library only (the guard is plain ASGI middleware) |
| 2 | `library/` | Finding a library folder, the consent-gated fetch and unpack, the manifest, the parts index and its search, categories, the colour table, the file resolver. | the standard library only; no web framework |
| 3 | `mesh/` | A part flattened into one mesh with numpy, cached in the data folder by library update, quality and part; `scene.py`, the one place -Y-up LDraw becomes the window's +Y-up scene. `FORMAT.md` describes the cache's file format. | `ldraw`, `library`, numpy |
| 3 | `connect/` | Connector kinds in `connect/kinds/` (each a module that registers itself; `stud.py` registers `stud` and `anti_stud`, its data in `stud.json`), deriving connectors, the spatial hash, snapping, the grid fallback, the overlap check, `overrides.json`. | `ldraw`, `library`; it walks parts itself and does not import `mesh` |
| 4 | `doc/` | The open model: submodels, steps and placements (`model.py`), the document with its lock, revision, view and undo history (`document.py`, `history.py`, `changes.py`), reading and writing files (`files.py`, `convert.py`), the parts list's tally and CSV (`partslist.py`), transforms and the JSON views. | `ldraw`, `core` |
| 5 | `cmd/` | The one command catalogue: `registry.py` (`@command`, `Param`, `CommandError`), `runner.py` (runs a command by its kind), `args.py` (shared checks), `fitting.py` (placing through the connection model), `placing.py` (drags and pointer rays) and one module per area in `cmd/commands/`. | `doc`, `library`, `connect`, `services` |
| 6 | `services/` | Long-lived holders: `library_host.py` (the one `LibraryService`, its fetch job and index build), `connect_host.py` (the connection service and spatial hashes), `picking.py` and `warmer.py` (rays met on real triangles), `model_info.py`, `consent.py` (the person's choice for outside agents), the dock's `terminal.py`, `agent_programs.py`, `agent_lookup.py` (the family finder), `agent_feed.py` (the Outside agents tab) and `chat.py`. | everything below |
| 7 | `automation/` | The MCP server (`mcp.py`, `forms.py`), the stdio bridge (`stdio.py`) and the command line (`cli.py`), all reaching commands through `cmd`. | everything below |
| 7 | `routers/` | The HTTP routes, each listed once in `ROUTERS` in `main.py`. | everything below |

`main.py` builds the app and mounts the routers and the built window; `backend/formblocks_engine.py` is the entry for the server, `--selfcheck`, `mcp` and `cli`.

## Where new code goes

- A new LDraw line or META command: `ldraw/`, with its rule in `spec/LDRAW.md` first.
- Anything about finding, indexing or searching library files: `library/`. Keep it free of FastAPI and numpy.
- Geometry for drawing: `mesh/`. Geometry for connecting: `connect/`.
- A new connector kind: a module in `connect/kinds/` (`sub-skills/add-connector-kind/SUB-SKILL.md`).
- Anything that changes the model: a command in `cmd/commands/` (`sub-skills/add-command/SUB-SKILL.md`), never a route.
- Something the window must reach that is not a command: a router (`sub-skills/add-router/SUB-SKILL.md`).

## Logs beside the code

`ldraw/`, `library/`, `mesh/` and `connect/` each keep a `HASHOUT_LOG.md` of their own; everything else logs in `backend/HASHOUT_LOG.md`. Read the log of the package you change before changing it, and add the reason for your change there in the same commit, newest entry first.

## Checking the order

An import that points upward (say `library` importing from `doc`) is a defect even when it works. A quick look: `grep -rn "^from app\." backend/app/[package]` lists what a package imports; every name should be from a package below it in the table.
