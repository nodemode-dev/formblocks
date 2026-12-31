# FormBlocks wiki

**Want to use FormBlocks? Go to the [[User-Manual]].** The rest of this page is for people who work on it.

FormBlocks is an Apache-2.0 brick building app for macOS, Linux, Windows and Android, with an iPhone and iPad app you build yourself. You find parts in the open LDraw parts library, place and snap them in a 3D view on studs, clips, hinges, balls, pins and axles, colour them, build in steps and submodels, count what the model needs, light it, animate the build with a moving camera, lay out printable building manuals, render pictures, and save LDraw files. A Python and FastAPI engine on 127.0.0.1:8410 owns the model, the parts library and 237 commands; a vanilla TypeScript and Vite window with a WebGL 2 view draws what the engine says. The window, a JSON command line and an MCP server share one command catalogue, so an agent program can build too.

**Current version:** v0.42.0 · **Stack:** Python 3.12 and FastAPI with numpy, TypeScript and Vite with WebGL 2, Tauri 2 · **Platforms:** macOS, Windows, Linux, Android, iPhone and iPad (built by you, not yet compiled here), web (from source)

## Status at a glance

| Area | State |
|---|---|
| Parts library, placing, snapping, turning, steps, submodels, parts list, LDraw files | Stable, released for macOS, Windows and Linux |
| Build Tools, Play Build, the four workspaces, arrangeable and own panels, the guide and help (v0.30.0 to v0.35.0) | Working, run in headless Chrome for each release |
| The Pivot Tool, freezing parts, glowing parts (v0.37.0 to v0.39.0) | Working, run in headless Chrome with a mouse and with touch |
| Materials, environments, floors and the glow settings (v0.41.0), sharp materials, the mirror in the floor and materials in manuals (v0.42.0) | Working, run in headless Chrome with software drawing. The maps FormMaterials draws were tried with stand-ins, not with the program itself |
| Render Image, with lamps and glowing parts | Released, run on a real graphics card |
| Animations, camera paths, lights and cameras (v0.32.0, v0.33.0), the realistic viewport | Working, run in headless Chrome with software drawing for each release; people outside the project use lights and cameras on their own devices |
| The Manual workspace (v0.34.0) | Working in headless Chrome. The FormDesign document was made with FormDesign's own core; an installed FormDesign was not seen opening it |
| Agents over MCP, the dock, providers and the Assistant | Working; no signed-in conversation with an agent program has been run here |
| Android APK (Android 14 or later, arm64) | Released, run on a real device; formcompiler builds it as an extra beside the desktop apps · see [[Android]] |
| iPhone and iPad (v0.36.0) | **Not proven**: written without a Mac, never compiled or run; a person builds it in Xcode · see [[iOS]] |
| Desktop apps on macOS and Windows | Built by formcompiler; the release notes say which features were not seen running there |
| Not built yet | Gears and flexible parts, a limit on how far a hinge or beam turns, a picture on each model tree row (`docs/MANUAL.md`, What does not work yet) |

## Where to go

- Using FormBlocks: the [[User-Manual]] lists every page by what you want to do; the window in short is [[Window]]
- New machine or new contributor: [[Getting-Started]], then [[Building]] for the details of running and the desktop app
- How the whole system fits together: [[Architecture]]
- Subsystems: [[Engine-and-Commands]] · [[Connections-and-Snapping]] · [[LDraw-and-Meshes]] · [[Parts-Library]] · [[Manuals-Pictures-and-Play]] · [[Desktop-Shell]]
- Agents, MCP and the dock: [[Agents-and-MCP]]
- The Android app: [[Android]] · the iPhone and iPad app: [[iOS]]
- Conventions, CI and branches: [[Development-Workflow]]
- Building a release: [[Releasing]]
- Something broke: [[Troubleshooting]]

The full user manual in the repository is `docs/MANUAL.md`: it walks through the window region by region, lists every key, and ends with what does not work yet. The wiki's manual pages are the short way in, by task. `docs/AGENT_DOCK.md` holds the dock's clause by clause table and what was run to prove it. `spec/SPEC.md` is the functional specification the app is written from.

## Three facts worth knowing early

1. The engine owns the model, the parts library and every command. The window only draws what the engine says and sends your clicks back, so reloading the window shows the same model, and an agent's changes appear at once.
2. The parts are not part of FormBlocks. They are the LDraw Parts Library, fetched once after you agree, or read from a copy you already have. Nothing is fetched or checked by itself.
3. A model is an ordinary LDraw file that names parts by number. FormBlocks' own `.fblk` project file is that same text plus a few lines other programs ignore.

## Editing this wiki

The source of truth is the `.docs/wiki/` folder in this repository. Edit the pages there on a `docs/*` branch and merge them through a pull request. The `wiki` workflow (`.github/workflows/wiki.yml`) publishes `.docs/wiki/` to the GitHub wiki on every push to `main` that touches it, so direct edits in the GitHub wiki UI are overwritten at the next publish. The GitHub wiki must have one page created by hand once before the first publish.

Changing a subsystem's contract means updating its page in the same pull request.

Formatting rule for every page: no emoji, no em dash and no en dash (CI's `scripts` job fails on a long dash in tracked Markdown); use the interpunct `·`, a comma, a colon or parentheses. Versions are written with dots as `v1.2.3`, times in US Eastern.
