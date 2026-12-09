---
name: pictures
description: Saves PNG pictures of a FormBlocks model with picture.save and picture.steps, drawn by the open window and written by the engine, and reads them back so an agent can check its own build by eye. Use when asked for a picture, screenshot, render or image of the model, for one picture per building step, or before telling the person a build looks right, when the shape matters (a roof line, a face, symmetry).
---

# Pictures

The engine has no renderer. `picture.save` asks the open FormBlocks window to draw the view off screen at the size asked and send the PNG back; the engine writes the file. So both picture commands need the window open: with none, they are refused in one sentence, "No FormBlocks window is open, and the engine cannot draw by itself: start the app with ./formblocks, then ask again."

## picture.save

`cmd_picture_save`, a `file` command:

| Parameter | Values | Left out |
| --- | --- | --- |
| `path` | Required. A full path ending in `.png`, in a folder that exists. | |
| `step` | `shown`, `all` for the whole model, or a step number of the submodel being edited | `shown` |
| `width`, `height` | 16 to 8192 pixels each, both or neither | the view's own size times `scale` |
| `scale` | 1, 2 or 4 | 1 |
| `background` | `scene` (the theme's), `white`, `transparent` | `scene` |
| `ground` | the ground grid and the axes drawn or not | true |
| `view` | `current` (the camera as the person left it), or `front`, `back`, `left`, `right`, `top`, `bottom`, `corner`, each fitted to the model | `current` |
| `saved` | the name of a saved view of the model (`sub-skills/camera-and-views/SUB-SKILL.md`), drawn from that view; not together with `view` | none |
| `fade` | earlier steps faded so the step's own parts stand out | the window's own Dim Earlier Steps choice |
| `alone` | while a submodel is entered, draw it without the rest of the model | false |
| `see` | placement ids drawn see-through, for a part behind or inside the new ones | none |

`view` also takes `step`: the step's own camera (`step.camera_set`), or the camera as it is for a step without one.

The answer: `written`, `width`, `height`, `bytes`, `step`, `view`, `background`. A named view uses a camera of its own, so the person's camera does not move, and a step by number does not change the step shown. Hidden parts, the selection outline and the ghost are never in the picture.

## picture.steps

`cmd_picture_steps` draws one picture per step of the submodel being edited, each showing the steps up to it, into `folder` (a full path to a folder that already exists) as `name-01.png`, `name-02.png` and on (`name` is `step` when left out). It takes the same `width`, `height`, `scale`, `background`, `ground`, `view` and `fade`. The answer lists `written` and `count`.

## Checking your own build

This is how an agent sees what it built, rather than trusting the commands it sent.

1. After a course, a roof or any part whose shape matters, `picture.save` with a path under a scratch folder of your own, `view: "corner"` (or `front` for a face, `top` for a footprint), `width` 800, `height` 500, `background: "white"`, `ground: false` for the clearest outline.
2. Read the PNG back with the file reading tool your program has and look at it: the footprint, the height in bricks, gaps, a part sticking out, a roof that does not meet, a colour that is wrong.
3. Compare with what the numbers say: `overlap.check` for overlaps, `seated` for floating parts (`sub-skills/checking-a-model/SUB-SKILL.md`). A picture shows what numbers miss (a wall one stud off the line, a slope facing the wrong way), and numbers show what a picture hides (a part inside another).
4. Fix with a change command, then take the picture again.

Use `view: "current"` only to see what the person sees. Write pictures where the person agreed, or into a scratch folder; tell the person each path you wrote.

## Approval and refusals

Both commands write a file, so from outside the window they wait for the person like a save (`sub-skills/working-with-the-person/SUB-SKILL.md`); the question names the command and the path ("It asked to run Save Picture, writing to /tmp/b5/m/a.png."). A path, or for `picture.steps` a folder, outside the folder of the model's own file asks every time, even when your program is allowed always; a model with no file yet always asks. Write into the model's folder when the person has agreed to pictures there. The question comes before the arguments are checked: a call with a wrong argument still asks the person, then is refused. Get the arguments right the first time. An agent in a dock tab is not asked.

| Refusal | Cause |
| --- | --- |
| "path must end in .png, not .jpg." | PNG only. |
| "width and height: give both, or neither for the view's own size." | One side alone. |
| "step is from 1 to 2, the steps of untitled.ldr, not 9." | A step the submodel being edited does not have. |
| "background is one of scene, white, transparent." | Any other background. |
| "folder is not an existing folder: ..." | `picture.steps` writes only into a folder that exists. |
| "The window did not finish the picture within 90 seconds; nothing was written." | The window was busy or closed; try a smaller size. |

When the engine runs but no window is open, an outside agent's call waits for an answer nobody can give and ends after two minutes with "Nobody answered in the FormBlocks window". If the person says the window is closed, ask them to open it rather than waiting.

## For the person

The person has File, Save Picture (Ctrl+Shift+P) in the window, with the same sizes, backgrounds, ground and step, Copy to the clipboard, and Each Step for a picture per step. Point them there when they want to choose the frame themselves.
