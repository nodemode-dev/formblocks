---
name: picture-round-trip
description: Explains how a FormBlocks picture travels between the engine, which has no renderer and writes the file, and the window, which draws it off screen, for the person's Save Picture and for the picture, render, Play Build and building manual commands. Use when changing or debugging picture saving, a picture command that times out, refuses with no window or writes a wrong image, the picture routes, or anything else the engine must ask the window to compute.
---

# The picture round trip

Load `sub-skills/laws-and-logs/SUB-SKILL.md` first. The engine owns all state and work, but it has no renderer and must not grow one: the window already holds the scene, the meshes and the colours. So a picture is always drawn by a window and always written by the engine. `backend/HASHOUT_LOG.md` ("The window draws pictures and the engine writes them", and the entry on `picture.save` letting go of the model) and `frontend/HASHOUT_LOG.md` ("Save Picture is a panel over the view") hold the reasons.

## The two directions

| Who starts it | Path |
| --- | --- |
| The person, File, Save Picture | `frontend/src/ui/picture.ts` draws through the viewport and posts the PNG bytes to `POST /api/picture/file?path=`, which checks and writes them like every other file (`files.resolve`, `files.write`: a full path, an existing folder, written beside and renamed into place). |
| A command, `picture.save` or `picture.steps` | `backend/app/cmd/commands/picture.py` checks the path, size, step and view, then `broker.ask(spec)` in `backend/app/services/picture.py`. The broker publishes `{type: picture, id, spec}` on the live channel and waits; `frontend/src/ui/picture-agent.ts` hears it, waits until the window has caught up with the revision the engine named (at most ten seconds), draws, and posts the bytes to `POST /api/picture/answer/{id}`, or `?error=` with a sentence. The command then writes the file. |
| `picture.render`, `play.frame`, `play.frames`, `manual.make` | The same round trip with more in the `spec`: the samples of a render, the animation and its moment in `play`, the frame and outline of a manual's picture, a camera's lens and blur. |
| `manual.preview` | A queue in `backend/app/manual/drawing.py` asks for the missing pictures after the command has answered, one at a time, keeps them by what they show, and tells the window as each is ready. |
| The person, Record or Save Video | The window records its own canvas and posts the video to `POST /api/picture/video?path=`; the engine checks its first bytes and writes it. |

`GET /api/picture/window` answers whether a window is connected and how many.

## The engine's side

- With no window connected, `broker.ask` refuses at once in one sentence; a window that closes while drawing ends the wait with its own sentence. The wait is otherwise `WAIT_SECONDS` (90).
- Every window connected hears the request and draws; the first answer fills the slot and later ones are refused as unknown, so several windows are harmless.
- The bytes are checked to be a PNG with sides of 16 to 8192 pixels (`SPEC.md` 19.3) before anything is written; a body over 256 MB is refused with 413. Both routes need the window key; a tab's token is refused.
- A `file` command runs holding the document's lock, and the window, while it draws, reads the model's changes through routes that take the same lock. `_unlocked` releases every hold of the lock for the wait and takes them back after, so the command cannot deadlock against the window that serves it.
- `picture.steps` asks once per step of the submodel being edited and writes `name-01.png` onwards into an existing folder, with at least two digits so the files sort.
- `automation/mcp.py` checks before it asks: the folders of `granted.py`, then the arguments and the command's `@precheck`, the open window among them, and only then the question to the person. So a call that cannot run is refused at once.

## The window's side

- `frontend/src/view/picture.ts`, `drawPicture`, renders the same scene into a multisampled target of at most 2048 by 2048 and moves the camera's view offset across the picture tile by tile, so 8192 pixels need no larger buffer and the canvas on screen is never resized or read. Tiles are read bottom up into one RGBA array that a 2D canvas encodes as PNG; a transparent picture is divided by alpha first.
- While drawing, the model gets a plain look (no selection wash, no hover outline), the ghost and everything drawn only for editing (`marks` in `view/index.ts`, every `SceneTool`) is hidden, the ground follows the switch, earlier steps fade towards the background; everything is put back after and one frame is asked for. Pictures run one after another through a queue.
- A named view (`corner` is the viewport's `iso`) frames every part with a rig of its own, so the person's camera never moves. A size left out is the view's own size times `scale`.
- `frontend/src/view/extras.ts` binds the picture and the other window extras once, so the viewport's shell type does not change.

## Adding something else the engine must ask the window for

Follow the same shape: a broker in the router with one slot per request id, a live message the window answers by posting to an answer route, a refusal at once when no window is connected, the lock let go while waiting, and the result checked by the engine before it is used or written. Never let the window write a file itself, and never let the engine trust the window's bytes unchecked.

## Checking

Run an engine and window of your own (`sub-skills/verify/SUB-SKILL.md`), then as an outside agent through `./formblocks mcp`, answering Allow once in the window through Playwright: a named view at a typed size, a step by number on white without the ground, a transparent picture, `picture.steps` into a folder, and each refusal. Read every PNG back and look at it. Without a window, the command line's `picture.save` must refuse at once.
