---
name: lights-and-scene
description: Lights a FormBlocks model with ready-made setups (lights.setup) or lights of its own (lights.add, lights.set, lights.aim, lights.duplicate, lights.remove), and sets how the scene is lit with scene.set (built-in light, ambient, exposure, shadows, background). Use when asked for better lighting, sunset, night, stage or studio light, shadows, a darker or brighter picture, a sky behind the model, or when a light does nothing.
---

# Lights and the scene

A model carries its own lighting: up to 32 lights and one set of scene settings, kept in `.fblk`, `.ldr` and `.mpd` files. They light the 3D view, pictures, Play Build frames and videos, and Render Image alike. The Flat style and building manuals keep their even light and ignore them.

## Start with a setup

`lights.setup` with `rig` places a set of lights that fits the model's size, as one undo step:

| `rig` | Looks like |
| --- | --- |
| `three-point` | A clear product picture: key, fill and back light |
| `soft-studio` | Even and gentle, soft shadows |
| `window-light` | Daylight from one side |
| `sunset` | Low, warm sun with long shadows |
| `top-light` | One light from above |
| `night` | Dark and blue |
| `stage` | Coloured spots on a dark stage |
| `built-in` | Back to the studio light alone |

It takes the place of the lights there are and sets the studio light, ambient light, exposure and shadows to suit. When the person has lights of their own, say so first, or give `replace: false`, which only adds and leaves the scene settings alone. The answer lists `added`, all `lights` and the `settings`.

## Lights of your own

`lights.add` needs nothing: the light then stands above and in front of the model, aimed at its middle and bright enough to see. Give what matters:

| Parameter | Meaning |
| --- | --- |
| `kind` | `point` (a bulb), `spot` (a cone) or `sun` (even light from one direction); `point` when left out |
| `power` | 0 to 100, the window's slider. 50 lights a white surface at the target fully, whatever the distance. Prefer it to `intensity` (candela, or lux for a sun); never give both |
| `position`, `target` | LDU, -Y up. `axes: "scene"` reads them in the window's +Y-up axes |
| `colour`, `angle` | `#RRGGBB`; a spot's whole cone in degrees |
| `shadow`, `softness` | Whether it casts one, and 0 (hard) to 1 (softest) |
| `beam` | A spot's cone seen in the air, 0 (clear) to 1; try 0.3 |
| `range`, `enabled` | How far it reaches in LDU, 0 for no end; on or off |

- `lights.set` with `name` changes only what is given; `rename` gives a new name. Moving a light keeps its `intensity`, so nearer is brighter and `power` in the answer changes.
- `lights.aim` with `name` points it at a `part` (a placement id), a `point`, or the `selection`; with none of them, at the selection or else the middle of the model.
- `lights.duplicate`, `lights.remove` and `lights.list` do what they say.

```bash
./formblocks cli run lights.setup rig=three-point
./formblocks cli run lights.set name="Key light" power=60
./formblocks cli run lights.add kind=spot name="Door light" power=40
./formblocks cli run lights.aim name="Door light" part=p12
```

## The scene settings

`scene.set` changes only what is given; `scene.get` reads them; `scene.state` answers lights, cameras and settings in one call, the right first read.

| Setting | Values | At first |
| --- | --- | --- |
| `studio` | the built-in light on or off | true |
| `ambient` | light from everywhere, 0 to 200 percent | 100 |
| `exposure` | -3 to 3; each 1 doubles or halves the light, never the background | 0 |
| `shadows` | `off`, `low`, `medium`, `high` | `off` |
| `background` | `display` (the person's own), `studio`, `sky`, `dark`, `white` | `display` |
| `lights` | whether the model's own lights are used | true |

## When a light does nothing

1. `scene.get`: `lights` false means the model came from before 0.33.0 and its lights are not in use. Changing one, or `scene.set lights=true`, puts them to use.
2. No shadow: the light's `shadow` and the scene's `shadows` must both be on. In the view at most 4 lights cast at once, a point light counting as 2; the later ones light without a shadow. Render Image has no such limit.
3. Little difference: the built-in light is still strong. `scene.set` with `studio: false` or a lower `ambient`.
4. `view.display` with `style` `flat` or `wireframe`: change the style, not the light.

## Looking at the result

Numbers do not show a mood. Save one picture (`picture.save`, 960 by 540) or, for blur and light bouncing between parts, `picture.render` with few `samples`, read it back, then adjust `power` and `exposure`. Every command here is a change to the model: one undo step each, and it waits for the person when you are an outside agent, so settle on a setup and send one or two adjustments rather than ten.
