---
name: scene-and-animation
description: Maps the code behind FormBlocks' lights, scene settings, cameras, chained animations, own animation types, presets, camera paths and videos, in the engine and in the 3D view, with the rules that keep the two in step. Use when changing how something is lit, framed or animated, adding a Play Build kind, a light setup, a preset or a recipe field, when a video differs from the view, or when a thing drawn over the view shows up in a picture.
---

# Lights, cameras and animations in the code

Load `sub-skills/laws-and-logs/SUB-SKILL.md` first. The engine keeps and checks; the window draws. Every number that both use is decided once, in the engine or in a pure module of `frontend/src/view/`, and written down in `spec/SPEC.md` 15.5 to 15.8 and 19.6 to 19.10.

## Lights, scene settings, cameras

| Where | What |
| --- | --- |
| `backend/app/doc/lights.py` | A light's fields and limits, brightness (`power` to `intensity`), the ready-made setups in `RIGS` |
| `backend/app/doc/scene.py`, `doc/camera.py`, `doc/views.py` | Scene settings; saved views, which are the cameras |
| `backend/app/cmd/commands/lights.py`, `scene.py`, `saved_views.py`, `cmd/aiming.py` | The commands `lights.*`, `scene.*`, `cameras.*`, `views.*`; aiming and the `axes` parameter |
| `frontend/src/view/scene-types.ts` | The shapes the engine answers |
| `frontend/src/view/scene-link.ts`, `scene-lights.ts`, `soft-shadows.ts`, `scene-floor.ts`, `backdrop.ts` | One copy of the scene kept fresh by the live message `scene`, and what draws it in the view and in pictures |
| `frontend/src/view/trace-lights.ts`, `path-trace.ts` | The same lights in Render Image |
| `frontend/src/view/scene-objects.ts`, `frame-guide.ts` | The marks that are picked and dragged; the frame of a camera's picture |
| `backend/app/services/environments.py`, `backend/app/data/environments/` | The photographed environments; `frontend/src/view/environment.ts` reads one and takes its sun out |
| `frontend/src/view/stage-floor.ts`, `floor-mirror.ts` | The floor one sees, and the model mirrored in it. `scene-floor.ts` is the unseen one that only takes shadows |
| `backend/app/services/sharpen.py`, `backend/app/data/sharpen/` | Makes a material's small picture four times as large and reads its relief; `frontend/src/view/surface.ts` asks for it |
| `backend/app/doc/surface.py`, `services/materials.py`, `routers/materials.py`, `cmd/commands/material.py` | Materials: their one written form, the library, its pictures and drawn maps, the commands |
| `frontend/src/view/surface.ts`, `surface-hub.ts`, `trace-surfaces.ts` | Materials in the view (seen from three sides) and in Render Image |
| `backend/app/form_patina.py`, `form_patina_routes.py`, `form_presets/`, `frontend/src/patina/` | FormMaterials, the family's own files. Never edit them here; they are the same bytes in every app |
| `frontend/src/ui/scene/`, `frontend/src/ui/materials/` | The Scene workspace; the Materials panel |

Rules: a light is equally bright in the view, a picture and a render, so change brightness only in the engine's rule and in both drawers. A preview while a slider is dragged goes through `SceneLights.preview`, and one command is sent when it is let go. A model without lights or changed settings must draw and save exactly as before. Whatever changes how a material, an environment or the floor looks is changed in the view's shader and in `path-trace.ts` together, then compared in the plain view, the Realistic Viewport and a render.

## Animations

| Where | What |
| --- | --- |
| `backend/app/doc/animations.py` | The shapes, limits and checks of animations and paths, and how they follow edits of the model |
| `backend/app/services/anim_library.py`, `anim_presets.py` | Own types and presets in the data folder; the built-in recipes and presets, data only |
| `backend/app/cmd/commands/anim.py`, `paths.py`, `play.py`, `cmd/anim_tools.py` | The commands; `anim.get` answers a sequence with everything it names |
| `frontend/src/view/anim-types.ts` | The same shapes for the window. A new word or field changes both files |
| `frontend/src/view/play.ts`, `play-kinds.ts`, `play-tools.ts` | The 15 kinds: `makePlan` gives a pose, a tint and an opacity for every part at any time |
| `frontend/src/view/recipe.ts`, `sequence.ts` | Own types; chains of clips and which clip has which part |
| `frontend/src/view/camera-track.ts`, `path-curve.ts`, `ease.ts` | Camera moves and paths; pure, no page |
| `frontend/src/view/player.ts` | Plays, scrubs, previews, records |
| `frontend/src/view/path-edit.ts`, `scene-tool.ts` | The path drawn and edited in the view, and the base for any such tool |
| `frontend/src/ui/animate/`, `frontend/src/ui/paths/` | The Animate workspace; `player-link.ts` is the only module there that calls the player, `studio.ts` holds the state |

Rules:

- A plan is a function of time alone. Never keep state between frames, or a scrub, a video and the view will differ.
- See-through is `opacity`, never a tint toward the background.
- A Play Build kind is added in `services/play.py` (id, name, sentence), `view/play-kinds.ts` and a nearest recipe in `anim_presets.py`; every surface lists it from there.
- What is drawn only for editing (marks, rings, handles, paths) belongs to an overlay or to the `marks` of `view/index.ts`, so that it is in no picture, video or thumbnail.
- An edit is saved when the hand lets go: each save is one undo step.

## Checking

Engine: save, reopen as `.fblk` and `.ldr`, save again and compare the bytes; an old file must come back unchanged. Window: take `play.frame` at five moments and look at them; scrub to the same moment twice and compare; record once. Lights: one `picture.save` and one `picture.render` of the same camera side by side. A page without a graphics card draws slowly but rightly; say that no real one was used.
