---
name: verify
description: Proves a FormBlocks change with the checks that already exist, cheapest first, and mirrors CI. Use for doctor, compile, selfcheck, typecheck, the window build, the health probe, the MCP smoke, agents sync --check and the Form App Contract check, and for looking at the window headless with Playwright under 4x CPU and network throttling with the layout shift recorded.
---

# Verify

The owner forbids self-written tests until asked: no new test file, harness or fixture runner. Verification is the set of checks that already exist, run for real, with what they printed reported.

## Tiers, cheapest first

1. Toolchain: `./formblocks doctor`. Exit 0 means no FAIL line.
2. Compile: from `backend/`, `venv/bin/python -m compileall -q app formblocks_engine.py`.
3. Selfcheck: `backend/venv/bin/python backend/formblocks_engine.py --selfcheck`. It prints one JSON object (the version, the routers it mounted, the command count) and exits 0 only when every router imports. Run it right after adding a router or a command module. Then the tests that exist, as CI runs them: from `backend/`, `PYTHON_KEYRING_BACKEND=keyring.backends.fail.Keyring venv/bin/python -m pytest -q -p no:cacheprovider tests` (pytest is in `requirements-dev.txt`).
4. Boot and probe: `./formblocks backend` (or the whole app), then `python3 skills/formblocks-harness/scripts/health_probe.py --wait 30`.
5. Window: from `frontend/`, `npm run typecheck` and `npm run build`. For a change to the window also reload it under 4x CPU and network throttling in a real browser and watch the first frame (law 2); say what you saw, or say it was not run.
6. MCP: `python3 skills/formblocks-harness/scripts/mcp_smoke.py --root .` lists the tools, adds a step to the model, undoes it and checks the model is back where it was.
7. Catalogue drift: `./formblocks agents sync --check` exits 1 when `agents/manifest.json`, the generated references or the skill mirrors no longer match the catalogue and the `skills/` folder. Run `./formblocks agents sync` after adding a command or a sub-skill, then check again.
8. The contract: `python3 -I [kit]/tools/formapp.py validate .`, where `[kit]` is the `kit` folder of a FormAnything checkout, reports every MUST clause that failed with its file and line and exits 1 when one did, 0 when none did. A SHOULD that does not hold, and the clauses left for an owner to review, are listed and stop nothing. A change to `skills/` fails clause 6.11 until `./formblocks agents sync` has rewritten `agents/manifest.json`.
9. Text: no U+2014 or U+2013 anywhere and no emoji in any text file; shell scripts parse with `bash -n` and keep their executable bit.
10. The skill packs: `./formblocks agents check` runs the same gate as `agents sync --check` (mirrors, pack format, MCP configs, manifest, the command reference, the dock module). For a change inside `skills/`, also run the skill creator's validator on the pack (`sub-skills/laws-and-logs/SUB-SKILL.md`, "Skill packs").

## Looking at the window

Every change to the window is looked at, not assumed. A browser runs headless here: `/usr/bin/google-chrome` with Playwright (the Python package, or `npx playwright`).

This is the method the 0.4.0 lanes used, several at once in one tree.

1. Take an engine port, a window port and a data folder of your own; never the app's 8410 and 5410 when others may be running it.
2. Start the engine through its entry point, not `setup/boot_backend`: from `backend/`, `FORMBLOCKS_PORT=[engine] FORMBLOCKS_DATA_DIR=[data] FORMBLOCKS_LDRAW_DIR=[library] FORMBLOCKS_CORS_ORIGINS=http://localhost:[window] venv/bin/python formblocks_engine.py`. It ends with the process that started it, so a shell that closes takes the engine along: start it from the script that also drives the browser. `boot_backend` with `FORMBLOCKS_RELOAD=1` or `--reload` restarts the engine whenever another lane edits `backend/`, and each start makes a new window key and writes a new `agent.token`, so your window and command line lose their key; it also never writes `engine.port`, which the command line and `./formblocks mcp` use to find the engine. Without `FORMBLOCKS_CORS_ORIGINS` the engine refuses a window on any port but 5410 with 403, which shows as a live channel that never opens.
3. Start the window from `frontend/`: `FORMBLOCKS_BACKEND_PORT=[engine] FORMBLOCKS_DATA_DIR=[data] npx vite --port [window] --strictPort`. Vite puts the data folder's key into the page on each load. Point the command line and the MCP server at the same engine with `FORMBLOCKS_DATA_DIR=[data]`.
4. Open it headless with Playwright for Python: `chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])`, and look at 1600 by 900, 1280 by 800, a tablet (1280 by 800 with touch) and a phone (412 by 915 with touch). For the last two add `window.__FORM_PLATFORM__ = Object.freeze({os: 'android', form: 'tablet', keyboard: false})` as an init script, with `form: 'phone'` or `os: 'ios'` as needed. Take screenshots into `/tmp/[lane]/` and read them. Click and type for everything you changed.
5. Law 2, for real, before the page loads:

   ```python
   cdp = await page.context.new_cdp_session(page)
   await cdp.send("Emulation.setCPUThrottlingRate", {"rate": 4})
   await cdp.send("Network.enable")
   await cdp.send("Network.emulateNetworkConditions", {"offline": False, "latency": 150, "downloadThroughput": 200 * 1024, "uploadThroughput": 100 * 1024})
   await page.add_init_script("window.__shifts = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__shifts.push({value: e.value, input: e.hadRecentInput}); }).observe({type: 'layout-shift', buffered: true});")
   await page.goto(url, timeout=150000)
   await page.reload(wait_until="load", timeout=150000)
   ```

   Then do each interaction you built and add up `window.__shifts` entries without `input`. A score above 0 on load or on any of them is a defect to fix. Vite's development server sends hundreds of modules, so under this network a load takes over a minute: give it the time rather than lifting the throttle.
6. The outside agent path: run `./formblocks mcp` as a child process speaking JSON-RPC on its standard input and output, call the tool in one thread, and answer the window's question from Playwright in the other. The question is a dialog; the dock's Chat holds a hidden button of the same name, so pick the visible one (`page.get_by_role("button", name="Allow once", exact=True).locator("visible=true")`). The answer from a test is yours as the person in a scratch data folder, never an agent's on a real one.
7. Agent programs: never sign in. Use the real programs where they install (all four did on 27 November 2026) and a stand-in where one cannot (`sub-skills/add-dock-program/SUB-SKILL.md`). Say which were which.
8. Scripts, screenshots and data stay under `/tmp`, never in the repository. Stop the engine, Vite and the browser when the check is done, each by the process id you started; never by name, since other lanes' engines carry the same name.

## What CI runs

`.github/workflows/ci.yml` runs on pull requests and on pushes to `main` and `compile_v*`: the window's install, typecheck and build, the engine's compile, selfcheck and tests, the frozen engine on three systems, the agents drift check and the text checks. Match these locally before calling a change verified. `.github/workflows/ios.yml` builds the iPhone and iPad app, unsigned, only when someone starts it by hand.

## Reporting

Say which tiers ran and which did not, with the literal exit codes and the lines you relied on. A tier you could not run (no browser for the throttling check, no macOS or Windows computer, no WebKitGTK for a desktop build, no phone or tablet, no real graphics card) is reported as not run, never as passed.
