---
name: formblocks-harness
description: "Use when asked to install, boot, verify, debug, extend or release the FormBlocks repository itself: its engine code (LDraw reader, parts library, meshes, connections, command catalogue, manual maker, animations), its window and panels, its Android, iPhone and iPad apps, its setup scripts, its agent dock wiring or its skill packs. Works on the checkout as a developer agent: the ./formblocks launcher, boot and ports, doctor, selfcheck, contract and agents checks, the window looked at headless under throttling, the CLAUDE.md laws (hand-made edits, zero DOM flash, tokens, no emoji, HASHOUT logs, one commit identity), the clean room with spec/ as the authority, where code lives, and adding a command, connector kind, router, panel, window text or dock program. Also pictures, lists, translations, the library's scratch copy, freezing and the release. Not for building models in a running FormBlocks through its MCP tools or command line; that is formblocks-driving."
license: Apache-2.0
metadata:
  product: FormBlocks
  pack-version: "0.36.0"
  audience: developer agent
---

# FormBlocks harness

FormBlocks is an open brick building app made from FormAnything's template: a vanilla TypeScript and Vite window in `frontend/`, a Python and FastAPI engine in `backend/` that owns the LDraw parts library, part meshes, the connection model, the one open model with its command catalogue, undo and redo, a Tauri 2 shell in `src-tauri/`, and two small apps around the same engine and window, `android/` and `ios/`. What it does is written in `spec/`, which is the authority over any plan or task. This pack is the operating manual for an agent that works on the checkout: the order of operations, the checks that prove a change, and the rules every change keeps.

The pack never repeats what the code can tell you. Command names come from the catalogue (`backend/app/cmd/commands/`), routes from `backend/app/routers/`, tool names from the MCP server. When this pack and the tree disagree, the tree wins and the pack needs a fix.

## Route first, then load one sub-skill

| The task is about | Load |
| --- | --- |
| A fresh clone, installing, booting, ports, environment variables, the data folder, the window key | `sub-skills/install-and-boot/SUB-SKILL.md` |
| Proving a change: doctor, selfcheck, typecheck, health probe, MCP smoke, agents sync check, the contract check | `sub-skills/verify/SUB-SKILL.md` |
| Before editing anything: the laws, hand-made edits, HASHOUT logs, version sites, commits, licences, clean room | `sub-skills/laws-and-logs/SUB-SKILL.md` |
| What may be read and copied, spec/ as the authority, a change of behaviour starting in spec/ | `sub-skills/clean-room-and-spec/SUB-SKILL.md` |
| The engine's packages (ldraw, library, mesh, connect, doc, cmd and above), their dependency order, where new code goes | `sub-skills/packages/SUB-SKILL.md` |
| Adding or changing a command of the catalogue, and the MCP tool and references made from it | `sub-skills/add-command/SUB-SKILL.md` |
| Adding a connector kind (pins, axles, clips, hinges) as a registered module, or fixing a kind's data | `sub-skills/add-connector-kind/SUB-SKILL.md` |
| The parts library: where the engine finds it, the consent-gated fetch, the scratch copy for checks, its caches | `sub-skills/parts-library-and-scratch/SUB-SKILL.md` |
| Adding an engine route under `/api`, its guard and where it is mounted | `sub-skills/add-router/SUB-SKILL.md` |
| Adding a panel, a tool, a view over the page or another part of the window without a flash; workspaces, the panel system, drawers | `sub-skills/add-pane/SUB-SKILL.md` |
| Words in the window: strings files, their registration, translations, empty states, icons and help for a new control | `sub-skills/window-text/SUB-SKILL.md` |
| Lights, scene settings, cameras, Play Build kinds, chained animations, own types, presets, camera paths, videos | `sub-skills/scene-and-animation/SUB-SKILL.md` |
| Building manuals: fitting and arranging pages, styles, details, notes, the preview, manual.html, the FormDesign document and link | `sub-skills/manual-maker/SUB-SKILL.md` |
| Adding an agent program or a tab kind to the dock and the launcher, its token, MCP entry, instructions and skills folder, checked with stand-ins | `sub-skills/add-dock-program/SUB-SKILL.md` |
| Pictures: the window draws, the engine writes; the picture routes, the broker, the lock, tiles, and anything else the engine asks the window to compute | `sub-skills/picture-round-trip/SUB-SKILL.md` |
| The parts list: how the engine counts rows, how the Parts tab and the other windowed lists patch rows in place by key, when the window asks again | `sub-skills/parts-list-rows/SUB-SKILL.md` |
| Freezing the engine, desktop builds, data files the freeze carries, dependencies, versions and the release | `sub-skills/freeze-and-ship/SUB-SKILL.md` |
| FormBlocks for iPhone and iPad: the Swift app, Python inside it, `./formblocks ios`, what can be checked without a Mac | `sub-skills/ios-app/SUB-SKILL.md` |
| FormBlocks for Android, exports and saves on phones and tablets, providers and the Assistant, the shared key store, the dock's programs per platform, the titlebar and menus on each system | `sub-skills/android-providers-menus/SUB-SKILL.md` |

For any task that edits files, load `laws-and-logs` as well as the specialist. It is short and its rules are not negotiable.

## The first five minutes in a checkout

Run these from the repository root, in this order, and stop at the first failure.

1. `./formblocks doctor` prints ok, warn or FAIL for Node 22, npm, Python 3.12, the engine venv, Rust, and ports 5410 and 8410. Exit 0 means no FAIL line.
2. `./formblocks version` prints the version from `frontend/src/version.ts`.
3. `backend/venv/bin/python backend/formblocks_engine.py --selfcheck` prints one JSON object and exits 0 when the engine imports and its routers mount. On Windows the interpreter is `backend\venv\Scripts\python.exe`.
4. `./formblocks` boots the engine on 127.0.0.1:8410 and the window on localhost:5410. `python3 skills/formblocks-harness/scripts/health_probe.py --wait 30` confirms the engine answers `GET /api/health`.
5. `python3 skills/formblocks-harness/scripts/mcp_smoke.py --root .` starts the MCP server on stdio, adds a step to the model, undoes it and exits 0. It needs no parts library.

## Hard stops

These come from `CLAUDE.md` and the owner checks them on every change. `sub-skills/laws-and-logs/SUB-SKILL.md` gives the reasons.

- SEDO: edit tracked files only with hand-made single-region edits made with the editing tool. Never `sed -i`, `awk`, `patch`, `git apply`, codemods or edit scripts on tracked files. New files are written whole.
- Zero DOM flash: every container exists in its final layout before the first paint; script patches nodes in place.
- Colours, spacing and every `z-index` come from the tokens in `frontend/src/styles/tokens.css`; icons are inline `currentColor` SVG from `frontend/src/ui/icons.ts`.
- No emoji anywhere and no em dash (U+2014) or en dash (U+2013) anywhere. Near-zero comments; reasons go into the `HASHOUT_LOG.md` beside the code.
- The engine owns all state; the window renders and dispatches. Every write route needs the window key.
- Clean room: write from `spec/` and the public LDraw documentation only, and change `spec/` before changing behaviour (`sub-skills/clean-room-and-spec/SUB-SKILL.md`).
- The parts library is never committed, bundled or fetched without the person's consent (`sub-skills/parts-library-and-scratch/SUB-SKILL.md`).
- No new dependency without a `NOTICE.md` row first. GPL and AGPL never enter a distributed build.
- Commits carry the identity `CLAUDE.md` names for nodemode-ai's own work, or the contributor's own name and GitHub email when working for one, and no `Co-Authored-By` or other attribution line. Nobody else's commits are re-authored, re-signed, squashed or rebased.
- Write no tests unless the owner asks; verification is the checks in `sub-skills/verify/SUB-SKILL.md`.
- Several agents may run the app from one tree: boot on ports and a data folder of your own (`FORMBLOCKS_PORT`, `FORMBLOCKS_DATA_DIR`, and `FORMBLOCKS_CORS_ORIGINS` for your window's origin), start the engine through `backend/formblocks_engine.py` so another lane's edit does not restart it, and stop only the processes you started, by their process id.
- `frontend/src/dock/` is the family's shared module: never edit it (`sub-skills/add-dock-program/SUB-SKILL.md`). Never answer the window's question for an agent, and never fetch the parts library.

## Scripts in this pack

Run them, do not read them into context. Both use the Python standard library only.

| Script | Purpose |
| --- | --- |
| `scripts/health_probe.py` | Polls the engine and window ports; exit 0 when `/api/health` answers, 1 with a hint when it does not. |
| `scripts/mcp_smoke.py` | Starts `./formblocks mcp`, lists the tools, adds a step, undoes it and checks the model; exit 0 on success, 1 when a step fails, 2 when the launcher is not found. |

## Reference

`references/ports-and-env.md` holds the port table, every `FORMBLOCKS_*` variable with who reads it, and what the engine keeps in its data folder. Load it when you need an exact variable or path.

`evals/evals.json` holds the pack's evaluations and trigger tests, for whoever changes this pack.
