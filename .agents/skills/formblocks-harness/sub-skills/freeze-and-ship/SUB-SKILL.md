---
name: freeze-and-ship
description: Freezes the FormBlocks engine with PyInstaller, runs and builds the desktop app, and prepares a release that formcompiler builds and an owner publishes. Use for ./formblocks freeze, desktop dev or build, ./build_app, the frozen engine's selfcheck, data files the freeze must carry, version sites, the registry entry, or anything about release artifacts and the parts library staying out of them.
---

# Freeze and ship

Nothing in this repository pushes, signs (beyond the frozen engine on macOS) or publishes a release. formcompiler builds every release from `apps/formblocks.json`; an owner publishes it. `docs/RELEASE.md` is the full procedure; read it before touching release files.

## Commands

| Command | Output | Note |
| --- | --- | --- |
| `./formblocks build` | `frontend/dist` | The window's production build. |
| `./formblocks install-desktop` | PyInstaller in the engine venv | Also checks the Rust and Tauri toolchain. Needed before a freeze. |
| `./formblocks freeze` | `src-tauri/engine/formblocks-engine` (PyInstaller onedir) | `setup/freeze_backend`: builds the window first when `frontend/dist` is missing, bundles it as `frontend_dist`, collects the `app` and `uvicorn` submodules, and runs the frozen engine's `--selfcheck` at the end. On macOS it flattens and signs the engine (`APPLE_SIGNING_IDENTITY`, else ad hoc). |
| `./formblocks desktop dev` | the Tauri shell with the frozen engine | Freezes once if there is no frozen engine. |
| `./formblocks desktop build --config [file]` | the desktop bundles | The step formcompiler runs; `--config` is passed to the bundler as given. |
| `./build_app` | a desktop build for a person, start to finish | Logs to `build_app.log`; `--no-install`, `--install`, `--open`, `--clean`, `--config FILE`. |
| `setup/build_android [VERSION]` | `release-dist/formblocks-VERSION-android-arm64.apk` | Needs the Android SDK, or formcompiler (`sub-skills/android-providers-menus/SUB-SKILL.md`). |
| `./formblocks ios` | the Xcode project of the iPhone and iPad app, opened | On a Mac only. The person builds and signs it in Xcode; it is no release asset (`sub-skills/ios-app/SUB-SKILL.md`). |
| `./formblocks clean`, `clean --all` | removes build output; `--all` also the venv and `node_modules` | Ask before `--all`: other agents may be using them. |

Windows has a `.bat` twin of every script. A desktop build needs WebKitGTK (`libwebkit2gtk-4.1-dev`) on Linux; where it is missing no Tauri build runs: say so, never claim one passed. One Linux build (deb and AppImage, unsigned) has run; its report is in `src-tauri/HASHOUT_LOG.md`. Its self-check imports numpy and every module, and the freeze must carry the connector data files (clip and hinge kinds included). macOS, Windows, signing and rpm are not run.

## Data files the freeze must carry

`--collect-submodules` brings Python modules only. The engine also reads JSON beside its code: `backend/app/connect/kinds/stud.json` (the stud kind stops the engine with a sentence when it cannot read it), `backend/app/connect/overrides.json` and `backend/app/library/categories.json`. `setup/freeze_backend` adds every `.json` beside the code, wherever it is, and `backend/app/data` when that folder exists. A data file of any other kind needs an `--add-data` entry of its own or a place under `backend/app/data`. Before trusting a freeze, check the frozen engine reads it: `src-tauri/engine/formblocks-engine --selfcheck`, and a command that needs it (`part.connectors` with a library in reach) run against the frozen engine.

## Dependencies

A new engine dependency needs, in one change: its pinned line in `backend/requirements.txt`, its `NOTICE.md` row with its licence, and a freeze entry (`--hidden-import` or `--collect-*`) when PyInstaller cannot find it alone, and an answer for the phones: its line in `backend/requirements_android.txt` and `backend/requirements_ios.txt`, or code that does without it there. A window dependency needs its exact version in `frontend/package.json` and its `NOTICE.md` row; the contract checker reports a direct dependency missing from `NOTICE.md`.

## The parts library never ships

No installer, frozen engine, bundle or release asset may hold any part of the LDraw parts library: no `parts/`, `p/` or `LDConfig.ldr`, no saved index, no mesh cache. Check the frozen folder before calling a freeze good: `find src-tauri/engine -name LDConfig.ldr -o -type d -name parts` prints nothing.

## Versions and the release commit

- A version is `x.yy.z` and is bumped by hand at every site in one commit (the list is in `sub-skills/laws-and-logs/SUB-SKILL.md`, "Version sites"). Only the lead bumps a version, and the release commit, `chore(release): version x.y.z (x.y.z)`, comes last.
- `apps/formblocks.json` is the registry entry formcompiler reads (kind `bricks`, project file `.fblk`, state `prelaunch`); `apps/products-row.json` the portal row. Change them only as the contract asks, and run the contract checker after (`sub-skills/verify/SUB-SKILL.md`).
- The skill packs ship beside the installers as `formblocks-skills-vX.Y.Z.zip`, built by formcompiler from `skills/`: run `./formblocks agents check` before a release so the packs, mirrors and manifest agree.
