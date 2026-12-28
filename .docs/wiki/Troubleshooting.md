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
| A part will not snap | Look whether **Snap** in the status bar is on. Snapping never turns a part: turn it first (R, T, Y), or use the join tool (L) |
| A ball joint will not turn freely | In **Building rules** in the status bar turn off **Floor**, **Overlap Check** and **Ball Socket Limits**; a stopped turn says which of them stopped it |
| The pivot bounces while turning | Turn off **Floor** in **Building rules** |
| A panel, the tool rail or the step strip is gone | A panel: choose its name in the **Window** menu, or **Reset Panels**. The rest: the small arrow after the four workspaces, **What Shows on the View...** |
| A button over the view is in the way or gone | The small arrow after the four workspaces, **Arrange View Buttons**: drag it, or press **Reset** |
| The round keys are gone on a tablet or phone | They come when a part is selected or held |
| The side columns are gone in a small window | They are drawers there: press the named button at the edge of the view |
| Colours change although only a new part should have the colour | Parts were selected. Press Esc before you choose a colour, and Ctrl+Z to take it back |
| The model has vanished from the view | Press F. If it stays away, press Shift+H, since parts may be hidden |

## Lights, animations and manuals

| Symptom | Cause and fix |
|---|---|
| The model is dark | **Scene**: turn on **Built-in light**, or press **Built-in** under **Ready-made lighting** |
| A light casts no shadow | Look whether **Shadows** is off for the scene. At most four lights cast a shadow at once in the view, and a bulb counts as two; **Render Image** has no such limit |
| **Save Video...** gives only pictures | An MP4 needs the program ffmpeg on your computer. Without it, record the view as WebM |
| Background blur does not show | It is seen in **Render Image** only |
| The manual shows only part of the model | It shows the submodel you are editing; leave the submodel (Esc) |
| FormDesign was not found | Press **Find** in the Manual workspace, or give the app or its folder in Preferences, Building. Print or PDF and Web page work without it |
| A new manual is called `manual-2.fdes` | You had changed `manual.fdes` in FormDesign, so it was left alone |

## Files

| Symptom | Cause and fix |
|---|---|
| A file is refused | Every refusal names the file and what to do; a file over 64 MB is refused before it is read |
| Opening asks about a large model | More than 25,000 part lines: choose Open anyway or Cancel; agents pass `large` true to `model.open` |
| A save fails | A locked or read-only place changes nothing and offers Save As |
| Hidden parts show again after saving | `.ldr` and `.mpd` write hidden parts like all others and do not keep the mark that they were hidden; `.fblk` keeps it |
| A picture is refused from the command line | Pictures are drawn by the window; open the window first |

## Android, iPhone and iPad

| Symptom | Cause and fix |
|---|---|
| An export cannot be found | Read the message after saving: it names the file and the folder. More in [[Manual-Android]], "I cannot find my file" |
| Exports ask for a place each time | Preferences, General, **Where exports are saved**. The other choice needs access to all files, which Android asks you for |
| Parts of your own cannot be added | Preferences, Library and agents, **Add Parts...** |
| The library is not in the file manager | It is kept inside the app. On Android, Preferences, Library and agents can keep it in Documents/FormBlocks |
| The view does not draw | It needs WebGL 2; without it the rest of the window works and the view says why |
| The iPhone app no longer opens after a week | With a free Apple Account an app runs for 7 days: build it again · see [[Manual-iPhone-and-iPad]] |

## Related

[[User-Manual]] · [[Getting-Started]] · [[Parts-Library]] · [[Desktop-Shell]] · [[Android]] · [[iOS]]
