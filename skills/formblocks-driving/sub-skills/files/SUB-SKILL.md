---
name: files
description: Opens, starts, saves and exports FormBlocks models, and says what .fblk, .ldr, .mpd and .dat files each keep; exports GLB, OBJ and STL, sends a model to FormShot, and explains where files go on Android, iPhone and iPad. Use when asked to save, save as, export to LDraw or a 3D format, render in FormShot, open or import a model file, start a new model, insert one model into another, when a save or open is refused or asks the person, or when a file saved on a phone or tablet cannot be found.
---

# Files

## The kinds of file

| File | What it is | What it keeps |
| --- | --- | --- |
| `.fblk` | FormBlocks' project file. | The whole model as an LDraw multi-part document (every submodel, placement, colour, position, rotation, step and step name) plus FormBlocks' own state in `0 !FORMBLOCKS` lines: the step shown, hidden parts, open tree rows, snap and grid, current colour, camera and the library update. Renamed to `.mpd` it opens in any LDraw program that reads multi-part files. |
| `.ldr` | An LDraw model. | Parts, colours, positions, rotations, steps, step names and step cameras, and as FormBlocks lines other programs skip: cameras, lights, scene settings, animations, camera paths and the manual's layout and look. No hidden marks, plan, parts bin or view state. It may hold submodels too. |
| `.mpd` | An LDraw multi-part document. | The same as `.ldr`, with each submodel in its own `0 FILE` block; the usual name for a model with submodels. |
| `.dat` | An LDraw part file from the library. | Opened, it becomes a new model holding one placement of that part. Never written. |

A saved file holds references to parts (`3001.dat`), never a part's own lines. Files are written UTF-8 with CR LF line ends, and a save writes a new file beside the old one before putting it in place, so a failed save never leaves half a file.

## The commands

| Command | Kind | Parameters | What it does |
| --- | --- | --- | --- |
| `model.new` | file | `discard` | Starts a new model named Untitled with one empty step and a new history. |
| `model.open` | file | `path`, `discard` | Opens a `.fblk`, `.ldr`, `.mpd` or `.dat` file, or the LDraw model inside a `.io` or `.zip` without a password. |
| `model.save` | file | none | Saves to the `.fblk` the model came from. A model never saved, or opened from an LDraw file, has none: use `model.save_as`. Refused when something else changed that file since it was opened or last saved: tell the person, and save under a new name with `model.save_as`. |
| `model.save_as` | file | `path` | `.fblk` saves the project and makes it the model's file; `.ldr` or `.mpd` exports LDraw and leaves the model's file as it was. Any other ending is refused. |
| `model.insert` | change | `path`, `position`, `submodel` | Brings another `.ldr`, `.mpd` or `.fblk` in as new submodels and places one use of its main model (at `position`, or the origin). |
| `model.recent` | read | none | The last ten files opened or saved, newest first, each with whether it still exists. |
| `model.report` | read | none | What opening reported: lines that could not be read, with their numbers, and the text encoding. |
| `model.info` | read | `table` | The model's name, title, author, licence, file, library update, counts, size and missing parts, with its parts list unless `table` is false (`sub-skills/model-information/SUB-SKILL.md`). |
| `model.set_info` | change | `title`, `author`, `licence` | Changes the main model's header: the title (its file's first line), the author, and the licence, empty or one of the Creative Commons licences the parameter lists. |

Other commands write files of their own and wait for the person like a save: `parts.list_save` (a CSV), the `picture.*` commands (PNG), `play.frame` and `play.frames` (pictures and a video), `manual.make`, `anim.preset_export`, `parts.favourites_export` and `workspace.export` (JSON). Each is in its own sub-skill.

## Paths

- Through MCP, give a full path. Ask the person where they want the file when they have not said. An outside agent may use only the open model's folder and the agent folder (`formblocks_folders` lists both) and never writes over a file.
- On the command line a relative `path` is read from the folder the command was run in.
- A `.fblk` and an LDraw copy are separate writes: `model.save_as` with `/home/me/models/house.fblk`, then with `/home/me/models/house.ldr`.

## Unsaved changes

`model.new` and `model.open` refuse while the open model has unsaved changes ("discard: the open model has unsaved changes"). `formblocks_status` answers `dirty`. Ask the person: save first with `model.save` or `model.save_as`, or pass `discard: true` only once they have said to drop the changes. Never discard to get past the refusal on your own.

## Tabs: several models open

Since 0.21.0 the window keeps up to 24 models open, one per tab, each with its own undo history. Every command works on the model in the active tab.

- `tabs.list` answers `tabs` (each with `id`, `name`, `path`, `dirty`, `parts`, `active`) and `active`.
- `tabs.new` opens a new tab with an empty model and makes it active; nothing open is touched. Prefer it to `model.new` with `discard` when the open model has work in it.
- `tabs.switch` with `id` makes that tab active. `tabs.next` and `tabs.prev` step through them.
- `tabs.close` with `id` refuses while that model has unsaved changes; pass `discard: true` only once the person has said to drop them. Closing the last tab leaves one empty tab.
- `model.examples` lists the example models in the parts library's models folder, with each one's `path` for `model.open`.

The window opens a file into a new tab unless the active tab is empty. `model.open` from an agent replaces the active tab's model, so call `tabs.new` first when the person wants both kept open.

## The person's approval

File commands sent from outside the window wait for the person, like changes (`sub-skills/working-with-the-person/SUB-SKILL.md`). A path outside the folders `formblocks_folders` lists is refused before anything is asked, even when the person has allowed your program always. A model with no file yet has no folder of its own, so its first `model.save_as` goes into the agent folder; tell the person where it is, or ask them to save the model themselves where they want it, after which its folder is open to you too. A model you opened is saved under a new name, never over the person's file. Say where you are about to write before you send it.

## Opening files from elsewhere

- An `.ldr` or `.mpd` from another LDraw program opens with every part reference, submodel and step. Lines FormBlocks does not use (comments, unknown commands) are kept in place and written back.
- Other `.ldr` and `.mpd` files that the model uses are brought in as submodels when they lie in its folder or below it, and the first issue names them. Shapes drawn inside a file itself (line types 2 to 5) are kept but not drawn, exported or counted, and an issue says which block holds them.
- `model.open` answers `issueCount` and the first issues; `model.report` lists them all. A file that is not UTF-8 is read as code page 1252.
- A part the library does not have is kept, drawn as a warning box and saved unchanged.
- A file over 64 MB is refused before it is read. A file with more than 25,000 part lines (every submodel and every file it brings in counted) is answered with a sentence that says how many it holds and that opening may take minutes and much memory; the open model stays as it was until you ask again with `large: true`. Ask the person before you do: the window offers them Open anyway or Cancel for the same file.
- An empty file opens as an empty model named after the file. A submodel that uses itself opens, with the closing use kept as a marked box and named in `model.report`.
- Every refusal names the file and says what to do next. A path that is not there says it may have been moved or deleted; ask the person for the right path.
- Which parts are hidden or frozen, the camera, the plan and the parts bin are kept in a `.fblk` and left out of an exported `.ldr` or `.mpd`; the hidden parts themselves are written there like all others. Each part's glow, material and kept pivot, cameras, lights, scene settings, animations, camera paths and the manual's layout are written into all three.

## After saving

Read the answer: `written` (the path), `writtenKind`, `bytes`, and `dirty` false after a `.fblk` save. Exporting `.ldr` or `.mpd` does not clear `dirty`, because the project itself was not saved.

## Phones and tablets

FormBlocks for Android, iPhone and iPad never shows or asks for a path, so do not tell the person to type one. A command with a path of its own writes inside the app, where no file manager looks; have the person use the window's menus there instead, which hand the file to the system.

- The first export asks where exports go: a place chosen each time, or always one folder (`Documents/FormBlocks/Exports` on Android, the Exports folder of FormBlocks in the Files app on iPhone and iPad). Preferences, General, "Where exports are saved" changes it.
- On Android the one folder needs All files access. Refused, FormBlocks asks for a place each time instead; nothing else needs it.
- The notice after a save names the file and its folder. "I cannot find my file" starts there: ask what the notice said, then look in that folder.
- Exports of several files (a manual, one picture per step, an OBJ) arrive as a new folder. A name already taken becomes `name (2)`; nothing is replaced.
- Terminals, FormShot and FormDesign are not available there, and videos from commands are frames without an MP4.

## 3D export and FormShot

- `model.export` with `path` ending `.glb`, `.obj` or `.stl` (and `quality` `low`, `standard` or `high`). GLB keeps submodels as nodes, one material per LDraw colour, saved views and step cameras as cameras, and lights, with +Y up. OBJ writes a `.mtl` beside it, with smoothing groups and, unless `quads` is false, quads. STL is one mesh with +Z up, for printing. `size` is `scene`, one unit for one LDU so a brick is 20 wide, or `real`, metres (millimetres in STL); left out, it is scene for GLB and OBJ and real for STL, which prints at its true size. Hidden parts are left out; `missing` names parts the library lacks. Only lights that are on are exported (`sub-skills/lights-and-scene/SUB-SKILL.md`).
- `formshot.send` exports a GLB into the GoF hand-off folder, writes its entry in `gof.json` and starts FormShot with it; `open: false` skips starting it, `sync: true` re-sends after every change until `sync: false`. `formshot.status` says where the folder is and whether FormShot was found. Tell the person when `started` is false and why.
