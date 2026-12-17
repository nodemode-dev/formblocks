# Manual: View and Display

Changing the view never changes the model. Full text: `docs/MANUAL.md`, "Display: styles, background, highlight and lighting" and the sections after it.

## Moving the camera

| Do | What happens |
|---|---|
| Right drag, or Alt with left drag | Orbit |
| Shift with right drag, Alt Shift with left drag, or middle drag | Pan |
| Wheel | Zoom towards the pointer (Ctrl for faster) |
| Two-finger scroll on a trackpad | Orbit; with Shift, pan |
| Middle click | Centre the view on that point |
| F, Shift+F | Fit every visible part, fit the selection |
| Alt+1 to Alt+6, Alt+0 | Front, back, left, right, top, bottom, corner view |
| P | Perspective or orthographic |

The **view cube** at the top right turns with the camera; click a face, edge or corner to look from there. **Single View** (Alt+7), **Quad View** (Alt+8), **Split Horizontal** (Alt+9) and **Split Vertical** show several views. The **view menu** at the bottom right lists the preset views, Fit, projection, your saved views with **Save this view**, and the snap, overlap and fade switches. Saved views are kept in the `.fblk` file. **Clear View** (Ctrl+\) hides both side columns.

## The Display panel (D)

- **Style**: Edges, Shaded, Flat, Wireframe (W), See-through (X); E toggles edge lines.
- **Background**: the theme's, White, Solid or Gradient.
- **Selection**: Tint, Outline or Off.
- **Lighting**: Studio, Bright or Dramatic.
- **Ground**: Grid and Axes.
- **Surfaces**: Smooth shading of curved parts.

**More settings** (or View, **3D Space Settings**) opens Preferences, **3D space**: gradient bottom, edge line colour, light strength 50 to 200%, grid colour, strength and stronger lines every 4, 8, 10, 16, 32 or 48 studs, a solid ground, the view cube, projection and field of view.

## The realistic viewport (since 0.26.0)

**Realistic Viewport** (View menu, the Display panel, or Preferences, 3D space) adds soft contact shadows, light from a built-in studio environment, a soft shadow on the ground, and plastic, transparent, chrome, metallic, pearl and rubber surfaces, in low, medium or high quality (**Realistic quality**). It is off by default for building speed. It has been run on a software renderer only.

## Steps and submodels in the view

Earlier steps are drawn faded (**Dim Earlier Steps**). **Set Step Camera** (Shift+C) gives the shown step its own camera. **Show Submodel Alone** (Shift+O) hides the rest while you edit a submodel.

## Related

[[User-Manual]] · [[Manual-Manuals-Pictures-and-Play]] · [[Manual-Settings]]
