# FormBlocks wiki

FormBlocks is an Apache-2.0 brick building app for macOS, Linux, Windows and Android. You find parts in the open LDraw parts library, place and snap them in a 3D view on studs, clips, hinges, balls, pins and axles, colour them, build in steps and submodels, count what the model needs, play the build as an animation, make printable building manuals, render pictures, and save LDraw files. A Python and FastAPI engine on 127.0.0.1:8410 owns the model, the parts library and about 184 commands; a vanilla TypeScript and Vite window with a WebGL 2 view draws what the engine says. The window, a JSON command line and an MCP server share one command catalogue, so an agent program can build too.

**Current version:** v0.26.0 · **Stack:** Python 3.12 and FastAPI with numpy, TypeScript and Vite with WebGL 2, Tauri 2 · **Platforms:** macOS, Windows, Linux, Android (experimental), web (from source)

## Status at a glance

| Area | State |
|---|---|
| Parts library, placing, snapping, turning, steps, submodels, parts list, LDraw files | Stable, released for macOS, Windows and Linux |
| Build Tools, Play Build, building manuals with manual layout | Working, run in headless Chrome for each release |
| Realistic viewport and Render Image (v0.26.0) | **In testing**: run on a software renderer only, not on a real graphics card or in the desktop apps |
| Agents over MCP, the dock, providers and the Assistant | Working; no signed-in conversation with an agent program has been run here |
| Android APK (Android 14 or later, arm64) | **In testing**: an experimental formcompiler extra; the APK has not been run on a device here · see [[Android]] |
| Desktop apps on macOS and Windows | Built by formcompiler; the release notes say which features were not seen running there |
| Not built yet | Gears and flexible parts, a limit on how far a hinge or beam turns, a picture on each model tree row (`docs/MANUAL.md`, What does not work yet) |

## Where to go

- Using FormBlocks: the [[User-Manual]] · [[Manual-Parts-and-Colours]] · [[Manual-Placing-and-Editing]] · [[Manual-View-and-Display]] · [[Manual-Steps-and-Submodels]] · [[Manual-Manuals-Pictures-and-Play]] · [[Manual-Files]] · [[Manual-Agents-and-Assistant]] · [[Manual-Settings]] · [[Manual-Shortcuts]] · [[Manual-Android]] · and the window in short, [[Window]]
- New machine or new contributor: [[Getting-Started]], then [[Building]] for the details of running and the desktop app
- How the whole system fits together: [[Architecture]]
- Subsystems: [[Engine-and-Commands]] · [[Connections-and-Snapping]] · [[LDraw-and-Meshes]] · [[Parts-Library]] · [[Manuals-Pictures-and-Play]] · [[Desktop-Shell]]
- Agents, MCP and the dock: [[Agents-and-MCP]]
- The Android app: [[Android]]
- Conventions, CI and branches: [[Development-Workflow]]
- Building a release: [[Releasing]]
- Something broke: [[Troubleshooting]]

The full user manual in the repository is `docs/MANUAL.md`: it walks through the window region by region, lists every key, and ends with what does not work yet. Its header still names version 0.14.0; the wiki's manual pages follow it and add what came after (manual layout, Render Image, the realistic viewport, providers and the Assistant, Android). `docs/AGENT_DOCK.md` holds the dock's clause by clause table and what was run to prove it. `spec/SPEC.md` is the functional specification the app is written from.

## Three facts worth knowing early

1. The engine owns the model, the parts library and every command. The window only draws what the engine says and sends your clicks back, so reloading the window shows the same model, and an agent's changes appear at once.
2. The parts are not part of FormBlocks. They are the LDraw Parts Library, fetched once after you agree, or read from a copy you already have. Nothing is fetched or checked by itself.
3. A model is an ordinary LDraw file that names parts by number. FormBlocks' own `.fblk` project file is that same text plus a few lines other programs ignore.

## Editing this wiki

The source of truth is the `.docs/wiki/` folder in this repository. Edit the pages there on a `docs/*` branch and merge them through a pull request. The `wiki` workflow (`.github/workflows/wiki.yml`) publishes `.docs/wiki/` to the GitHub wiki on every push to `main` that touches it, so direct edits in the GitHub wiki UI are overwritten at the next publish. The GitHub wiki must have one page created by hand once before the first publish.

Changing a subsystem's contract means updating its page in the same pull request.

Formatting rule for every page: no emoji, no em dash and no en dash (CI's `scripts` job fails on a long dash in tracked Markdown); use the interpunct `·`, a comma, a colon or parentheses. Versions are written with dots as `v1.2.3`, times in US Eastern.
