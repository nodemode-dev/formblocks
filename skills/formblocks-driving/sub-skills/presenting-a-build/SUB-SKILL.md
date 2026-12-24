---
name: presenting-a-build
description: The end to end workflow for finishing and showing a FormBlocks model - check it holds together, put its steps in a sensible order, light it and take the title picture, make building instructions with manual.make, and a build video with play.frames or a manual with its video in one call. Use when asked to finish, package, present, publish or share a build, or for instructions and a video together.
---

# Presenting a build

A finished model is shown four ways: the model file, a title picture, building instructions, and a video of it going together. Each step below uses commands described in its own sub-skill; this is the order that works.

## 1. Check it holds together

- `model.connections` (building-in-bulk): one group and no `floating` parts is a model that holds together. Floating parts are usually a part placed a little off; `select.floating` selects them to fix.
- `overlap.check` and the checking-a-model sub-skill for parts inside each other.

## 2. Order the steps

- `step.list` shows what each step adds. A good step adds a few parts that can all be seen from the corner view and sit on parts already built; use `step.reorder`, `step.move_to_new` and `step.break_after` (steps, building-in-order) until every step does.
- Look at one step with `picture.save step=N view=corner fade=true` before making a manual of 40 pages.

## 3. The title picture

- `lights.setup rig=three-point` (or a mood the person named; lights-and-scene), `camera.view name=corner`, `cameras.add name=Title lens=50 aspect=16:9` (camera-and-views).
- `picture.save camera=Title`, look at it, then `picture.render camera=Title` when the person wants a realistic one. Lights do not change the manual's pictures, so the order does not matter.

## 4. Instructions

- `manual.styles`, `manual.look_set` for the style and view, a detail or a note where a step needs one (manual-pages), then `manual.make folder=...` (building-manuals). Read the cover and one step picture before calling it done. `style=all` makes every style for the person to choose from.

## 5. The video

- `play.frame kind=... at=0.5` to see a kind on this model, then `play.frames folder=... kind=... fps=30` (play-build). Rain, exploded and orbit suit most models; flipbook matches the manual's steps one to one.
- For a film with more than one act, `anim.preset_apply preset=Showcase` and `play.frames animation=Showcase` (animations). It plays in the model's own light.

## In one call

`manual.make folder=... animation=exploded` (a kind, or a saved animation's name) makes the manual and a 1280 by 720 build video in its `video` folder, shown at the top of `manual.html` (hidden when printed). The answer's `animation` has the video's path, frames and seconds.

## In the window

The person can do the same in the workspaces: Scene for light and cameras, Animate for the film, Manual for the instructions, whose More choices has the build video. `workspace.show` opens each (workspaces). Everything that saves or exports is gathered in the top bar's Share menu.
