# Manual: Manuals, Pictures, Renders and Play

Everything FormBlocks makes from your model besides the model file. Full text for most of it: `docs/MANUAL.md`, "Export and Send to FormShot", "Save Picture", "Building Manuals" and "Play Build". Render Image and the manual layout are newer than that file and are described here.

## Save Picture (Ctrl+Shift+P)

A PNG of the view. **Size**: View, 2x, 4x or Typed (16 to 8192 pixels a side). **Background**: Scene, White or Transparent. **Ground** on or off. **Steps**: the step shown or Whole model. **Save** writes it, **Copy** puts it on the clipboard, **Each Step** writes one picture per step (`car-01.png`, `car-02.png` and so on). Pictures follow the Display style, without selection outlines.

## Render Image (since 0.26.0)

**File**, **Render Image** (also in the top bar) makes a path traced PNG with light bouncing between parts and soft shadows, at the size and number of samples you choose (Preferences: **Render Image size**, **Render Image samples**). It renders in the background, showing "Sample n of m", with **Cancel**; further renders wait their turn. It has been run on a software renderer only; transparent parts stay noisy at 256 samples.

## Make Building Manual (Ctrl+Shift+M)

Step by step instructions for the submodel you are editing.

1. Choose a style from the gallery: **Instruction** (the default since 0.24.0) or Classic Booklet, Blueprint, Minimal, Playful, Technical Sheet, Night, Editorial, Retro Print, Widescreen, Pocket, Overview Sheet, High Contrast, Ink Saver, or one of your own. **Customise** starts a style from any style (name, colours, page, steps a page, step number, parts callout, pictures) and **Save Style** keeps it; **From FormDesign** starts one from a FormDesign Brand or template.
2. Choose the **View** (Corner, Back corner, Front, Top, Step cameras, As shown), the **Folder** to write into, a **Build video** (a Play Build animation shown at the top of the page), and with FormDesign installed **Also make manual.fdes and manual.pdf**.
3. Press **Make Manual**. The folder gets a manual.html page, which any browser shows and prints.

Each step's picture is orthographic, with the parts it adds outlined in red, insertion arrows for parts that go in from the side or below, sub-assemblies in a callout, and a parts box with counts; the manual ends with the finished model from three sides and a parts list.

### Layout (since 0.26.0)

The **Layout** section switches between **Automatic** (the model's own steps) and **Manual**. Manual starts from the model's steps and never changes them: drag parts between the manual's steps, **Move to step** or **New Step**, move steps up and down, **Pull out** chosen parts (or a submodel) along a direction and distance with an arrow and a dashed guide, give a submodel its own run of pages before the step it goes into, and set **New page**, **Steps a page from this step on** and **Parts box** for each step. **Start Again** returns to the model's steps. The layout is saved in `.fblk`, `.ldr` and `.mpd`. Callouts go one level deep, and earlier steps are not faded in manual layout pictures yet.

## Play Build (Shift+P)

Your build as an animation, every part arriving in building order, without changing the model. 15 animations: Rain Down, Step by Step, Exploded View, Macro Assembly, Manual Flipbook, Layer Sweep, Spiral In, Grow, Scatter and Gather, Wireframe to Solid, Orbit Cinematic, Colour Sort, Rewind, Conveyor Slide and Pop In. The bar has play and pause, start again, a scrubber, speed from 0.25 to 4 times and loop; the round button records one run as WebM. Esc closes it.

## Export Model (Ctrl+E)

`.glb` (submodels grouped, colours as materials, saved views and step cameras as cameras, lights, real size in metres), `.obj` with its `.mtl` (metres), or `.stl` (one mesh in millimetres for 3D printing, no colours). Hidden parts and parts not in your library are left out.

## Send to FormShot (Ctrl+Shift+E)

Exports a `.glb` into the Form apps' shared hand-off folder and opens it in FormShot; **Keep in Sync** sends every change. Not available on Android.

## Related

[[User-Manual]] · [[Manual-Steps-and-Submodels]] · [[Manuals-Pictures-and-Play]]
