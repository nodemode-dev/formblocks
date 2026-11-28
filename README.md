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
  <img alt="version 0.6.0" src="https://img.shields.io/badge/version-0.6.0-eef0f4?style=flat-square">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-Vite-3178c6?style=flat-square">
  <img alt="Python" src="https://img.shields.io/badge/Python-FastAPI-3776AB?style=flat-square">
  <img alt="Tauri 2" src="https://img.shields.io/badge/Tauri-2-2f7bf5?style=flat-square">
  <img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-3a3a3a?style=flat-square">
  <img alt="Status: in active development, functional" src="https://img.shields.io/badge/status-in%20active%20development%2C%20functional-d69e2e?style=flat-square">
</p>

<p align="center">
  <img src="assets/screenshot.png" alt="The FormBlocks window showing a small red car built from bricks: the parts palette on the left, the 3D view in the middle with the step strip under it, and the colours and the model's information on the right" width="100%">
  <br>
  <sub>The sample car from the LDraw library's <code>models</code> folder, opened in the window.</sub>
</p>

<p align="center">
  <a href="#what-it-is">What it is</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#the-parts-library">Parts library</a> ·
  <a href="#built-for-agents">Agents</a> ·
  <a href="#under-the-hood">Under the hood</a> ·
  <a href="#development">Development</a> ·
  <a href="#licensing">Licensing</a>
</p>

## What it is

FormBlocks is an open brick building app for anyone who designs models from bricks on a computer, whether by hand or with an agent program, and wants files that other LDraw programs open too. Its parts are the LDraw Parts Library, an open library of brick shapes kept by many authors at ldraw.org and licensed CC BY 2.0 and CC BY 4.0; FormBlocks fetches it once, only after you agree to the address, size and licence it shows, or reads a copy you already have, and never bundles it. It is written from its own functional specification in [`spec/`](spec), not from any other program.

<table>
  <tr>
    <td width="33%" valign="top"><h3>The open parts library</h3>Every part's number, description, category and keywords, searched as you type; the library's own colours; each part drawn from its files.</td>
    <td width="33%" valign="top"><h3>One engine</h3>The engine owns the library, the model and every command. The window, the command line and agents all reach the same engine.</td>
    <td width="33%" valign="top"><h3>Agent-ready</h3>An MCP server and a JSON command line over one catalogue; an agent can search parts but cannot agree to a download for you.</td>
  </tr>
</table>

> [!IMPORTANT]
> **Status:** in active development, functional. In the window you can choose or fetch the parts library, find parts in the palette, place them with the pointer in the 3D view where they seat on studs (including across a gap, resting on the tops of what is under them) and, with the clip, hinge, pin and axle parts, on bars, on each other's hinge halves and on pins and axles in beams, drag placed parts and copies of them, select with the pointer or a box, turn parts by the pointer on a pivot dial in angle steps from 90 degrees down to 1 (a hinge half turns about its hinge, and a beam about its pin), type an exact angle on the dial, copy, cut and paste parts, pick by kind, and use the stamp, brush and sampler on keys, colour parts, nudge, hide, pack parts into submodels, add and walk building steps with the earlier steps dimmed, read the model tree and the details of a part.
>
> You can also count what a model needs in the Parts tab and save it as CSV, read and edit the model's name, description, author and licence beside its counts and size in the Info tab, fold and resize the right column's three sections, tell real overlaps from parts that nest by design, save a picture of the view (and one picture per step), and save and open `.fblk`, `.ldr` and `.mpd` files.
>
> A row of tool buttons holds the stamp, brush, sampler, move handles, pivot tool, hide tool and pick mode, each also on a key; the hide tool hides what you click or box. A right click in the 3D view opens a menu for the part or the view, and a small view menu in its corner holds the preset views, fit, perspective or orthographic and saved views kept in the `.fblk` file. Details takes a typed turn and a colour, a part can be pinned to the top of Recent, and the Keys page of Preferences changes any key.
>
> The agent dock runs Claude Code, Codex, Cursor and Antigravity beside the model. Not yet in the window: ball joints, a limit on how far a hinge opens, a small picture on each row of the model tree, and Preferences for strict seating, edge lines and the ground. [docs/MANUAL.md](docs/MANUAL.md) walks through all of it and ends with what does not work yet.

## Quick start

**Requires:** Node 22.12 or newer and Python 3.12 or newer; Rust only for the desktop app.

```sh
git clone https://github.com/nodemode-dev/formblocks.git
cd formblocks
./formblocks_oc_install    # the engine's venv and the window's packages, once
./formblocks               # starts the engine and the window; open http://localhost:5330 in a browser
```

The launcher opens no browser by itself and runs until you close its terminal. On Windows use `formblocks_oc_install.bat` and `formblocks.bat`. `./formblocks doctor` checks the toolchain, the installs and the ports.

**What it needs:**

- A computer you can run Python and Node on (it was run on Linux; macOS and Windows are made to work and were not run), and a browser, or the desktop app.
- The LDraw Parts Library, about 147 MB as one archive and about 20,000 parts. It is not part of FormBlocks. On the first start the window asks whether to use a library folder you already have or to fetch the official one; nothing is downloaded until you press the fetch button, and only you can press it.
- A browser or webview with WebGL 2: without it the 3D view stays blank.
- No account, no sign-in and no network except that one fetch. The first use of a library takes a little while to index.
- Agent programs (Claude Code, Codex, Cursor, Antigravity) are optional, are the makers' own, and each needs its own sign-in with its maker.

| Service | Address | Notes |
| --- | --- | --- |
| Window | http://localhost:5330 | Vite, this computer only; `./formblocks frontend` alone |
| Window preview | http://localhost:5331 | `npm run preview` in `frontend/` after a build |
| Engine | http://127.0.0.1:8330 | `FORMBLOCKS_PORT` moves it; `./formblocks backend` alone |

The desktop app: `./formblocks install-desktop`, then `./formblocks desktop dev` to run it or `./build_app` to build and install it. The bundle takes the app's icons from `src-tauri/icons`, made from the owner's art in `assets/`.

## The parts library

FormBlocks needs the LDraw Parts Library on your computer, about 147 MB as one archive. It never ships with the app. Either point FormBlocks at a copy you already have (a folder holding `parts`, `p` and `LDConfig.ldr`, read in place and never written to), or let it fetch the archive from `https://library.ldraw.org/library/updates/complete.zip` after it has shown you the address, the size the server reports, the licence and whose work it is.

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

The fetch runs only with your consent, given on the library card in the window or with `--i-consent` naming the address and the licence at the command line. An agent cannot give it: the engine refuses a fetch asked by an agent, even one that names both. `FORMBLOCKS_LDRAW_DIR` names a library folder for the engine and the command line when your settings name none. The parts are the work of the library's many authors, under CC BY 2.0 and CC BY 4.0; [NOTICE.md](NOTICE.md) carries the attribution FormBlocks shows.

## Built for agents

```sh
./formblocks mcp                       # the MCP server on stdio
./formblocks cli help                  # the command line over the same catalogue
./formblocks agents install [--dry-run]   # register the server with Claude Code, Codex, Cursor and Antigravity
./formblocks agents sync | check       # write or check agents/manifest.json, the command reference and the mirrors
./formblocks agents status [--json]    # per program: found or not, version, where FormBlocks is registered
./formblocks claude | codex | cursor | antigravity   # start that program here with FormBlocks attached
```

A checkout already names the server for Claude Code ([`.mcp.json`](.mcp.json)), Cursor ([`.cursor/mcp.json`](.cursor/mcp.json)), Codex ([`.codex/config.toml`](.codex/config.toml)) and Antigravity ([`.agents/mcp_config.json`](.agents/mcp_config.json)). Two skill packs live in [`skills/`](skills): `formblocks-harness`, for changing this code, and `formblocks-driving`, for using the running app; its `references/command-catalogue.md` lists every tool and command and is written by `agents sync`.

The agent dock in the window (Ctrl+J) holds Chat for Claude Code, a terminal tab for each of Claude Code, Codex, Cursor and Antigravity, and a plain shell; each tab is connected to this engine with a token of its own that is revoked when the tab closes. A program that is not installed shows the line that installs it and nothing is run for you. An agent program started outside the window with `./formblocks claude` (or `codex`, `cursor`, `antigravity`) reads the model freely, and the window asks you before it changes anything: **Deny**, **Allow once** or **Always allow**, with a read-only Outside agents tab logging each call.

[docs/AGENT_DOCK.md](docs/AGENT_DOCK.md) says what each program gets and what was run; all four programs were real there (none signed in, so no turn with a model was run). Every `cli` subcommand prints JSON, so an agent can read the library's status, search parts and read a part's mesh counts; fetching the library is the one thing it is refused, because only you can agree to that download.

## What FormBlocks sends over the network

Nothing, unless you ask. It has no account and no telemetry, and the engine listens on 127.0.0.1 only. It reaches one server, `library.ldraw.org`, and only when you ask: to fetch the parts library after your consent, to show the archive's current size on the library card, or when you choose "Check for an update". It never checks for updates by itself. When an agent program is missing, the dock shows the line that installs it and never runs it.

## Under the hood

- **Window:** vanilla TypeScript and Vite, no framework; colours, spacing and layers from one tokens file, dark by default.
- **Engine:** Python and FastAPI, bound to 127.0.0.1; every route needs the window's key, and every write is the person's.
- **Parts library:** `backend/app/library/` finds or fetches the library, indexes its 20,000 listed parts once and searches them on every keystroke, and reads the colour table; the engine holds it in `backend/app/services/library_host.py` and serves it under `/api/library`, `/api/parts` and `/api/colours`.
- **Part meshes:** `backend/app/mesh/` flattens a part's files into one mesh with `numpy` and keeps it on disk, keyed by the library update, so a part is flattened once.
- **Settings:** the person's choices (library folder, quality, category order, favourites, grid step, snap and overlap) in `settings.json` in the data folder, at `/api/settings`.
- **Desktop:** a Tauri 2 shell that starts the frozen engine beside the window.
- **Commands:** a registry in `backend/app/cmd/`; a command is a module that registers itself.

## Development

`./formblocks help` prints the commands in this table. On Windows the launcher is `formblocks.bat`; no `.bat` file has been run.

| Command | What it does |
| --- | --- |
| `./formblocks` (none), `boot`, `dev` | boot the engine (8330) and the window (5330) together |
| `install [--lite]` | install the engine venv and the window's packages (--lite is accepted and installs the same) |
| `install-desktop` | install PyInstaller and check the Rust and Tauri toolchain |
| `backend` | boot the engine only |
| `frontend` | boot the window only |
| `build` | production build of the frontend into frontend/dist |
| `serve` | serve the built window from the engine on 127.0.0.1:8330 |
| `freeze` | freeze the engine (PyInstaller onedir) into src-tauri/engine |
| `desktop dev\|build` | run or bundle the desktop app; build passes --config <file> on to the bundler |
| `doctor` | check the toolchain, installs and ports |
| `mcp` | the engine's MCP server over stdio |
| `cli [command] [args]` | run a catalogue command from the command line |
| `agents sync\|check\|status\|install [--dry-run]` | mirror skills into .claude/skills and .agents/skills and write agents/manifest.json; check the kit; say per program what FormBlocks has given it (status [--json]); register FormBlocks with Claude Code, Codex, Cursor and Antigravity |
| `claude\|codex\|cursor\|antigravity [--print-config] [args]` | start that agent program in this folder with FormBlocks' MCP server attached |
| `clean [--all]` | remove build output (--all also the engine venv and node_modules) |
| `version` | the version and build (also --version) |
| `help` | this text |

Read [CLAUDE.md](CLAUDE.md) before changing anything; its laws bind people and agents alike. [`spec/`](spec) is the authority on what FormBlocks does: write from it, and from the public LDraw documentation, never from another program. [CONTRIBUTING.md](CONTRIBUTING.md) says what CI runs, [docs/](docs) how FormBlocks came from the family's template and how it is released.

## Repository

`backend/` the engine (`app/library/` the parts library, `app/mesh/` part meshes, `app/ldraw/` the LDraw reader, `app/routers/` the routes) · `frontend/` the window · `src-tauri/` the desktop shell · `setup/` install and boot scripts · `skills/` agent skill packs · `spec/` the functional specification · `apps/` the proposed registry entry and portal row · `docs/` the manual (`MANUAL.md`), the agent dock page and how it is made and released

Agents: [`CLAUDE.md`](CLAUDE.md), [`AGENTS.md`](AGENTS.md) · Contributing: [`CONTRIBUTING.md`](CONTRIBUTING.md) · Conduct: [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) · Security: [`SECURITY.md`](SECURITY.md) · Notices: [`NOTICE.md`](NOTICE.md)

## Status

In active development, functional. It is made to run from source on macOS, Linux and Windows, and has been run from source on Linux only. Desktop builds come from formcompiler.

Proven, on Linux x64:
- The engine and the window run from source against the full official library of release 2026-10, the window in a headless browser with software rendering.
- A desktop build was made three times (a deb, an rpm and an AppImage, unsigned). Each started its frozen engine, drew the window and showed the sample car under a virtual display, and closing it ended every process. A start that fails shows the engine's reason in a dialog instead of hanging.
- All four agent programs were run for real, none signed in: Claude Code, Codex, Cursor's agent and Antigravity. Each was found, started from a dock tab and from the launcher, and given a token that opened the engine's `/mcp` and nothing else, and it stopped working when the tab closed.

Not proven:
- Nobody has run it on macOS or on Windows, from source or as a build. CI builds and type checks the shell on both, and builds no installer.
- No `.bat` launcher has been run.
- No agent turn has been run signed in, so what an agent does with a real account is not seen.
- How fast the window draws on a real graphics card is not measured.
- The Mac and Windows key rules (Cmd and Option labels, and the other system's modifier running nothing) were written to the code and not tried on those systems.

Releases are made by the family's compiler from [`apps/formblocks.json`](apps/formblocks.json), never by this repository.

<br>

---

## Maintainers

| Maintainer | Role |
|---|---|
| [@nodemode-ai](https://github.com/nodemode-ai) | Owner |
| [@gbarnai](https://github.com/gbarnai) | Co-owner |

## Licensing

FormBlocks is licensed under the Apache License 2.0 ([LICENSE](LICENSE), SPDX `Apache-2.0`). Copyright 2026 NodeAgentc, Inc. Every dependency and every family source is listed in [NOTICE.md](NOTICE.md). The LDraw Parts Library is not part of FormBlocks: it is the work of its many authors under CC BY 2.0 and CC BY 4.0, fetched by you, and credited in [NOTICE.md](NOTICE.md) and in the app.

<sub>LEGO, BrickLink and BrickLink Studio are either registered trademarks or trademarks of the LEGO Group in the United States and/or other countries. LDraw is a trademark owned and licensed by the Estate of James Jessiman. FormBlocks is not affiliated with or endorsed by the LEGO Group or by LDraw.org; the names describe file formats and compatibility only.</sub>
