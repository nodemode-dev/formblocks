---
name: install-and-boot
description: Installs, boots and diagnoses a FormBlocks checkout through the ./formblocks dispatcher and setup scripts. Use for a fresh clone, install, doctor, boot, ports, environment variables, the data folder and the window key.
---

# Install and boot

## Prerequisites

`./formblocks doctor` is the authority; its rules live in `setup/doctor` and `setup/lib.sh`. Today: Node 22.12 or newer with npm, Python 3.12 or newer, and for desktop builds Rust (`https://rustup.rs`) plus `libwebkit2gtk-4.1-dev` on Linux. When the README and the doctor disagree, follow the doctor.

## Install order

| Command | Effect |
| --- | --- |
| `chmod +x formblocks formblocks_oc_install build_app` | One time, on macOS and Linux, if the checkout lost the bits. |
| `./formblocks install` | Same as `./formblocks_oc_install`: the engine venv in `backend/venv` from `backend/requirements.txt`, then the window's packages with `npm ci`. Asks nothing; stops at the first error. |
| `./formblocks install --lite` | Accepted for formcompiler's sake and installs the same: FormBlocks has no optional heavy part. |
| `./formblocks install-desktop` | Installs PyInstaller into the engine venv and checks the Rust and Tauri toolchain. |

Windows uses the `.bat` twins: `formblocks_oc_install.bat`, `formblocks.bat`, `build_app.bat`.

## Boot

| Command | Starts |
| --- | --- |
| `./formblocks` (also `boot`, `dev`) | The engine on 127.0.0.1:8410 and the window's Vite server on localhost:5410; Ctrl-C stops both. |
| `./formblocks backend` | The engine only. |
| `./formblocks frontend` | The window only; it proxies `/api` to the engine's port. |
| `./formblocks build` then `./formblocks serve` | The window built into `frontend/dist`, served by the engine on 8410. |
| `./formblocks desktop dev` | The Tauri shell with the frozen engine beside it (freezes once if there is none). |
| `./formblocks run mcp` | The MCP server on stdio (the formblocks-driving pack); `--check` counts its tools and ends. |
| `./formblocks cli [subcommand] [args]` | One catalogue command (`cli run [id] name=value`) or a subcommand of its own (`cli --help` lists them) from the shell. |
| `./formblocks ios` | On a Mac: puts the iPhone and iPad app together and opens it in Xcode (`sub-skills/ios-app/SUB-SKILL.md`). |
| `./formblocks claude`, `codex`, `cursor`, `antigravity`, `grok` | That agent program in the current folder with the MCP server attached; `--print-config` first shows what it would do. |
| `./formblocks agents sync`, `check`, `status`, `install` | The skills mirrors and manifest, the kit's checks, what each agent program has been given, and registering FormBlocks for the person everywhere. |

`./formblocks` and `./formblocks backend` run the engine without reload, so an edit does not restart it, drop the open model or write a new window key. One person editing alone can ask for uvicorn's reload with `FORMBLOCKS_RELOAD=1` or `./formblocks backend --reload`; with several agents in one tree, leave it off, or start your engine through `backend/formblocks_engine.py` (`sub-skills/verify/SUB-SKILL.md`, "Looking at the window").

After booting, `python3 skills/formblocks-harness/scripts/health_probe.py --wait 30` waits for `GET /api/health`. A busy port stops the boot with a sentence. Move the engine with `FORMBLOCKS_PORT` (the window's proxy follows it) instead of stopping a process you did not start; other agents may boot from the same tree.

## Data folder and the window key

The engine keeps its state in `FORMBLOCKS_DATA_DIR`, else beside the app with `FORMBLOCKS_PORTABLE=1`, else the platform's app data folder under `FormBlocks`. For a throwaway run set `FORMBLOCKS_DATA_DIR` to a temporary folder; never point a trial at the owner's real data folder.

Every route that changes something needs the window key, sent as a header; only `/api/health` is open. The window gets the key from the engine at start; an outside agent never needs it, because it comes in through MCP. A probe that gets 401 or 403 on a write route is the guard working, not a bug. `references/ports-and-env.md` lists every variable and file.

## Common failures

- `engine venv missing, run ./formblocks install`: the scripts source `backend/venv`; run the install.
- The doctor says Node is too old: install Node 22.12 or newer; do not lower the floor in `setup/lib.sh`.
- The window loads but every action fails: the engine is not on the port the proxy uses (`FORMBLOCKS_PORT`, `FORMBLOCKS_BACKEND_PORT`).
- `desktop dev` or `desktop build` fails on Linux at WebKitGTK: install `libwebkit2gtk-4.1-dev`; the doctor names it.
