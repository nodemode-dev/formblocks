<p align="center">
  <img src="assets/app-icon/formblocks-256.png" width="128" height="128" alt="FormBlocks icon: stacked bricks on a studded plate, with the outline of the next brick">
</p>

<h1 align="center">FormBlocks</h1>

<p align="center">
  <b>FormBlocks · instead of BrickLink Studio: brick building in the Form family, on the open LDraw parts library.</b><br>
  Find parts, place and snap them in 3D, colour them and save LDraw files,<br>
  on your own computer with no account. Agents use the same engine over MCP.
</p>

<p align="center">
  <img alt="version 0.42.0" src="https://img.shields.io/badge/version-0.42.0-eef0f4?style=flat-square">
  <img alt="TypeScript and Vite" src="https://img.shields.io/badge/TypeScript-Vite-3178c6?style=flat-square&logo=typescript&logoColor=white">
  <img alt="Python and FastAPI" src="https://img.shields.io/badge/Python-FastAPI-009688?style=flat-square">
  <img alt="macOS, Windows, Linux" src="https://img.shields.io/badge/macOS%20%C2%B7%20Windows%20%C2%B7%20Linux-Tauri%202-2f7bf5?style=flat-square">
  <img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-3a3a3a?style=flat-square">
  <img alt="Status: Live - v0.42.0" src="https://img.shields.io/badge/status-Live%20--%20v0.42.0-2ea043?style=flat-square">
</p>

<p align="center">
  <a href="https://formblocks.formai.tools/"><b>Download FormBlocks on formai.tools</b></a> ·
  <a href="#run-it-from-source">Run it from source</a>
</p>

<br>

<p align="center">
  <img src="assets/screenshot.png" width="100%" alt="The FormBlocks window showing a small red car built from bricks: the parts palette on the left, the 3D view in the middle with the step strip under it, and the colours and the model's information on the right">
  <br>
  <sub>The sample car from the LDraw library's <code>models</code> folder, opened in the window.</sub>
</p>

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#everything-in-the-box">In the box</a> ·
  <a href="#built-for-agents">Agents</a> ·
  <a href="#the-parts-library">Parts library</a> ·
  <a href="#under-the-hood">Under the hood</a> ·
  <a href="#download">Download</a> ·
  <a href="#run-it-from-source">Run from source</a>
</p>

<br>

<table>
  <tr>
    <td width="25%" valign="top"><h3>The open parts library</h3>About 20,000 LDraw parts, searched by number, description, category and keywords as you type, in the library's own colours.</td>
    <td width="25%" valign="top"><h3>Parts that seat</h3>A ghost shows where a part will sit before you drop it: on studs, clips on bars, hinge halves, pins in pin holes and axles through axle holes.</td>
    <td width="25%" valign="top"><h3>Local-first</h3>No account and no telemetry. Models stay on your computer, the engine listens on 127.0.0.1 only, and the library is fetched only when you agree.</td>
    <td width="25%" valign="top"><h3>Agent-ready</h3>The window, a JSON command line and an MCP server run one catalogue of commands, and the window asks before an outside agent changes anything.</td>
  </tr>
</table>

<br>

## Features

<table>
  <tr>
    <td width="50%" valign="top"><h3>Placing and snapping</h3>Pick a part and its ghost rests on whatever is under its whole footprint, across a gap too, seating on studs as you move. Clips grip bars, hinge halves meet, balls sit in sockets, turntables turn, pins seat in pin holes and axles slide through axle holes, each found from the part's own shape. A part a few degrees off square is squared up to seat. The join tool brings one connector to another in two clicks, with a preview and a choice of ways round, and places new parts from the palette straight onto the connector you point at.</td>
    <td width="50%" valign="top"><h3>Turning and editing</h3>Parts turn over the studs they stand on, or on their pin, axle, bar, hinge or ball, in steps from 90 degrees down to 1, or to an angle you type; drag the pivot dot to turn about any point. Move, copy, cut and paste, drag copies, stamp, paint and pick colours, nudge with the keys, and select with the pointer, a box or by kind.</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><h3>Four workspaces</h3>Build, Scene, Animate and Manual, switched in the top bar, each with panels of its own around the same 3D view. Drag any panel to another place, float it, make panels with the buttons, parts and colours you use most, and save the arrangement under a name.</td>
    <td width="50%" valign="top"><h3>Easy to start</h3>A first build guide builds a model with you in five short steps. F1 says what you can do in the place you are in, the ? key shows every key or gesture, and a bar over the view offers what you can do with the parts you selected.</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><h3>Animations</h3>Chain animation types on a timeline, each for the steps, colours or parts you choose, make types of your own, fly the camera along a path, and save the result as a video or as a preset for any model.</td>
    <td width="50%" valign="top"><h3>Lights and cameras</h3>Light the model with one press, from sunset to stage, or place bulbs, spots and suns with soft shadows. Keep the best views as cameras with a lens, a picture shape and a blurred background.</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><h3>Building manuals</h3>See the finished manual page by page as it will print, in 14 styles. Drag and size the picture, the parts box and the step number, magnify details, add notes, and save it as a PDF, a web page or an editable FormDesign document.</td>
    <td width="50%" valign="top"><h3>On a tablet too</h3>Finger sized tools, a stick that turns the view and side panels as drawers. An app for Android, and one for iPhone and iPad that you build yourself with a Mac.</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><h3>Steps and submodels</h3>Build in steps with the earlier ones dimmed, walk them in a strip with a chip per step, read the model tree in step order, and group parts into submodels you rename and ungroup.</td>
    <td width="50%" valign="top"><h3>The parts list</h3>The Parts list tab counts what the model needs by part and colour, for the whole model, a submodel or a step, and saves it as a CSV with LDraw part and colour numbers that a spreadsheet opens directly.</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><h3>The 3D view</h3>Six preset views, fit, perspective or orthographic, one, two or four views at once, and views you keep as cameras, saved with the model. A right-click menu acts on the part under the pointer, the selection or empty space, the hide tool hides what you click or box, and frozen parts stay in view while clicks go past them.</td>
    <td width="50%" valign="top"><h3>Keys and Preferences</h3>Any command can have a key, and the Keys page of Preferences changes it, asking Swap or Cancel when a key is in use. On a Mac, Command stands where Ctrl does. A tool rail beside the view holds Select, Move, Turn, Join, Paint, Stamp, Pick colour, Hide and Build tools, and any command you add.</td>
  </tr>
</table>

How to do a thing, in short pages: the [user manual](.docs/wiki/User-Manual.md). Every feature in detail, ending with what it does not do yet: [`docs/MANUAL.md`](docs/MANUAL.md). The specification FormBlocks is written from: [`spec/`](spec).

## Everything in the box

- **Parts library:** choose a library folder you already have or fetch the official one after you agree; search as you type, favourites, Recent with pinned parts, your own order of categories, and a moved part number that follows to its new one.
- **Placing:** the ghost and its stud marks, seating on studs including across a gap, clips on bars, hinge halves on each other, ball joints, turntables, pins and axles in beams, squaring up a part a few degrees off, the join tool with connection points and a preview, plates with a clip, handle or hinge finger on studs, and an overlap check judged on the parts' real shapes that keeps apart parts that nest by design.
- **Building in bulk:** Build Tools (Shift+B) repeats the selection in a row, a grid or a ring, stacks it, chains a part by its own connectors into staircases and curling hinge chains, lays staggered walls, and finds floating parts, each previewed as ghosts first.
- **Flexible parts:** hoses, ropes, rubber bands, belts, chains and treads (Alt+F) along points or round wheels you drag in the view, with tension, slack and a whole number of links; and Align Hinges (Alt+L), which closes a linkage by turning its joints.
- **Play Build:** Shift+P plays your build as an animation in 15 styles, from parts raining down and an exploded view closing up to macro close-ups and the manual as a flipbook, with a scrubber, speed, length, a hold at the end and loop; record it as WebM.
- **The Animate workspace:** a timeline of clips from 26 types and your own, each with its parts, length, waits, direction and a cut, fade or overlap; camera moves and camera paths you draw in the view or record; nine presets and your own, shared as one file; video as WebM of the view, as MP4 at a size you choose when ffmpeg is installed, or as pictures.
- **The Scene workspace:** eight ready-made lightings, bulbs, spots and suns you drag in the view and aim at a part, soft shadows, backgrounds such as a sky, 16 photographed environments that light the model, floors in one colour, checkered or of any material, and cameras with a lens, tilt, picture shape and blur, for the view, pictures, videos and Render Image alike.
- **The Manual workspace:** your steps as printable instructions, shown page by page, in 14 styles or styles of your own: a cover, each step's parts as pictures with counts, new parts outlined, insertion arrows, sub-assemblies, magnified details, notes with arrows, a view and zoom of its own for any step, the finished model and a parts list. Everything on a page can be moved and sized. It saves a web page, prints, and, with FormDesign, makes a PDF and opens as an editable FormDesign document.
- **Render Image:** a path traced picture with light bouncing between the parts, made in the background.
- **Editing:** drag placed parts and copies of them, duplicate in place (Ctrl+Shift+D) then move or join the copy, move handles, the pivot dial with a typed angle, a Pivot Tool (N) for the point a part turns around, which the part keeps (in its file and its copies), axes of the model or of the part, the floor on or off, Mirror Copy with Left and Right parts swapped, five grid steps, a height of your own for Up and Down, grid and angle step lists with keys both ways, copy, cut and paste, stamp, paint and pick colour on keys, nudge, hide and Show All, freeze and Unfreeze All, select by pointer, box or kind, and one undo step for each change.
- **Colours:** the library's own colour table, a colour per part, a colour chosen from a list in Details, and a glow for any part in its own colour or another, which lights its surroundings in Render Image and, if you like, in the view.
- **Materials:** about 3,000 ready-made ones, such as wood, stone, brick, metal and cloth, for parts and for the floor, each with its pattern size and a share of the part's own colour. They are sharp and have relief with nothing to download; FormMaterials, a free download for a computer with a graphics card, makes your own.
- **Model:** building steps with the earlier ones dimmed, submodels, the model tree, the details of a part with a typed turn about X, Y or Z, and an Info tab with the model's name, description, author and licence beside its counts and size.
- **Parts list:** counts by part and colour for the model, a submodel, up to the step shown or this step only, copied or saved as CSV, in the same order the command line and agents see.
- **Pictures:** Save Picture at the view's size, 2x, 4x or a typed size, on white or transparent, and one picture per step into a folder.
- **Your 3D space:** background and gradient colours, edge line colour, light strength, grid colour, strength and spacing, a solid ground, the view cube, projection and field of view, on a 3D space page in Preferences; and for the window, density (compact, regular, roomy), the interface font, corner style and reduced motion.
- **Tabs and home:** several models open at once in tabs (Ctrl+T), each with its own undo, kept across restarts; a home page (Ctrl+Shift+H) with recent models and their pictures, starter baseplates and the library's example models.
- **The window:** a menu bar you can work from the keyboard (the system menu bar on a Mac), Search Commands (Ctrl+K) for every command, the Form apps' window buttons, a Settings gear, one Share menu for everything you make, panels you drag, tab, float, fold, size, hide and lock, panels and workspaces of your own, a tool rail you arrange, buttons over the view you move, size, fade or hide, side columns that become drawers in a narrow window, smooth shading of curved parts, the agent dock (Ctrl+J), Preferences with a search field, 30 languages, 26 themes with FORM-DARK by default, an accent colour, and an interface size from 50% to 200%.
- **Desktop:** a Tauri 2 shell that starts its frozen engine, says why in a dialog when a start fails, keeps its port from one start to the next, and ships the licence texts of what it carries. Built and released for macOS, Windows and Linux; the Linux AppImage adds itself to the applications menu, which you can turn off in Preferences.

### Not yet

Gears that turn one another; a limit on how far a hinge or a beam turns (a ball in a friction socket has one since 0.15.0); a small picture on each row of the model tree; sound in videos, and an MP4 without ffmpeg. Not proven: the iPhone and iPad app has never been compiled. [`docs/MANUAL.md`](docs/MANUAL.md#what-does-not-work-yet) keeps the full list.

### Formats

- **Native:** `.fblk` projects, which keep the model, hidden parts and everything below
- **LDraw in and out:** `.ldr` and `.mpd`, read by other LDraw programs; a saved model holds references to parts, never a part file's own lines. Lights, cameras, animations and the manual's look are kept in lines other programs skip; hidden parts are written like all others, without the mark that they were hidden
- **Parts list:** CSV with LDraw part and colour numbers
- **Pictures:** PNG of the view, of each step, or rendered
- **Videos:** WebM of the view; MP4 with ffmpeg; or every frame as PNG
- **Manuals:** a web page that prints, and with FormDesign `.fdes` and PDF
- **Presets and workspaces:** one `.json` file each to share
- **3D export:** GLB (submodels, colours as materials, cameras and lights), OBJ with its MTL, smoothing groups and quads, and STL in millimetres for printing; at a size for 3D programs or the real size
- **FormShot:** Send to FormShot (Ctrl+Shift+E) hands the model to FormShot through the Form apps' GoF folder and opens it there, and Keep in Sync sends every change

## Built for agents

The window, the command line and the MCP server call the same catalogue of commands, so an agent builds in the model you have open. Every `cli` subcommand prints JSON, so an agent can read the library's status, search parts, read a part's mesh counts and place, move, colour and count parts.

```sh
./formblocks run mcp                   # the MCP server on stdio (--check lists its tools and ends)
./formblocks cli help                  # the command line over the same catalogue
./formblocks agents install [--dry-run]   # register the server with Claude Code, Codex, Cursor, Antigravity and OpenCode
./formblocks agents sync | check       # write or check agents/manifest.json, the command reference and the mirrors
./formblocks agents status [--json]    # per program: found or not, version, where FormBlocks is registered
./formblocks claude | codex | cursor | antigravity | grok   # start that program here with FormBlocks attached
```

A checkout already names the server for Claude Code ([`.mcp.json`](.mcp.json)), Cursor ([`.cursor/mcp.json`](.cursor/mcp.json)), Codex ([`.codex/config.toml`](.codex/config.toml)) and Antigravity ([`.agents/mcp_config.json`](.agents/mcp_config.json)); Grok Build reads the same `.mcp.json` as Claude Code. Three skill packs live in [`skills/`](skills): `formblocks-harness`, for changing this code, `formblocks-manual`, for printable building instructions made from a model's steps, and `formblocks-driving`, for using the running app; its `references/command-catalogue.md` lists every tool and command and is written by `agents sync`.

The agent dock in the window (Ctrl+J) holds Chat for Claude Code, a terminal tab for each of Claude Code, Codex, OpenCode, Grok Build, Cursor and Antigravity, an Ollama tab running the model you chose, the Assistant, and a plain shell; each agent tab reaches this engine with a token of its own that is revoked when the tab closes. A program that is not installed gets an Install button, which runs its maker's own installer in a dock tab where you see the command, and opens the program when it is done; nothing is installed until you click. An agent program started outside the window reads the model freely, and the window asks you before it changes the model or a file: **Deny**, **Allow once** or **Always allow**, with a read-only Outside agents tab logging each call. Fetching the parts library is the one thing an agent is always refused, because only you can agree to that download. What each program gets: [`docs/AGENT_DOCK.md`](docs/AGENT_DOCK.md).

## Providers and the Assistant

Preferences, Providers (also Edit, Providers...) chooses a language model for the Assistant: OpenCode (`https://opencode.ai/inference/openai/v1`, with the right endpoint picked per model), OpenCode Go, Anthropic, OpenAI, xAI, Google, OpenRouter, Ollama, LM Studio, or a provider of your own with its address, key and model, typed or picked from its model list. The Assistant is off until you turn it on there; then the agent dock's Assistant tab (Window, Assistant) asks that model, which changes your model only through FormBlocks' own commands, each one an undo step. Keys stay in the system keychain, or where there is none in an encrypted file only you can read whose key is kept apart from it, and go only to the provider they belong to, over https or to this computer.

## Menus and the titlebar

One list of commands feeds the menus, the keys, the command palette and the Assistant. On Linux and Windows FormBlocks draws its own titlebar with the menu bar in it, the model's name, and minimise, maximise and close at the right, with resize edges all round; on Linux, View, Use the Desktop's Titlebar puts your desktop's own titlebar back with the menus in a row under it. On macOS the menus are only in the menu bar at the top of the screen, never in the window.

## Android

FormBlocks for Android (Android 14 or newer, 64-bit Arm) is the same window and engine for tablets, Samsung DeX, Chromebooks and phones: the desktop layout on a wide window with a mouse, and on tablets and phones finger sized controls, nine round keys, a stick that turns the view, and side panels as drawers. It opens `.fblk` and LDraw files shared from other apps, saves a model through Android's own save sheet, puts exports where you say (a place each time, or always `Documents/FormBlocks/Exports`) and names that place afterwards, and fetches the parts library after your consent, as on a computer. The dock there has the Assistant, Ollama by its address, and Claude Code, Codex, OpenCode or Grok Build when Termux has them. Terminal tabs, Chat with Claude Code, Send to FormShot and FormDesign layout are not available on Android, and each says so. Full Screen hides Android's own bars. A tablet with Android 13 can have the app when you build it with `setup/build_android --android13`. Building and what is inside: [`android/README.md`](android/README.md).

## iPhone and iPad

FormBlocks for iPhone and iPad (iOS or iPadOS 17 or newer) is the same window and engine in an app you build and sign yourself, with a Mac, Xcode and your own Apple Account; a free one is enough. `./formblocks ios` puts it together and opens it in Xcode. It is not in the App Store or in a release. It was written without a Mac and has not been compiled or run yet, so the first build may need a fix. Step by step, for someone who has never built an app: [`docs/ios/BUILD.md`](docs/ios/BUILD.md). What is inside: [`ios/README.md`](ios/README.md).

## The parts library

FormBlocks needs the LDraw Parts Library on your computer, about 147 MB as one archive and about 20,000 parts. It never ships with the app. Either point FormBlocks at a copy you already have (a folder holding `parts`, `p` and `LDConfig.ldr`, read in place and never written to), or let it fetch the archive from `https://library.ldraw.org/library/updates/complete.zip` after it has shown you the address, the size the server reports, the licence and whose work it is.

```sh
./formblocks cli library status                 # found or not, where, the update, the consent text
./formblocks cli library use ~/ldraw             # use a library you already have
./formblocks cli library fetch --i-consent "https://library.ldraw.org/library/updates/complete.zip CC BY 2.0 and CC BY 4.0"
./formblocks cli library check-update           # ask the server whether a newer archive is offered
./formblocks cli parts search brick 2 x 4       # 3001 first
./formblocks cli parts show 3023                # a moved number follows to 3023b
./formblocks cli part-mesh 3001                 # triangles, edges, bounds, and whether the cache answered
./formblocks cli colours                        # the library's own colours
```

The fetch runs only with your consent, given on the library card in the window or with `--i-consent` naming the address and the licence at the command line; the engine refuses a fetch asked by an agent, even one that names both. `FORMBLOCKS_LDRAW_DIR` names a library folder for the engine and the command line when your settings name none. The parts are the work of the library's many authors, under CC BY 2.0 and CC BY 4.0; [`NOTICE.md`](NOTICE.md) carries the attribution FormBlocks shows.

## Under the hood

- **Engine:** Python and FastAPI, bound to 127.0.0.1; every route needs the window's key, and every write is the person's. Commands live in a registry in `backend/app/cmd/`, each a module that registers itself.
- **Window:** vanilla TypeScript and Vite with no UI framework and a WebGL 2 view; colours, spacing and layers come from one tokens file, dark by default.
- **Parts library:** `backend/app/library/` finds or fetches the library, indexes its listed parts once and searches them on every keystroke, and reads the colour table; the engine serves it under `/api/library`, `/api/parts` and `/api/colours`.
- **Part meshes:** `backend/app/mesh/` flattens a part's files into one mesh with `numpy` and keeps it on disk, keyed by the library update, so a part is flattened once.
- **Settings:** the library folder, quality, category order, favourites, grid step, snap, overlap and keys in `settings.json` in the data folder, at `/api/settings`.
- **Desktop:** a Tauri 2 shell that starts the engine frozen by PyInstaller beside the window.
- **Network:** nothing unless you ask. FormBlocks reaches `library.ldraw.org` to fetch the library after your consent, to show the archive's size on the library card, or when you choose Check for an update, and the optional shadow library's address only when you fetch it after its consent. With the Assistant on, your question goes to the provider you chose. It never checks for updates by itself.

<!-- formbench:start -->
## FormBench

<p>
  <a href="https://formai.tools/benchmarks/formblocks/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://formai.tools/benchmarks/formblocks/score-dark.svg">
      <img src="https://formai.tools/benchmarks/formblocks/score.svg" alt="FormBlocks's current FormBench scores: Parity and Beyond" width="720">
    </picture>
  </a>
</p>

How FormBlocks compares with what it replaces and with its open rivals, check by check: [formai.tools/benchmarks/formblocks](https://formai.tools/benchmarks/formblocks/). The picture always shows the newest scores.
<!-- formbench:end -->

## Download

| Platform | Download | Release |
|---|---|---|
| macOS | [Download FormBlocks for macOS](https://formai.tools/get/formblocks/macos) | [FormBlocks releases on FormCompiler](https://github.com/nodemode-dev/formcompiler/releases?q=formblocks-v&expanded=true) |
| Windows | [Download FormBlocks for Windows](https://formai.tools/get/formblocks/windows) | [FormBlocks releases on FormCompiler](https://github.com/nodemode-dev/formcompiler/releases?q=formblocks-v&expanded=true) |
| Linux | [Download FormBlocks for Linux](https://formai.tools/get/formblocks/linux) | [FormBlocks releases on FormCompiler](https://github.com/nodemode-dev/formcompiler/releases?q=formblocks-v&expanded=true) |

All FormBlocks builds are compiled and released from [FormCompiler](https://github.com/nodemode-dev/formcompiler) from [`apps/formblocks.json`](apps/formblocks.json); this repo holds the source. The app needs a webview with WebGL 2, and the parts library on first start.

## Run it from source

Prefer it in your browser, or want to contribute? Run the web UI straight from this repo.

**Requires:** Python 3.12+ and Node 22.12+; Rust only for the desktop app.

```sh
git clone git@github.com:nodemode-dev/formblocks.git
cd formblocks
./formblocks_oc_install    # the engine's venv and the window's packages, once
./formblocks               # engine on 127.0.0.1:8410, web UI at http://localhost:5410
```

The launcher opens no browser by itself and runs until you close its terminal. `./formblocks help` lists every command, and `./formblocks doctor` checks the toolchain, the installs and the ports. `./formblocks install-desktop` then `./formblocks desktop dev` opens the desktop window instead, and `./build_app` builds and installs the desktop app. On Windows use `formblocks_oc_install.bat`, `formblocks.bat` and `build_app.bat`. `FORMBLOCKS_PORT` moves the engine and `FORMBLOCKS_DATA_DIR` moves the data folder. The wiki's [Building](.docs/wiki/Building.md) page covers building in detail.

**Contributing:** branch from `main`, keep changes to source here, and leave packaging and releases to FormCompiler. Read [`CLAUDE.md`](CLAUDE.md) first; its laws bind people and agents alike. Write from [`spec/`](spec) and the public LDraw documentation, never from another program. See [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`AGENTS.md`](AGENTS.md). Report security issues privately as [`SECURITY.md`](SECURITY.md) describes.

## Repository

| Path | What it is |
|---|---|
| `backend/` | FastAPI engine: `app/library/` the parts library, `app/mesh/` part meshes, `app/ldraw/` the LDraw reader, `app/cmd/` the commands, `app/routers/` the routes |
| `frontend/` | Vanilla TypeScript and Vite window: the 3D view, palettes, panels, the model tree, Preferences and the agent dock |
| `src-tauri/` | Tauri 2 desktop shell |
| `android/`, `ios/` | the Android shell, and the iPhone and iPad shell |
| `setup/` | the install and boot scripts behind `./formblocks` |
| `skills/` | the agent skill packs |
| `spec/` | the functional specification |
| `apps/` | the registry entry and the portal row |

Docs: [`CHANGELOG.md`](CHANGELOG.md), [`docs/MANUAL.md`](docs/MANUAL.md), [`docs/AGENT_DOCK.md`](docs/AGENT_DOCK.md), [`docs/RELEASE.md`](docs/RELEASE.md), [`.docs/wiki`](.docs/wiki) · Agents: [`CLAUDE.md`](CLAUDE.md), [`AGENTS.md`](AGENTS.md) · Conduct: [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md)

<br>

---

## Maintainers

| Maintainer | Role |
|---|---|
| [@nodemode-ai](https://github.com/nodemode-ai) | Owner |
| [@gbarnai](https://github.com/gbarnai) | Co-owner |

## License

FormBlocks is licensed under the Apache License 2.0 ([`LICENSE`](LICENSE), SPDX `Apache-2.0`). Copyright 2026 NodeAgentc, Inc. Every dependency and every family source is listed in [`NOTICE.md`](NOTICE.md). The LDraw Parts Library is not part of FormBlocks: it is the work of its many authors under CC BY 2.0 and CC BY 4.0, fetched by you, and credited in [`NOTICE.md`](NOTICE.md) and in the app.

<sub>LEGO, BrickLink and BrickLink Studio are either registered trademarks or trademarks of the LEGO Group in the United States and/or other countries. LDraw is a trademark owned and licensed by the Estate of James Jessiman. FormBlocks is not affiliated with or endorsed by the LEGO Group or by LDraw.org; the names describe file formats and compatibility only.</sub>
