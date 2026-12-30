# Engine and Commands

The engine is a FastAPI application in `backend/app/` on 127.0.0.1:8410. Its heart is a registry of 237 commands (v0.39.0), each a function with typed parameters that changes or reads the open document. The window, the JSON command line (`./formblocks cli`) and MCP all run commands through the same registry and runner, so there is one implementation of every action and one undo history.

## Layout

| Path | What lives there |
|---|---|
| `backend/app/main.py` | `create_app`: the agent feed, CORS and `guard.Guard` middleware, the routers, the built window when `FORMBLOCKS_DIST` names it |
| `backend/app/cmd/registry.py` | `Param`, `Command` (`name`, `title`, `summary`, `params`, `read_only`, `kind`), parameter checks, the catalogue |
| `backend/app/cmd/runner.py` | `run(name, params)`: resolves the command, checks its params, and runs it by kind; `undo`, `redo` |
| `backend/app/cmd/commands/` | One module per area: `part.py`, `select.py`, `step.py`, `submodel.py`, `build.py`, `join.py`, `mirror.py`, `camera.py`, `saved_views.py`, `scene.py` (scene settings and `cameras.*`), `lights.py`, `anim.py`, `paths.py`, `display.py`, `picture.py`, `render.py`, `play.py`, `manual.py` and its neighbours `manual_layout.py`, `manual_look.py`, `manual_details.py`, `manual_preview.py` and `manual_formdesign.py`, `workspace.py`, `my_workspaces.py`, `export.py`, `tabs.py`, `favourites.py`, `keys.py`, `library.py` and more |
| `backend/app/cmd/args.py`, `fitting.py`, `placing.py` | Shared parameter types (parts, colours, vectors, rotations), seating and placing helpers |
| `backend/app/doc/document.py` | `Document`: one open model per tab, its lock, revision, history, view, file and dirty state |
| `backend/app/doc/history.py` | Undo and redo, up to 1,000 steps |
| `backend/app/doc/files.py`, `convert.py`, `export.py` | Reading and writing `.fblk`, `.ldr`, `.mpd`; GLB, OBJ and STL export |
| `backend/app/doc/building.py`, `transform.py`, `views.py`, `camera.py`, `lights.py`, `scene.py`, `animations.py`, `partslist.py`, `tabs.py`, `recent.py`, `manual_layout.py` | Steps and submodels, transforms, saved views (which are the cameras), the camera, lights and the ready-made setups, scene settings, animations and camera paths, the parts list, tabs, recent files, the manual layout |
| `backend/app/core/config.py` | Ports, the data folder (portable, `FORMBLOCKS_DATA_DIR` or the system's), desktop and phone detection (`is_android`, `is_ios`, `is_mobile`) |
| `backend/app/core/guard.py` | The window key, agent tokens limited to `/mcp`, per-tab run tokens |
| `backend/app/core/settings.py`, `form_secrets.py`, `runtime.py` | Settings in `settings.json`, the family key store, one engine per data folder |
| `backend/app/core/panel_layout.py`, `my_panels.py` | Checks and size limits of the panel layout, and of a person's own panels, tool rail and workspaces |
| `backend/app/doc/surface.py`, `services/materials.py`, `services/environments.py`, `routers/materials.py` | Surface materials and photographed environments: how a model holds them, the libraries, their pictures and maps |
| `backend/app/form_patina.py`, `form_patina_routes.py`, `form_presets/` | FormMaterials, the family's shared material library: the same bytes in every Form app, never edited in one of them |
| `backend/app/services/anim_library.py`, `anim_presets.py` | A person's own animation types and presets in the data folder; the built-in ones |
| `backend/app/routers/` | `doc.py`, `commands.py`, `live.py` (the window's socket), `library.py`, `parts.py`, `colours.py`, `place.py`, `picture.py`, `camera.py`, `settings.py`, `shadow.py`, `providers.py`, `chat.py`, `terminal.py`, `agents.py`, `mcp.py`, `system.py`, `manual.py` (the preview's pictures), `exports.py` and `window_store.py` (phones and tablets) |
| `backend/formblocks_engine.py` | The frozen engine's entry, with `--selfcheck` |
| `backend/tests/` | `test_formblocks_mcp.py`, `test_window_authority.py` |

## How it works

`runner.run` resolves a command and cleans its parameters against the declared schema (an unknown parameter is refused with a sentence). It then runs by kind: `view` commands look at the document without an undo step, `read`, `file` and `setting` commands run under the document's lock, and `change` commands run inside `doc.change`, which records one undo step named after the command's title and raises the revision. The answer carries the revision and the undo label. The live socket tells every window that something changed; the window fetches what it needs. Since v0.30.0 every answer to a command, undo or redo also carries the tab, so a window shows its own change at once even when the live link is dead.

Tabs are separate `Document` objects, each with its own undo. Settings (library folder, grid step, snap, overlap, keys, favourites) live in `settings.json` in the data folder.

## The contract

1. Every action is a command, registered with a title, a one-sentence summary that an agent can read, typed parameters and the right kind. The window must not do model work itself.
2. A change is one undo step. A command that writes a file is of kind `file` and, from an outside agent, waits for the person's answer.
3. Messages are sentences a person understands, and a refused input says what would be accepted.
4. After adding or changing a command run `./formblocks agents sync`, which rewrites the driving skill's command catalogue reference and `agents/manifest.json`; `./formblocks agents check` fails when they are stale.
5. Code carries no comments; reasons go to the nearest `HASHOUT_LOG.md`.

## Gotchas

- The engine refuses to start when `FORMBLOCKS_HOST` names anything but 127.0.0.1 (exit code 6), when it cannot write its data folder, when another FormBlocks has the folder, or when the port is taken; each prints one `formblocks-start-error:` line.
- Pictures are drawn by the window, so `picture.save` is refused when no window is open.

## Related

[[Architecture]] · [[Connections-and-Snapping]] · [[Agents-and-MCP]]
