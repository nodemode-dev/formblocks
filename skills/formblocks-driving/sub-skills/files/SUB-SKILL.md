---
name: files
description: Opens, starts, saves and exports FormBlocks models, and says what .fblk, .ldr, .mpd and .dat files each keep. Use when asked to save, save as, export to LDraw, open or import a model file, start a new model, insert one model into another, or when a save or open is refused or asks the person.
---

# Files

## The kinds of file

| File | What it is | What it keeps |
| --- | --- | --- |
| `.fblk` | FormBlocks' project file. | The whole model as an LDraw multi-part document (every submodel, placement, colour, position, rotation, step and step name) plus FormBlocks' own state in `0 !FORMBLOCKS` lines: the step shown, hidden parts, open tree rows, snap and grid, current colour, camera and the library update. Renamed to `.mpd` it opens in any LDraw program that reads multi-part files. |
| `.ldr` | An LDraw model. | Parts, colours, positions, rotations, steps and step names. No hidden marks, no view state. It may hold submodels too. |
| `.mpd` | An LDraw multi-part document. | The same as `.ldr`, with each submodel in its own `0 FILE` block; the usual name for a model with submodels. |
| `.dat` | An LDraw part file from the library. | Opened, it becomes a new model holding one placement of that part. Never written. |

A saved file holds references to parts (`3001.dat`), never a part's own lines. Files are written UTF-8 with CR LF line ends, and a save writes a new file beside the old one before putting it in place, so a failed save never leaves half a file.

## The commands

| Command | Kind | Parameters | What it does |
| --- | --- | --- | --- |
| `model.new` | file | `discard` | Starts a new model named Untitled with one empty step and a new history. |
| `model.open` | file | `path`, `discard` | Opens a `.fblk`, `.ldr`, `.mpd` or `.dat` file. |
| `model.save` | file | none | Saves to the `.fblk` the model came from. A model never saved, or opened from an LDraw file, has none: use `model.save_as`. |
| `model.save_as` | file | `path` | `.fblk` saves the project and makes it the model's file; `.ldr` or `.mpd` exports LDraw and leaves the model's file as it was. Any other ending is refused. |
| `model.insert` | change | `path`, `position`, `submodel` | Brings another `.ldr`, `.mpd` or `.fblk` in as new submodels and places one use of its main model (at `position`, or the origin). |
| `model.recent` | read | none | The last ten files opened or saved, newest first, each with whether it still exists. |
| `model.report` | read | none | What opening reported: lines that could not be read, with their numbers, and the text encoding. |
| `model.info` | read | `table` | The model's name, title, author, licence, file, library update, counts, size and missing parts, with its parts list unless `table` is false (`sub-skills/model-information/SUB-SKILL.md`). |
| `model.set_info` | change | `title`, `author`, `licence` | Changes the main model's header: the title (its file's first line), the author, and the licence, empty or one of the Creative Commons licences the parameter lists. |

Two other commands write files of their own and wait for the person like a save: `parts.list_save` (a CSV, `sub-skills/parts-list/SUB-SKILL.md`) and `picture.save` with `picture.steps` (PNG pictures, `sub-skills/pictures/SUB-SKILL.md`).

## Paths

- Through MCP, give a full path. Ask the person where they want the file when they have not said.
- On the command line a relative `path` is read from the folder the command was run in.
- A `.fblk` and an LDraw copy are separate writes: `model.save_as` with `/home/me/models/house.fblk`, then with `/home/me/models/house.ldr`.

## Unsaved changes

`model.new` and `model.open` refuse while the open model has unsaved changes ("discard: the open model has unsaved changes"). `formblocks_status` answers `dirty`. Ask the person: save first with `model.save` or `model.save_as`, or pass `discard: true` only once they have said to drop the changes. Never discard to get past the refusal on your own.

## The person's approval

File commands sent from outside the window wait for the person, like changes (`sub-skills/working-with-the-person/SUB-SKILL.md`). `model.save_as` to a path outside the folder of the model's own file asks every time, even when the person has allowed your program always; a model with no file yet has no folder, so its first `model.save_as` always asks. Say where you are about to write before you send it.

## Opening files from elsewhere

- An `.ldr` or `.mpd` from another LDraw program opens with every part reference, submodel and step. Lines FormBlocks does not use (comments, unknown commands) are kept in place and written back.
- `model.open` answers `issueCount` and the first issues; `model.report` lists them all. A file that is not UTF-8 is read as code page 1252.
- A part the library does not have is kept, drawn as a warning box and saved unchanged.
- A file over 64 MB is refused before it is read. A file with more than 25,000 part lines (every submodel counted) is answered with a sentence that says how many it holds and that opening may take minutes and much memory; the open model stays as it was until you ask again with `large: true`. Ask the person before you do: the window offers them Open anyway or Cancel for the same file.
- An empty file opens as an empty model named after the file. A submodel that uses itself opens, with the closing use kept as a marked box and named in `model.report`.
- Every refusal names the file and says what to do next. A path that is not there says it may have been moved or deleted; ask the person for the right path.
- The hide tool's hidden parts and the camera with its saved views are kept in a `.fblk` and left out of an exported `.ldr` or `.mpd`.

## After saving

Read the answer: `written` (the path), `writtenKind`, `bytes`, and `dirty` false after a `.fblk` save. Exporting `.ldr` or `.mpd` does not clear `dirty`, because the project itself was not saved.
