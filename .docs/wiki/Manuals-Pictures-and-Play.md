# Manuals, Pictures and Play

Everything FormBlocks makes from a model besides the model file: building manuals (printable step-by-step instructions), pictures (Save Picture and pictures of each step), Render Image (path traced), Play Build (the build as an animation, recorded as video), 3D export and Send to FormShot. The engine owns the commands and the files; the window draws every picture and frame, because the drawing happens in its WebGL view.

## Layout

| Path | What lives there |
|---|---|
| `backend/app/manual/styles.py` | The manual styles (14 built in, Instruction the default) and their palettes |
| `backend/app/manual/custom.py` | Styles of your own (Customise, Save Style, From FormDesign) |
| `backend/app/manual/layout.py`, `explode.py` | Page layout of a manual, insertion arrows and parts pulled out along their joins |
| `backend/app/manual/html.py`, `formdesign.py` | The manual as an HTML page for any browser; with FormDesign installed, a `.fdes` document and a PDF |
| `backend/app/doc/manual_layout.py`, `backend/app/cmd/commands/manual_layout.py` | The manual layout (Automatic or Manual), its seven `manual.layout_*` commands, kept in the model file |
| `backend/app/cmd/commands/manual.py` | `manual.styles`, `manual.make`, `manual.install_templates` |
| `backend/app/cmd/commands/picture.py`, `backend/app/services/picture.py` | `picture.save` and `picture.steps`: the engine asks the window to draw and writes the PNG |
| `backend/app/cmd/commands/render.py` | `picture.render` (Render Image) and `view.realistic_toggle` |
| `backend/app/cmd/commands/play.py`, `backend/app/services/play.py` | `play.kinds`, `play.start`, `play.stop`, `play.frame`, `play.frames` (an MP4 when ffmpeg is present) |
| `backend/app/cmd/commands/export.py`, `backend/app/doc/export.py` | GLB, OBJ with MTL, and STL in millimetres |
| `backend/app/services/formshot_link.py` | Send to FormShot through the Form apps' shared folder, and Keep in Sync |
| `frontend/src/ui/manual-dialog.ts`, `manual-layout.ts` | Make Building Manual and its Layout section |
| `frontend/src/view/picture.ts`, `path-trace.ts`, `bvh.ts`, `bvh-worker.ts`, `realistic.ts`, `env-light.ts` | Pictures, the path tracer and its acceleration structure, the realistic viewport and studio lighting |
| `frontend/src/view/play.ts`, `player.ts`, `frontend/src/ui/play-bar.ts` | Play Build's 15 animations and its bar |
| `frontend/src/ui/render-image.ts`, `render-prefs.ts` | The Render Image dialog and its settings |

## How it works

A picture request goes to the engine, which sends the window a picture event over the live socket; the window draws the view (or a saved view) off screen, returns a PNG, and the engine checks it and writes it. With no window open the request is refused, and a window that closes first leaves nothing written. Render Image works the same way with the path tracer, in the background with progress and Cancel; later renders wait their turn.

Make Building Manual takes the submodel being edited, its steps (or the manual layout you arranged by hand), and a style. Each step gets an orthographic picture with the parts it adds outlined, insertion arrows where parts go in from the side, sub-assembly callouts, and a parts box with counts; the manual ends with the finished model from three sides and a parts list. The result is an HTML page, and with FormDesign also an editable FormDesign document and a PDF.

Play Build animates the parts arriving in building order without changing the model; Record saves one run as WebM, and `play.frames` gives every frame and, with ffmpeg, an MP4.

## The contract

1. Pictures and frames are drawn by the window; engine commands never draw. Keep the no-window refusal.
2. The manual layout never changes the model's steps; Start Again returns to them.
3. Manual styles and the FormDesign templates stay in step: `manual.install_templates` installs the styles into FormDesign's gallery.

## Gotchas

- Render Image and the realistic viewport were run on a software renderer only; transparent parts stay noisy at 256 samples (v0.26.0).
- Callouts in a manual layout go one level deep, and earlier steps are not faded in manual layout pictures (v0.26.0).
- On Android, Send to FormShot and FormDesign layout are not available, and the build movie is saved as PNG frames.

## Related

[[Engine-and-Commands]] · [[Manual-Manuals-Pictures-and-Play]] · [[Agents-and-MCP]]
