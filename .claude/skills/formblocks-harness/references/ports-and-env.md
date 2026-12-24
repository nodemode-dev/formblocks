# Ports, environment and data folder

## Contents

- Ports
- Environment variables
- Files the engine keeps in its data folder

## Ports

| Service | Address | Notes |
| --- | --- | --- |
| Window | http://localhost:5410 | Vite dev server, `server.host` false, `strictPort`. |
| Preview | http://localhost:5411 | `vite preview` of the built window, also strict. |
| Engine | http://127.0.0.1:8410 | FastAPI, loopback only; `FORMBLOCKS_PORT` moves it. |

The three numbers live in `setup/lib.sh`, `frontend/vite.config.ts` and `backend/app/core/config.py`. When a task gives an agent its own ports, set `FORMBLOCKS_PORT` for the engine; `setup/boot_frontend` passes it to the window's proxy as `FORMBLOCKS_BACKEND_PORT`. Never stop a process you did not start.

## Environment variables

Set them in the shell. A `backend/.env` file is read with `setdefault`, so a real environment variable wins; never commit one. The tree is the authority: search for `FORMBLOCKS_` to find every reader.

| Variable | Read by | Meaning |
| --- | --- | --- |
| `FORMBLOCKS_PORT` | setup scripts, engine | The engine's port (default 8410). |
| `FORMBLOCKS_BACKEND_PORT` | `frontend/vite.config.ts` | Development only: the engine port the window proxies to. |
| `FORMBLOCKS_DATA_DIR` | engine | The data folder. Default: the platform's app data folder under `FormBlocks`. |
| `FORMBLOCKS_LDRAW_DIR` | engine (`library/locate.py`) | A parts library folder to use when the settings name none; how a check runs against a library unpacked by hand. Nothing from it is ever committed. |
| `FORMBLOCKS_RELOAD` | `setup/boot_backend`, `backend/boot_backend` and their `.bat` twins | `1` runs uvicorn with reload on `backend/app`, as `--reload` does; off when unset, so an edit never restarts a running engine. |
| `FORMBLOCKS_HOST` | `formblocks_engine.py` | The address the engine binds, read by the engine's entry as the desktop app starts it. It is 127.0.0.1, `localhost` or `::1`; any other value stops the start with a `formblocks-start-error:` line and exit code 6, because the engine listens on this computer only. The boot and serve scripts ignore it and always listen on 127.0.0.1. |
| `FORMBLOCKS_URL`, `FORMBLOCKS_TOKEN` | `./formblocks mcp` bridge, `cli` | The running engine's address and agent key, instead of reading `engine.port` and `agent.token` from the data folder. The agent key opens `/mcp` only. |
| `FORMBLOCKS_CALLER_DIR` | `setup/cli` | The folder `cli` was run from, so a relative `path` is read from there. Set by the launcher. |
| `FORMBLOCKS_SHELL_PID` | engine | The desktop shell's pid, so the engine ends with the shell. Set by the shell. |
| `FORMBLOCKS_WINDOW_PORT`, `FORMBLOCKS_PREVIEW_PORT`, `FORMBLOCKS_ROOT` | `setup/lib.sh` | Set by the setup scripts themselves (5410, 5411, the checkout); not read from the environment. |
| `FORMBLOCKS_PORTABLE` | engine | `1` keeps the data beside the app, in `FormBlocksData`. |
| `FORMBLOCKS_DIST` | engine, `setup/serve` | A built window folder to serve instead of `frontend/dist`. |
| `FORMBLOCKS_DESKTOP` | engine | `1` when the desktop shell started the engine. |
| `FORMBLOCKS_PLATFORM` | engine (`config.is_android`, `is_ios`, `is_mobile`) | `android` or `ios`, set by the two mobile entries. Set it on a computer to see what the engine refuses there. |
| `FORMBLOCKS_DOCUMENTS_DIR` | engine, on a phone or tablet only | The person's own folder, where the Exports folder is. Set by the app. |
| `FORMBLOCKS_LIBRARY_HOME` | engine, on Android | Where the parts library may be kept in the person's Documents. Set by the app. |
| `FORMBLOCKS_FORMDESIGN` | engine (`services/formdesign_link.py`) | A FormDesign to use when the settings name none. |
| `FORMBLOCKS_WINDOW_CLAIM` | engine, set by the launcher | The one-time code a browser window trades for the window key. |
| `FORMBLOCKS_VERSION` | `setup/ios`, handed to XcodeGen | Build only: the version of the iPhone and iPad app. |
| `FORMBLOCKS_CORS_ORIGINS` | engine guard | Extra window origins accepted, for development only. A window on a port other than 5410 needs its origin here (`http://localhost:[window]`), or the engine refuses it with 403. |
| `FORMBLOCKS_API_DOCS` | engine | `1` turns on the generated API pages. |
| `FORMBLOCKS_LOG_LEVEL`, `FORMBLOCKS_LOG_BYTES` | engine | The log's level and size before it rotates. |
| `FORMBLOCKS_WINDOW_KEY_STDOUT` | engine guard | Set by the desktop shell: the window key is handed over on standard output instead of in the page. |
| `FORMBLOCKS_CLAUDE_BIN`, `FORMBLOCKS_CODEX_BIN`, `FORMBLOCKS_CURSOR_BIN`, `FORMBLOCKS_ANTIGRAVITY_BIN` | the dock's agent programs | A program path to use instead of the one found on `PATH`. |
| `FORMBLOCKS_ENGINE_URL`, `FORMBLOCKS_MCP_URL`, `FORMBLOCKS_TAB_TOKEN`, `FORMBLOCKS_TERMINAL`, `FORMBLOCKS_TERMINAL_DIR` | set by the engine in a dock tab | How a program in a dock tab reaches this engine; not set by hand. |
| `FORMBLOCKS_PYI_ARCH`, `FORMBLOCKS_RUST_TOOLCHAIN` | `setup/freeze_backend`, `setup/lib.sh` | Build only: PyInstaller's architecture, the Rust toolchain. |

## Files the engine keeps in its data folder

| File | Purpose |
| --- | --- |
| `open-model.json`, `open-history.json` | The open model (format `formblocks-open-model`: its table, view, file, revision and serials) and its undo history, written after every change and moved into place. The engine's working files, never the person's model file, which only a save writes. |
| `recent.json` | The last ten model files opened or saved. |
| `settings.json` | The person's settings: library folder, primitive quality, palette lists, grid step, snap and overlap switches, touch keys, display, keys, the panels' arrangement (`panel_layout`), their own panels, tool rail and saved workspaces, providers. |
| `window-store.json` | What the window keeps for itself (theme, density, language), on Android and iOS, put back before the page's first script. |
| `animation_types/`, `animation_presets/` | The person's own animation types and presets, one file each. |
| `manual_styles/`, `manual_cache/` | The person's own manual styles; drawn pictures of manual previews, at most about 400 MB. |
| `library/` | The fetched parts library with its `manifest.json` and saved index, present only after the person consented to a fetch. |
| `meshes/`, `cache/connectors/` | Part meshes and derived connectors, keyed by the library update, so a part is flattened and derived once. |
| `agent.token` | The agent key of this start, mode 0600, sent as the header `x-formblocks-token` by `./formblocks mcp` and `cli`; the engine takes it on `/mcp` only. The window's own key is never written to disk: the desktop shell reads it from the engine's output, and a browser window takes it once per engine start with `POST /api/window/key` and the launcher's one-time code (`FORMBLOCKS_WINDOW_CLAIM`, printed at the end of the window's address as `#claim=...`). |
| `agent-output/` | Mode 0700. With the open model's folder, the only place an outside agent may read or write with the commands of `automation/granted.py`; such a write never replaces an existing file (`formblocks_folders` lists the folders). |
| `engine.lock` | Held by the running engine with a lock of the system's own (`flock`, or a byte lock on Windows), so a second engine on the same folder refuses to start; the lock ends with the process however it ends, so a leftover file never blocks a start. The pid inside only names the holder in the refusal. |
| `engine.port` | The running engine's pid and port; the stdio MCP server and `cli` read it to bridge to that engine. Written only by `formblocks_engine.py`, not by `setup/boot_backend`'s uvicorn. |
| `agent-tabs/cursor/`, `agent-tabs/antigravity/` | The working folders of Cursor's and Antigravity's dock tabs (mode 0700), with their MCP file, `AGENTS.md`, Cursor's rule and a copy of the driving pack, written at each open. |
| `agents.json`, `agents.key` | The person's standing choice for outside agents (ask, allowed, blocked, and the tools always allowed; never a program by its name), sealed with the key so a hand edit is noticed and falls back to asking. |
| `Logs/formblocks-engine.log` | The engine's log, rotated by size. |
