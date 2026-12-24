---
name: play-build
description: Plays a FormBlocks model's build as an animation in the window in 15 kinds (rain down, step by step, exploded view, macro assembly, manual flipbook, layer sweep, spiral, grow, scatter and gather, wireframe to solid, orbit, colour sort, rewind, conveyor slide, pop in) with play.start, saves single frames with play.frame and whole videos with play.frames. Use when asked to animate a build, play it back, make a stacking or build video, a timelapse, an exploded view animation, or an MP4 of parts falling into place, or to film a saved animation. To chain several kinds, animate some of the steps or move the camera, see animations.
---

# Play Build

Play Build animates the submodel being edited without changing it: every part arrives in building order (by step, then as placed). Like pictures, the window does the drawing, so `play.start`, `play.frame` and `play.frames` need the FormBlocks window open and are refused in one sentence without it.

One kind plays the whole build once. When the request is "first this, then that", "only the roof", or names a camera move, build a saved animation instead (`sub-skills/animations/SUB-SKILL.md`) and give its name here as `animation` in place of `kind`; both together are refused.

## play.kinds

`cmd_play_kinds`, read only: each kind's `id`, `name` and `description`, and `ffmpeg`, whether `play.frames` can make an MP4.

| id | What happens |
| --- | --- |
| `rain` | Parts fall from above into place and bounce |
| `steps` | A step's parts settle one after another, then a pause before the next step |
| `exploded` | The finished model opens out, the camera pulls back, then it closes from the bottom |
| `macro` | The camera stays close to the parts as they arrive, then pulls back |
| `flipbook` | Each step fades in outlined while earlier steps turn see-through, like a manual's pages |
| `layers` | Rises from the ground one plate height at a time |
| `spiral` | Parts spiral in round the model |
| `grow` | Parts grow from nothing, bottom first |
| `scatter` | Parts start on the ground round the model and hop in |
| `wire` | Edges first, then each part fills in |
| `orbit` | Rain down while the camera turns once round |
| `colours` | Colour by colour, most used first; parts still to come show as faint outlines |
| `rewind` | Comes apart in reverse building order until one part is left |
| `slide` | Parts slide in from the left of the view |
| `pop` | Quick springy pop into place |

## play.start and play.stop

`cmd_play_start` opens the Play Build bar in the window and plays; the person watches it there. `cmd_play_stop` ends it and puts the view back. Any edit to the model also ends it.

| Parameter | Meaning |
| --- | --- |
| `kind` or `animation` | One of the 15, or a saved animation's name; `rain` when both are left out |
| `length` | Seconds the building takes at speed 1, 1 to 120; from about 4 to 40 by the number of parts when left out. For a kind only: a saved animation has its clips' lengths |
| `hold` | Seconds the finished model stays at the end, 0 to 5, the same at any speed; 2 when left out |
| `speed`, `loop` | 0.25 to 4; start again at the end |

A saved animation plays on the timeline when the Animate workspace is open, else in the Play Build bar.

## play.frame

`cmd_play_frame` saves one frame as a PNG: `path`, `kind` or `animation`, `at` (0 the start, 1 the end of the whole run with its hold; 0.5 when left out), `width` and `height` (1280 by 720 when left out), `background`, `ground`, `hold`, and either `view` (`corner` when left out, or `current`, `front`, `back`, `left`, `right`, `top`, `bottom`) or `camera`, a camera's name, whose shape the picture takes when no size is given. Read the PNG to see how a kind looks on this model before making a video.

## play.frames

`cmd_play_frames` saves the whole animation as `frame-0001.png` and on in `folder`, drawn by the window at the size asked, so the result is smooth however slow the computer. With ffmpeg on the PATH it also writes an H.264 MP4 (`video`, `build-[kind].mp4` when left out); `keep_frames` false removes the PNGs after. `fps` is 6 to 60 (30); `length`, `hold`, `speed`, `camera` and `animation` are as above. At most 3600 frames, and each is one picture round trip, so allow a tenth of a second or more a frame: 95 parts in `pop` made 610 frames for 20 seconds. Give `length` when the person named a duration, rather than working it out from `speed`. For an upright video, `width` 1080 and `height` 1920, or a camera whose shape is 9:16.

The answer gives `frames`, `fps`, `seconds`, `parts`, and `video` (null with a `note` when ffmpeg is missing or failed). There is no GIF: offer the MP4, or the frames for another program.

On a phone or tablet FormBlocks cannot run ffmpeg, so the frames are the result; Record in the Play Build bar does save a video there.

## The window

Shift+P (window id `view.playBuild`) opens and closes the Play Build bar above the step strip: the kind, play and pause, start again, a scrubber, the time, speed, length, hold, loop, Record (a WebM video of the run, or an MP4 on an iPhone or iPad, saved through a file dialog in the desktop app and downloaded in a browser), Open in Animate, which takes the kind along to the timeline, and close. Esc closes it. In the Animate workspace Shift+P plays the animation shown there.
