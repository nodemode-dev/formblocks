# Troubleshooting

Real failure modes from `CHANGELOG.md`, `docs/MANUAL.md` and the HASHOUT logs, each with its fix.

## Starting

| Symptom | Cause and fix |
|---|---|
| The window says "The engine did not answer" | Under `./formblocks serve` the engine gives its key to the first page that loads; use one tab, or start `serve` again. Under `./formblocks`, open the exact address it prints with its `#claim=` code |
| The engine stops with a `formblocks-start-error:` line | It cannot write its data folder, another FormBlocks has that folder, or the port is taken. The line says which; free the folder or port, or give a second copy its own `FORMBLOCKS_PORT` and `FORMBLOCKS_DATA_DIR` |
| The engine exits with code 6 | `FORMBLOCKS_HOST` names an address other than 127.0.0.1; unset it |
| The engine refuses the window's address | Set `FORMBLOCKS_CORS_ORIGINS` for a second copy on other ports |
| The desktop app shows a dialog and closes | The engine's reason (missing engine folder, an exit code, or no answer within 90 seconds) is in the dialog |
| An outside agent is refused on `/api` | Agent tokens open `/mcp` only; use `./formblocks mcp` |

## The parts library

| Symptom | Cause and fix |
|---|---|
| "No parts library yet" | Fetch the library from its card (your consent), or point FormBlocks at a folder holding `parts`, `p` and `LDConfig.ldr` |
| An agent cannot fetch the library | By design: only you can agree to that download |
| The palette says "Reading the parts library" for a while | The first use indexes about 20,000 parts once; later starts reuse the index |
| A part shows as a marked box | The library lacks it; it stays in the model and is listed as missing in the Parts tab |
| A custom part shows only edges | Its triangle or quad lines carry texture numbers; fixed in v0.26.0 |
| Custom parts are filed under "FILE" | Their files start with a `0 FILE` line; fixed in v0.26.0, which rebuilds the index once |

## Building

| Symptom | Cause and fix |
|---|---|
| A part will not seat | Snapping never turns a part: turn it first (R, T, Y). Seen from above, a raised part's studs sit off the pointer; move a stud or two and watch the status bar |
| A ball joint will not turn freely | Turn off Floor, Overlap and Limits in the status bar; a stopped turn says which switch stopped it (v0.26.0) |
| The pivot bounces while turning | Turn off Floor in the status bar (v0.24.0) |
| A moved pivot is lost after saving as `.ldr` | Fixed in v0.26.0: pivots are kept in `.ldr` and `.mpd` too |
| Outlines flicker during Play Build | Fixed in v0.26.0 |

## Files

| Symptom | Cause and fix |
|---|---|
| A file is refused | Every refusal names the file and what to do; a file over 64 MB is refused before it is read |
| Opening asks about a large model | More than 25,000 part lines: choose Open anyway or Cancel; agents pass `large` true to `model.open` |
| A save fails | A locked or read-only place changes nothing and offers Save As |
| Hidden parts are gone after saving | `.ldr` and `.mpd` leave hidden parts out; `.fblk` keeps them |
| A picture is refused from the command line | Pictures are drawn by the window; open the window first |

## Android

| Symptom | Cause and fix |
|---|---|
| Custom parts cannot be added to the library on the device | The data folder is the app's private storage, closed to file managers on a device that is not rooted; issue 37 asks for a way |
| The view does not draw | It needs WebGL 2; without it the rest of the window works and the view says why |

## Related

[[Getting-Started]] · [[Parts-Library]] · [[Desktop-Shell]] · [[Android]]
