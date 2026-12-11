# Building and running

## Requirements

Node 22.12 or newer and Python 3.12 or newer. Rust and the Tauri toolchain are needed only for the desktop app (on Linux that also means `libwebkit2gtk-4.1-dev`). `./formblocks doctor` checks the toolchain, the installs and the ports and says which are in use.

## Install and boot

```sh
git clone https://github.com/nodemode-dev/formblocks.git
cd formblocks
./formblocks_oc_install    # the engine's venv and the window's packages
./formblocks               # the engine and the window together
```

The launcher opens no browser: it prints its two addresses, you open `http://localhost:5410` yourself, and it runs until you close its terminal. `./formblocks serve` has the engine serve the built window on `http://127.0.0.1:8410` instead; it gives its key to the first page that loads, so use one tab there (a second shows "The engine did not answer").

On Windows use `formblocks_oc_install.bat` and `formblocks.bat`. Neither has been run yet; only Linux has run FormBlocks from source.

| Service | Address | Notes |
| --- | --- | --- |
| Window | http://localhost:5410 | Vite, this computer only; `./formblocks frontend` alone |
| Window preview | http://localhost:5411 | `npm run preview` in `frontend/` after a build |
| Engine | http://127.0.0.1:8410 | `FORMBLOCKS_PORT` moves it; `./formblocks backend` alone |

The engine binds 127.0.0.1 only: if `FORMBLOCKS_HOST` names any other address it refuses to start, with exit code 6 and a message saying to unset it. Every route needs the window's key, which is never written to disk: the desktop shell reads it from the engine, and in a browser the window takes it once per engine start from the one-time code at the end of the address `./formblocks` or `./formblocks serve` prints (`#claim=...`). Outside agents use their own key from `agent.token` in the data folder, which opens `/mcp` only, so an agent's key is never accepted where the window's key is needed. To run a second copy beside the first (for example while testing), give it its own ports and data folder: `FORMBLOCKS_PORT`, `FORMBLOCKS_DATA_DIR` and, if the engine refuses the window's address, `FORMBLOCKS_CORS_ORIGINS`.

## Where things live

| Folder | What |
| --- | --- |
| `backend/` | the engine (Python and FastAPI): `app/library/` the parts library, `app/mesh/` part meshes, `app/ldraw/` the LDraw reader, `app/cmd/` the command registry, `app/routers/` the routes |
| `frontend/` | the window (vanilla TypeScript and Vite; one tokens file for colours, spacing and layers; the shared agent dock in `src/dock/`) |
| `src-tauri/` | the desktop shell, which starts the frozen engine beside the window |
| `setup/` | install and boot scripts |
| `skills/` | the agent skill packs `formblocks-harness` and `formblocks-driving` |
| `spec/` | the functional specification the app is written from |
| `docs/` | the manual, the agent dock page, how FormBlocks came from the family's template, the release |

The data folder holds the settings, the open model, the fetched library and its index, and the part meshes. It is `~/Library/Application Support/FormBlocks` on macOS, `%APPDATA%\FormBlocks` on Windows and `~/.local/share/FormBlocks` on Linux, or whatever `FORMBLOCKS_DATA_DIR` names.

## Commands

`./formblocks help` prints them: boot (also `dev` and no argument), `install`, `install-desktop`, `backend`, `frontend`, `build`, `serve`, `freeze`, `desktop dev|build`, `doctor`, `mcp`, `cli`, `agents sync|check|status|install`, the four agent program arms `claude`, `codex`, `cursor` and `antigravity`, `clean [--all]`, `version` and `help`. The README has the full table.

## Before a pull request

Run what CI runs:

```sh
(cd frontend && npm ci && npm run typecheck && npm run build)
(cd backend && python -m compileall -q app formblocks_engine.py && python formblocks_engine.py --selfcheck)
./formblocks agents check
```

CI also boots the engine and probes `/api/health`, runs `bash -n` over the shell scripts, and fails on a long dash in tracked markdown or a pictograph in tracked text. Keep a pull request to one change; a maintainer bumps every version site together when releasing.

## The desktop app and releases

`./formblocks install-desktop` checks the toolchain, `./formblocks desktop dev` runs the shell and `./build_app` builds and installs it. The bundle takes its icons from `src-tauri/icons`, made from the owner's art in `assets/`. The desktop app keeps the engine port it was given in `engine-port.txt` in its own local data folder and asks for the same port at the next start, and the licence texts of what it bundles ship with it. Desktop builds have been run on Linux x64 only (a deb, an rpm and an AppImage, unsigned, built three times through formcompiler's own calls). Each frozen engine started, the window drew under a virtual display with software WebGL and opened the sample car, and closing it ended every process. The macOS and Windows builds, signing and the updater have not been run. A start that fails shows the engine's reason in a dialog and ends the app; the same reasons print as one `formblocks-start-error:` line from the engine.

Nothing in this repository pushes, signs or publishes a release. The family's compiler, formcompiler, builds each release from `apps/formblocks.json` after `ci.yml` has passed on a `compile_vX.Y.Z` branch, and an owner publishes it. `docs/RELEASE.md` lists the version sites a release bumps by hand and says what formcompiler runs.
