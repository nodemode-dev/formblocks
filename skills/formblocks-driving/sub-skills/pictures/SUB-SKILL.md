---
name: pictures
description: Saves PNG pictures of a FormBlocks model with picture.save and picture.steps and realistic images with picture.render, drawn by the open window and written by the engine, and reads them back so an agent can check its own build by eye. Use when asked for a picture, screenshot, realistic render or image of the model, for one picture per building step, or before telling the person a build looks right, when the shape matters (a roof line, a face, symmetry).
---

# Pictures

The engine has no renderer. `picture.save` asks the open FormBlocks window to draw the view off screen at the size asked and send the PNG back; the engine writes the file. So every picture command needs the window open: with none, they are refused in one sentence, "No FormBlocks window is open, and the engine cannot draw by itself: start the app with ./formblocks, then ask again."

## picture.save

`cmd_picture_save`, a `file` command:

| Parameter | Values | Left out |
| --- | --- | --- |
| `path` | Required. A full path ending in `.png`, in a folder that exists. | |
| `step` | `shown`, `all` for the whole model, or a step number of the submodel being edited | `shown` |
| `width`, `height` | 16 to 8192 pixels each, both or neither | the view's own size times `scale` |
| `scale` | 1, 2 or 4 | 1 |
| `background` | `scene` (what the view shows: the display's, or the scene's own such as a sky), `white`, `transparent` | `scene` |
| `ground` | the ground grid and the axes drawn or not | true |
| `view` | `current` (the camera as the person left it), or `front`, `back`, `left`, `right`, `top`, `bottom`, `corner`, `back-corner`, each fitted to the model | `current` |
| `camera` | the name of a camera or saved view of the model (`sub-skills/camera-and-views/SUB-SKILL.md`), drawn through it, in its shape when no size is given; not together with `view`. `saved` means the same | none |
| `fade` | earlier steps faded so the step's own parts stand out | the window's own Dim Earlier Steps choice |
| `alone` | while a submodel is entered, draw it without the rest of the model | false |
| `see` | placement ids drawn see-through, for a part behind or inside the new ones | none |

`view` also takes `step`: the step's own camera (`step.camera_set`), or the camera as it is for a step without one.

The answer: `written`, `width`, `height`, `bytes`, `step`, `view`, `background`. A named view uses a camera of its own, so the person's camera does not move, and a step by number does not change the step shown. Hidden parts, the selection outline and the ghost are never in the picture.

## picture.steps

`cmd_picture_steps` draws one picture per step of the submodel being edited, each showing the steps up to it, into `folder` (a full path to a folder that already exists) as `name-01.png`, `name-02.png` and on (`name` is `step` when left out). It takes the same `width`, `height`, `scale`, `background`, `ground`, `view`, `camera` and `fade`. The answer lists `written` and `count`.

## picture.render

`cmd_picture_render` traces light for a realistic image: light bouncing between parts, soft shadows, shiny and see-through surfaces, and a camera's background blur. `path`, `width`, `height`, `samples` (1 to 4096), `background`, `ground`, and `view` or `camera`; the person's Render Image settings fill in what is left out. It lights the model with its own lights (`sub-skills/lights-and-scene/SUB-SKILL.md`).

It is slow. Try 480 by 270 with 32 samples to settle light and frame, then one large image with the samples the person wants. Use `picture.save` for checking a build; a render shows nothing more about its shape.

```bash
./formblocks cli run picture.render path=/tmp/house-render.png camera=Hero width=480 height=270 samples=32
```

## Checking your own build

This is how an agent sees what it built, rather than trusting the commands it sent.

1. After a course, a roof or any part whose shape matters, `picture.save` with a path in the agent folder, `view: "corner"` (or `front` for a face, `top` for a footprint), `width` 800, `height` 500, `background: "white"`, `ground: false` for the clearest outline.
2. Read the PNG back with the file reading tool your program has and look at it: the footprint, the height in bricks, gaps, a part sticking out, a roof that does not meet, a colour that is wrong.
3. Compare with what the numbers say: `overlap.check` for overlaps, `seated` for floating parts (`sub-skills/checking-a-model/SUB-SKILL.md`). A picture shows what numbers miss (a wall one stud off the line, a slope facing the wrong way), and numbers show what a picture hides (a part inside another).
4. Fix with a change command, then take the picture again.

Use `view: "current"` only to see what the person sees. Tell the person each path you wrote.

## Approval and refusals

These commands write a file, so from outside the window they wait for the person like a save (`sub-skills/working-with-the-person/SUB-SKILL.md`); the question names the command and the path. `picture.save` and `picture.steps` write only into the folders `formblocks_folders` lists, never over a file: any other path is refused at once, before the person is asked, and so is a wrong argument. Your own scratch pictures belong in the agent folder it names under `output`. An agent in a dock tab is not asked.

| Refusal | Cause |
| --- | --- |
| "path must end in .png, not .jpg." | PNG only. |
| "width and height: give both, or neither for the view's own size." | One side alone. |
| "step is from 1 to 2, the steps of untitled.ldr, not 9." | A step the submodel being edited does not have. |
| "background is one of scene, white, transparent." | Any other background. |
| "folder is not an existing folder: ..." | `picture.steps` writes only into a folder that exists. |
| "The window did not finish the picture within 90 seconds; nothing was written." | The window was busy or closed; try a smaller size. |

When the engine runs but no window is open, the call is refused at once: nobody can allow it and nothing can draw it. Ask the person to open the window.

## For the person

The person has File, Save Picture (Ctrl+Shift+P) in the window, with the same sizes, backgrounds, ground and step, Copy to the clipboard, and Each Step for a picture per step, and Render Image beside it. In the Scene workspace both take the camera being looked through. Point them there when they want to choose the frame themselves.
