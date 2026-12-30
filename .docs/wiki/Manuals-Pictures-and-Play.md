# Manuals, Pictures and Play

Everything FormBlocks makes from a model besides the model file: building manuals (the Manual workspace), pictures (Save Picture and pictures of each step), Render Image (path traced), Play Build and chained animations (the Animate workspace, saved as video), the lights and cameras they are taken with (the Scene workspace), 3D export and Send to FormShot. The engine owns the commands and the files; the window draws every picture and frame, because the drawing happens in its WebGL view.

## Layout

| Path | What lives there |
|---|---|
| `backend/app/manual/styles.py` | The manual styles (14 built in, Instruction the default) and their palettes |
| `backend/app/manual/custom.py` | Styles of your own (Save as My Style, From FormDesign) |
| `backend/app/manual/book.py`, `pages.py`, `arrange.py`, `fitting.py`, `measure.py`, `geometry.py` | A manual as pages of items: which steps on which page, where each box stands, pictures fitted to what is drawn, text widths |
| `backend/app/manual/drawing.py`, `maker.py`, `explode.py` | The pictures a manual asks the window for, making and stopping, insertion arrows and parts pulled out along their joins |
| `backend/app/manual/html.py` | The pages as an HTML file for any browser |
| `backend/app/manual/formdesign.py`, `formdesign_doc.py`, `formdesign_look.py`, `backend/app/services/formdesign_link.py` | The same pages as an editable `.fdes` document and a PDF; finding FormDesign and opening the document in it |
| `backend/app/doc/manual_layout.py` | What the model file keeps: the steps of the manual, its look, details, notes and each step's own view and places |
| `backend/app/cmd/commands/manual.py`, `manual_look.py`, `manual_layout.py`, `manual_details.py`, `manual_preview.py`, `manual_formdesign.py` | The 31 `manual.*` commands |
| `backend/app/cmd/commands/anim.py`, `paths.py`, `backend/app/doc/animations.py` | Chained animations, own types, presets and camera paths |
| `backend/app/cmd/commands/scene.py`, `lights.py`, `backend/app/doc/scene.py`, `lights.py` | Scene settings, cameras, lights and the ready-made setups |
| `backend/app/cmd/commands/picture.py`, `backend/app/services/picture.py` | `picture.save` and `picture.steps`: the engine asks the window to draw and writes the PNG |
| `backend/app/cmd/commands/render.py` | `picture.render` (Render Image) and `view.realistic_toggle` |
| `backend/app/cmd/commands/play.py`, `backend/app/services/play.py` | `play.kinds`, `play.start`, `play.stop`, `play.frame`, `play.frames` (an MP4 when ffmpeg is present) |
| `backend/app/cmd/commands/export.py`, `backend/app/doc/export.py` | GLB, OBJ with MTL, and STL in millimetres |
| `backend/app/services/formshot_link.py` | Send to FormShot through the Form apps' shared folder, and Keep in Sync |
| `frontend/src/ui/manual/`, `frontend/src/ui/manual-layout.ts` | The Manual workspace: pages, dragging on the page, the look panel, saving and printing; the Steps tab |
| `frontend/src/ui/animate/`, `frontend/src/ui/paths/` | The Animate workspace: library, timeline, settings, own types, Save Video; the camera path panel |
| `frontend/src/ui/scene/` | The Scene workspace: ready-made lighting, lights, cameras, settings, looking through a camera |
| `frontend/src/view/picture.ts`, `path-trace.ts`, `bvh.ts`, `bvh-worker.ts`, `realistic.ts`, `env-light.ts` | Pictures, the path tracer and its acceleration structure, the realistic viewport and studio lighting |
| `frontend/src/view/surface.ts`, `surface-hub.ts`, `trace-surfaces.ts`, `environment.ts`, `stage-floor.ts` | Surface materials, photographed environments and the floor, in the view and in the path tracer |
| `frontend/src/view/play.ts`, `play-kinds.ts`, `player.ts`, `frontend/src/ui/play-bar.ts` | Play Build's 15 animations and its bar |
| `frontend/src/view/sequence.ts`, `recipe.ts`, `anim-types.ts` | A chain of clips as one plan; own types drawn from their recipe; the shapes shared with the engine |
| `frontend/src/view/camera-track.ts`, `path-curve.ts`, `path-edit.ts`, `scene-tool.ts` | Camera moves over time, camera paths, and drawing and dragging them in the view |
| `frontend/src/view/scene-lights.ts`, `soft-shadows.ts`, `backdrop.ts`, `scene-objects.ts`, `frame-guide.ts`, `trace-lights.ts` | The model's lights in the view, shadows, backgrounds, the marks for lights and cameras, the camera's frame, and the same lights in Render Image |
| `frontend/src/ui/render-image.ts`, `render-prefs.ts` | The Render Image dialog and its settings |

## How it works

A picture request goes to the engine, which sends the window a picture event over the live socket; the window draws the view (or a saved view) off screen, returns a PNG, and the engine checks it and writes it. With no window open the request is refused, and a window that closes first leaves nothing written. Render Image works the same way with the path tracer, in the background with progress and Cancel; later renders wait their turn.

A manual is laid out by the engine as pages of items: rectangles, lines, texts and pictures, each named after what it is (picture, parts, number, detail, note and so on). `manual.preview` answers those pages at once and draws their pictures at screen size in the background; the Manual workspace shows them. `manual.make` writes the same pages at full size as `manual.html`, and with FormDesign as `manual.fdes` and `manual.pdf`. Picture ids name their content, so a page is drawn again only when something in it changed. The look and every change of place are kept in the model file and are undo steps.

Play Build animates the parts arriving in building order without changing the model. A chained animation is a list of clips and a camera track; `makeSequence` turns it into the same kind of plan the player already plays, so the bar, the timeline, recordings and single frames share one player. The engine sends the animation with everything it names, so a frame needs no second question. Record saves one run as WebM, and `play.frames` gives every frame and, with ffmpeg, an MP4.

Lights have one measure of brightness: `power` 50 lights a white surface fully at any distance. The view, the realistic viewport, pictures, animations and Render Image all read the same state. A model without lights or scene settings draws as it always did.

## The contract

1. Pictures and frames are drawn by the window; engine commands never draw. Keep the no-window refusal.
2. The manual layout never changes the model's steps; Start Again returns to them.
3. Manual styles and the FormDesign templates stay in step: `manual.install_templates` installs the styles into FormDesign's gallery.
4. A FormDesign document or PDF a person has changed is never written over; the new one gets a number.
5. Marks for editing (selection, rings, handles, lights, cameras, paths) are never drawn in a picture, a recording or a frame.

## Gotchas

- Transparent parts stay noisy in Render Image at 256 samples. The checks of each release draw the realistic viewport, lights and shadows with software only.
- At most four lights cast a shadow in the view at once, a bulb counting as two; two on a touch screen. Render Image has no limit.
- The FormDesign document was made and exported with FormDesign 0.99.1's own core; FormDesign's window showing it, and an installed FormDesign on macOS and Windows, have not been seen.
- Callouts in a manual layout go one level deep.
- On Android and iOS, Send to FormShot and FormDesign are not available and there is no ffmpeg, so a video is WebM or pictures.

## Related

[[Engine-and-Commands]] · [[Agents-and-MCP]] · for users: [[Manual-Building-Manuals]] · [[Manual-Animation]] · [[Manual-Lights-and-Cameras]] · [[Manual-Manuals-Pictures-and-Play]]
