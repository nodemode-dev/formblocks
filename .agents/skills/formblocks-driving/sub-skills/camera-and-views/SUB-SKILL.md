---
name: camera-and-views
description: Moves and reads the FormBlocks camera and keeps saved views of the open model with camera.get, camera.set, camera.view, camera.fit, camera.orbit, camera.pan, camera.zoom, camera.projection and the views.* commands. Use when asked to look at a model from the front, top or a corner, to frame a selection, to orbit, zoom or pan, to switch perspective and orthographic, or to save, list, go to, rename, move or delete a named view, or to draw a picture from one; also a step's own camera (step.camera_set, step.camera_clear) and how the viewport draws (view.display, for wireframe, see-through, flat, background, highlight, lighting and its strength, edge colour, grid colour and spacing, solid ground, view cube, smooth shading), and the widths of the side panels (view.panel_widths).
---

# Camera and saved views

The engine holds the open model's camera as numbers, and the window follows it: a camera command from outside slides the person's view to the new place, and a camera the person moves is reported back once it has stood still. Every camera command is a `view` command, so an agent's camera move never asks the person, is never an undo step, does not mark the model unsaved, and only changes what is shown. Saved views are different: they belong to the model and are written in a `.fblk` file.

## Read it

`camera.get` (read) answers `projection`, `fov` in degrees, `position`, `focus`, `up` and `distance` in LDraw's axes and LDU (up is a negative Y), `stored` (true once the window, a command or the project file set it, false while it is only the corner view the engine worked out), and the same pose in the window's scene axes under `scene`. Use `camera.get` before and after a move to see where you are; the scene axes are for `part.pick` and the `*_at_ray` commands, everything else here takes LDraw's.

## Move it

| Command | Parameters | What it does |
| --- | --- | --- |
| `camera.view` | `name`: `corner`, `front`, `back`, `left`, `right`, `top`, `bottom` | Looks at the parts drawn in the step shown from that side, fitted to them. The corner view looks down at the front left corner and is the starting view. |
| `camera.fit` | `what`: all or the selection | Moves the camera nearer or farther, keeping its direction, until the parts drawn, or the selection, fill the view. An empty model frames a 32 by 32 stud plate at the origin. |
| `camera.orbit` | `yaw`, `pitch` in degrees | Turns the camera about its focus point: yaw about the up axis (90 is a quarter turn round the model), pitch over the top or under. It never turns past straight down or straight up. |
| `camera.pan` | `right`, `up` in LDU | Slides the camera and its focus point together across the screen. |
| `camera.zoom` | `factor` | Moves along the line of sight towards the focus point by a factor: 2 halves the distance, 0.5 doubles it. It stops 4 LDU short of the focus point. |
| `camera.projection` | `projection`: `perspective` or `orthographic` | Switches how the view is drawn. |
| `camera.set` | `position`, `focus`, `up`, `fov`, `projection`, `axes` | Puts the camera exactly: `position` and `focus` 4 to 200000 LDU apart, `fov` 10 to 100 degrees; whatever is left out stays as it was. |

The answer is the new camera in the same form as `camera.get`. With no window open the commands change the camera stored with the model, which is the one a saved picture uses.

## Saved views

| Command | Kind | What it does |
| --- | --- | --- |
| `views.save` | change | Keeps the camera as it is under `name` (View 1, View 2 and on when none is given); `replace: true` overwrites a saved view of that name. |
| `views.list` | read | The saved views in order, each with its name and its camera in LDraw axes. |
| `views.goto` | view | Moves the camera to a saved view. Never asks, never an undo step. |
| `views.rename` | change | `name`, `to`. |
| `views.move` | change | `name`, `to`: a place counted from 1. |
| `views.delete` | change | `name`. |

A name is 1 to 80 characters, kept as typed and trimmed; two views never share a name, compared without regard to capitals; a model holds at most 100. The four `change` commands are one undo step each, mark the model unsaved and, from outside the window, wait for the person's answer there. An `.ldr` or `.mpd` export leaves saved views out; a `.fblk` keeps them and reopens with them.

## Pictures from a view

`picture.save` and `picture.steps` take `saved` (a saved view's name) to draw from that view instead of the person's camera or a preset; give `view` or `saved`, never both. See `sub-skills/pictures/SUB-SKILL.md`; the window must be open.

## Step cameras

A step may carry its own camera. `step.camera_set` keeps the camera as it is for a step (the step shown when `step` is left out), or takes `position` and `focus` in LDraw axes with optional `up`, `fov` and `projection`; `step.camera_clear` removes it. Both are changes: one undo step, and from outside the window they wait for the person. After that, `step.goto` to that step moves the camera there and answers `camera: true`; `step.list` shows each step's `camera` or null. Pictures take `view: "step"` to draw each step from its own camera. Set a step camera when a step's new parts face away from the corner view: the person walking the steps and the booklet then both see them.

## Display

How the viewport draws is the person's setting, not the model's: `view.display` takes any of `style` (`edges`, `shaded`, `flat`, `wireframe`, `xray`), `background` (`theme`, `white`, `solid`, `gradient`) with `colour` `#rrggbb`, `highlight` (`tint`, `outline`, `off`), `lighting` (`studio`, `bright`, `dramatic`), `grid`, `axes` and `smooth` (smooth shading, on by default since 0.14.0: curved surfaces are shaded smoothly across their facets, while corners the parts mark with edge lines and any bend sharper than 60 degrees stay sharp; `false` shades every facet flat). Since 0.22.0 it also takes `colour2` (the gradient's bottom, `auto` or `#rrggbb`), `brightness` (light strength, 50 to 200 percent), `edges` (`part`, `black`, `grey`, `white`: the edge lines' colour), `grid_colour` (`theme` or `#rrggbb`), `grid_strength` (10 to 100 percent), `grid_major` (studs between the stronger grid lines: 4, 8, 10, 16, 32 or 48), `ground` with `ground_colour` (a solid ground under the grid) and `cube` (the view cube). `view.display_get` reads it and `view.display_reset` puts it back. They are view commands and never ask, but change only what the person asked for, and say what you changed: the setting outlives the conversation. Pictures follow the style, highlight and lighting.

The side panels' widths are the person's setting too. The person drags the edge of the parts panel or of the right column, or uses Left and Right on that edge, and a double-click puts it back. `view.panel_widths` sets `parts` and `right` in pixels from 200 to 800 (0 puts a panel back to the window's own width), and `view.panel_widths_get` reads them (null is the window's own). A wider parts panel shows more part pictures in a row: 3 at 272 pixels and 5 at 432 in the 1400 pixel window. Ask before changing it, as for any kept setting.

## Traps

- Orbit, pan and zoom move relative to where the camera is now; `camera.get` first when the person may have moved it. For a known framing, `camera.view` then `camera.fit` is repeatable.
- `camera.view` fits the parts drawn in the step shown: with hidden parts or an earlier step shown, the framing leaves the rest out.
- Saving a view over a name that exists is refused unless `replace` is true.
- Going to a saved view that was deleted or renamed is refused with the name in the sentence; read `views.list` rather than guessing.
