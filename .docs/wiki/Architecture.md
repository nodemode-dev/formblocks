# Architecture

The engine owns everything: the model, its undo history, the parts library, the part meshes, the connection rules and every command. The window draws what the engine says and sends clicks and keys back as commands, so reloading the window shows the same model and an agent's changes appear at once. The desktop shell starts the frozen engine beside the window; the Android shell runs the same engine in Chaquopy, and the iOS shell in a Python of its own.

## Top-level folders

| Path | What lives there |
|---|---|
| `backend/` | The engine (Python, FastAPI, numpy): `backend/app/` and its tests in `backend/tests/` |
| `frontend/` | The window (vanilla TypeScript, Vite, WebGL 2): `frontend/src/view/` the 3D view, `frontend/src/ui/` the panels and menus, `frontend/src/io/` the engine clients, `frontend/src/dock/` the shared agent dock |
| `src-tauri/` | The Tauri 2 desktop shell |
| `android/` | The Android shell |
| `ios/` | The iPhone and iPad shell, built by a person in Xcode · see [[iOS]] |
| `setup/` | Install, boot, build, freeze and agent scripts behind `./formblocks` |
| `skills/` | The skill packs `formblocks-driving`, `formblocks-harness` and `formblocks-manual` |
| `spec/` | The functional specification the app is written from: `spec/SPEC.md`, `spec/CONNECTIONS.md`, `spec/LDRAW.md`, `spec/NAMES.md`, `spec/PROVENANCE.md` |
| `docs/` | `docs/MANUAL.md` (the user manual), `docs/AGENT_DOCK.md`, `docs/RELEASE.md`, `docs/NEW_APP.md`, `docs/ios/BUILD.md` (how a person builds the iOS app) |
| `apps/` | The formcompiler registry entry and the portal row |
| `agents/` | `agents/manifest.json`, written by `./formblocks agents sync` |

## The engine's packages

| Package | Role | Page |
|---|---|---|
| `backend/app/cmd/` | The command registry and every command module in `backend/app/cmd/commands/` | [[Engine-and-Commands]] |
| `backend/app/doc/` | The open documents (one per tab), undo history, files, steps, submodels, views, lights and scene settings, animations and camera paths, export, the manual layout | [[Engine-and-Commands]] |
| `backend/app/connect/` | Connectors found from part shapes, snapping, fitting, overlap, joints | [[Connections-and-Snapping]] |
| `backend/app/ldraw/` | Reading and writing LDraw files, colours, steps, MPD | [[LDraw-and-Meshes]] |
| `backend/app/mesh/` | Flattening a part into one cached mesh | [[LDraw-and-Meshes]] |
| `backend/app/library/` | Finding, fetching, indexing and searching the parts library | [[Parts-Library]] |
| `backend/app/manual/` | Building manual styles, layout, HTML and FormDesign output | [[Manuals-Pictures-and-Play]] |
| `backend/app/automation/` | The JSON command line, MCP over HTTP and stdio | [[Agents-and-MCP]] |
| `backend/app/services/` | Consent, agent programs, terminals, chat, providers, pictures, play, FormShot link | [[Agents-and-MCP]] |
| `backend/app/core/` | Config and data folder, the guard (window key and agent tokens), settings, the key store | [[Engine-and-Commands]] |
| `backend/app/routers/` | The HTTP routes under `/api`, `/mcp` and the live socket | [[Engine-and-Commands]] |

## The window's parts

| Place | Role |
|---|---|
| `frontend/src/ui/workspaces.ts`, `workspace-switch.ts` | The four workspaces. One 3D view stays mounted; each workspace has hosts for its left, right, bottom and centre |
| `frontend/src/ui/dock-panels/` | Panels a person arranges: every side panel registers itself with `registerPanel` and never leaves its box, so nothing is rebuilt when it moves |
| `frontend/src/ui/my-panels/` | A person's own panels, tool rail, saved workspaces and what shows on the view |
| `frontend/src/ui/arrange/` | Arrange View Buttons: the places of everything that stands over the 3D view, kept as a corner and a distance for each kind of screen (`spec/SPEC.md` 15.1b) |
| `frontend/src/ui/scene/`, `animate/`, `paths/`, `manual/` | The Scene, Animate and Manual workspaces and the camera path panel |
| `frontend/src/ui/panel-parts.ts` | The shared rows, sliders, lists and sections panels are made of |
| `frontend/src/ui/*-strings.ts` | One file of shown words per area, listed in `main.ts` so every language can translate it |
| `frontend/src/view/` | The 3D view: drawing, picking, handles, lights and shadows, playing, pictures, the path tracer |

`frontend/src/dock/` is something else: the family's shared agent dock, copied unchanged.

## Ports and folders

| What | Where |
|---|---|
| Window dev server | http://localhost:5410 (preview 5411) |
| Engine | 127.0.0.1:8410 (`FORMBLOCKS_PORT`); it refuses to bind anything but 127.0.0.1 |
| Data folder | `~/Library/Application Support/FormBlocks` on macOS, `%APPDATA%\FormBlocks` on Windows, `~/.local/share/FormBlocks` on Linux, or `FORMBLOCKS_DATA_DIR`; a portable build keeps a FormBlocksData folder beside the program |

## How an action flows

1. The person presses a key, clicks a menu item or drops a part. The window turns it into a command (for example `part.place` with the part, colour and place).
2. The engine's registry checks the parameters, runs the command on the open document under its lock, records one undo step and raises the revision.
3. The engine tells every window over the live socket; the window fetches what changed and redraws, keeping the DOM it has.
4. An outside agent sends the same command through MCP. A command that changes the model or writes a file waits for the person's answer in the window; reads do not.

## Contract for new capabilities

- Behaviour is an engine command with typed parameters, one sentence of summary and a kind (`read`, `view`, `change`, `file` or `setting`); the window, the command line and MCP all get it from the registry.
- Write from `spec/` and the public LDraw documentation, never from another program.
- Every route needs the window's key; an agent token opens `/mcp` only. The parts library download needs the person's consent and is refused to agents.
- After a command or a skill changes, run `./formblocks agents sync` so the manifest and the command catalogue reference are current.

## Related

[[Engine-and-Commands]] · [[Connections-and-Snapping]] · [[Agents-and-MCP]] · [[Desktop-Shell]] · [[Android]] · [[iOS]]
