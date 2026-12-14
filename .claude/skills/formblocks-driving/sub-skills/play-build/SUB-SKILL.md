---
name: play-build
description: Plays a FormBlocks model's build as an animation in the window in 15 kinds (rain down, step by step, exploded view, macro assembly, manual flipbook, layer sweep, spiral, grow, scatter and gather, wireframe to solid, orbit, colour sort, rewind, conveyor slide, pop in) with play.start, saves single frames with play.frame and whole videos with play.frames. Use when asked to animate a build, play it back, make a stacking or build video, a timelapse, an exploded view animation, or a GIF or MP4 of parts falling into place.
---

# Play Build

Play Build animates the submodel being edited without changing it: every part arrives in building order (by step, then as placed). Like pictures, the window does the drawing, so every play command needs the FormBlocks window open and is refused in one sentence without it.

## play.kinds

`cmd_play_kinds`, read only: each kind's `id`, `name` and `description`, and `ffmpeg`, whether `play.frames` can make an MP4.

| id | What happens |
| --- | --- |
| `rain` | Parts fall from above into place and bounce |
| `steps` | A step's parts drop in together, a pause between steps |
| `exploded` | Starts exploded outward and closes up |
| `macro` | The camera flies close to each part as it arrives, then pulls back |
| `flipbook` | Each step appears at once, earlier steps faded, like a manual's pages |
| `layers` | Rises from the ground one plate height at a time |
| `spiral` | Parts spiral in round the model |
| `grow` | Parts grow from nothing, bottom first |
| `scatter` | Parts start on the ground round the model and hop in |
| `wire` | Edges first, then each part fills in |
| `orbit` | Rain down while the camera turns once round |
| `colours` | Colour by colour, most used first |
| `rewind` | Comes apart in reverse building order |
| `slide` | Parts slide in from the left of the view |
| `pop` | Quick springy pop into place |

## play.start and play.stop

`cmd_play_start` (`kind`, `speed` 0.25 to 4, `loop`) opens the Play Build bar in the window and plays; the person watches it there. `cmd_play_stop` ends it and puts the view back. Any edit to the model also ends it.

## play.frame

`cmd_play_frame` saves one frame as a PNG: `path`, `kind`, `at` (0 the start, 1 the end; 0.5 when left out), `width` and `height` (1280 by 720 when left out), `background`, `ground`, `view` (`corner` when left out, or `current`, `front`, `back`, `left`, `right`, `top`, `bottom`). Read the PNG to see how a kind looks on this model before making a video.

## play.frames

`cmd_play_frames` saves the whole animation as `frame-0001.png` and on in `folder`, drawn by the window at the size asked, so the result is smooth however slow the computer. With ffmpeg on the PATH it also writes an H.264 MP4 (`video`, `build-[kind].mp4` when left out); `keep_frames` false removes the PNGs after. `fps` is 6 to 60 (30), `speed` shortens it. At most 3600 frames; a model of 100 parts at 30 fps is about 30 seconds and 900 frames. Each frame is one picture round trip, so allow about a tenth of a second a frame.

The answer gives `frames`, `fps`, `seconds`, `parts`, and `video` (null with a `note` when ffmpeg is missing or failed).

## The window

Shift+P (window id `view.playBuild`) opens and closes the Play Build bar above the step strip: the kind, play and pause, start again, a scrubber, the time, speed, loop, Record (a WebM video of the run, saved through a file dialog in the desktop app and downloaded in a browser) and close. Esc closes it.
