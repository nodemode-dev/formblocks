---
name: presenting-a-build
description: The end to end workflow for finishing and showing a FormBlocks model - check it holds together, put its steps in a sensible order, make building instructions with manual.make, and a build video with play.frames or a manual with its video in one call. Use when asked to finish, package, present, publish or share a build, or for instructions and a video together.
---

# Presenting a build

A finished model is shown three ways: the model file, building instructions, and a video of it going together. Each step below uses commands described in its own sub-skill; this is the order that works.

## 1. Check it holds together

- `model.connections` (building-in-bulk): one group and no `floating` parts is a model that holds together. Floating parts are usually a part placed a little off; `select.floating` selects them to fix.
- `overlap.check` and the checking-a-model sub-skill for parts inside each other.

## 2. Order the steps

- `step.list` shows what each step adds. A good step adds a few parts that can all be seen from the corner view and sit on parts already built; use `step.reorder`, `step.move_to_new` and `step.break_after` (steps, building-in-order) until every step does.
- Look at one step with `picture.save step=N view=corner fade=true` before making a manual of 40 pages.

## 3. Instructions

- `manual.styles`, then `manual.make folder=... style=classic` (building-manuals). Read the cover and one step picture before calling it done. `style=all` makes every style for the person to choose from.

## 4. The video

- `play.frame kind=... at=0.5` to see a kind on this model, then `play.frames folder=... kind=... fps=30` (play-build). Rain, exploded and orbit suit most models; flipbook matches the manual's steps one to one.

## In one call

`manual.make folder=... style=classic animation=exploded` makes the manual and a 1280 by 720 build video in its `video` folder, shown at the top of `manual.html` (hidden when printed). The answer's `animation` has the video's path, frames and seconds.

## In the window

The person can do the same from the step strip: the Play Build button (Shift+P) and the Manual button (Ctrl+Shift+M), whose dialog has a Build video choice.
