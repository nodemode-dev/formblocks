---
name: verify
description: Proves a FormBlocks change with the checks that already exist, cheapest first, and mirrors CI. Use for doctor, compile, selfcheck, typecheck, the window build, the health probe, the MCP smoke, agents sync --check and the Form App Contract check.
---

# Verify

The owner forbids self-written tests until asked: no test file, harness, fixture runner or `tests/` folder. Verification is the set of checks that already exist, run for real, with what they printed reported.

## Tiers, cheapest first

1. Toolchain: `./formblocks doctor`. Exit 0 means no FAIL line.
2. Compile: from `backend/`, `venv/bin/python -m compileall -q app formblocks_engine.py`.
3. Selfcheck: `backend/venv/bin/python backend/formblocks_engine.py --selfcheck`. It prints one JSON object (the version, the routers it mounted, the command count) and exits 0 only when every router imports. Run it right after adding a router or a command module.
4. Boot and probe: `./formblocks backend` (or the whole app), then `python3 skills/formblocks-harness/scripts/health_probe.py --wait 30`.
5. Window: from `frontend/`, `npm run typecheck` and `npm run build`. For a change to the window also reload it under 4x CPU and network throttling in a real browser and watch the first frame (law 2); say what you saw, or say it was not run.
6. MCP: `python3 skills/formblocks-harness/scripts/mcp_smoke.py --root .` lists the tools, adds a step to the model, undoes it and checks the model is back where it was.
7. Catalogue drift: `./formblocks agents sync --check` exits 1 when `agents/manifest.json`, the generated references or the skill mirrors no longer match the catalogue and the `skills/` folder. Run `./formblocks agents sync` after adding a command or a sub-skill, then check again.
8. The contract: `python3 -I [kit]/tools/formapp.py validate .`, where `[kit]` is the `kit` folder of a FormAnything checkout, reports every MUST clause that failed with its file and line and exits 1 when one did, 0 when none did. A SHOULD that does not hold, and the clauses left for an owner to review, are listed and stop nothing. A change to `skills/` fails clause 6.11 until `./formblocks agents sync` has rewritten `agents/manifest.json`.
9. Text: no U+2014 or U+2013 anywhere and no emoji in any text file; shell scripts parse with `bash -n` and keep their executable bit.
10. The skill packs: `./formblocks agents check` runs the same gate as `agents sync --check` (mirrors, pack format, MCP configs, manifest, the command reference, the dock module). For a change inside `skills/`, also run the skill creator's validator on the pack (`sub-skills/laws-and-logs/SUB-SKILL.md`, "Skill packs").

## Looking at the window

Every change to the window is looked at, not assumed. A browser runs headless here: `/usr/bin/google-chrome` with Playwright (the Python package, or `npx playwright`).

1. Serve the window on ports of your own when others may be running the app: build it into a folder outside the tree (`npx vite build --outDir /tmp/[folder]` from `frontend/`), then start the engine with `FORMBLOCKS_DIST=/tmp/[folder]`, `FORMBLOCKS_PORT` set to a free port and a throwaway `FORMBLOCKS_DATA_DIR`. With the ports free, `./formblocks` (dev) or `./formblocks build` then `./formblocks serve` do the same on 5330 and 8330.
2. The served page hands over the window key once per engine start. Open it with the browser first; a `curl` of the page before that takes the key, and the window then answers "A valid X-FormBlocks-Token is required".
3. Launch Chrome with `--use-angle=swiftshader --enable-unsafe-swiftshader` when a WebGL context fails.
4. Take a screenshot into `/tmp` and read it. Click and type through Playwright for anything you changed.
5. Law 2, for real: through the DevTools protocol set `Emulation.setCPUThrottlingRate` to 4 and slow the network with `Network.emulateNetworkConditions`, add a `PerformanceObserver` on `layout-shift` before the page loads, hard-reload, and add up the entries without recent input. A score above 0 on load or on an interaction you built is a defect to fix.
6. Scripts and screenshots stay under `/tmp`, never in the repository. Stop only the processes you started, by their process id.

## What CI runs

`.github/workflows/ci.yml` runs on pull requests and on pushes to `main` and `compile_v*`: the window's install, typecheck and build, the engine's compile and selfcheck, the agents drift check and the text checks. Match these locally before calling a change verified.

## Reporting

Say which tiers ran and which did not, with the literal exit codes and the lines you relied on. A tier you could not run (no browser for the throttling check, no macOS or Windows computer, no WebKitGTK for a desktop build) is reported as not run, never as passed.
