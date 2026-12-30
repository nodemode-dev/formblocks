# Manual: Pictures, Videos and Sharing

Press **Share** in the top bar. Everything FormBlocks can make from your model is in that one menu.

| Choice | What you get |
|---|---|
| **Save Picture** | The view as it is now |
| **Render Image...** | A finished picture with real light and shadows. Takes longer |
| **Record Video** | The model building itself, as a video |
| **Make Building Manual...** | Instructions to print or read on a screen |
| **Save Parts List as CSV** | Every part and how many you need, for a spreadsheet |
| **Export Model** | A file for other 3D programs and for 3D printing |
| **Send to FormShot** | The model opens in FormShot, the family's app for pictures |

The same choices are in the **File** menu.

## Save a picture

1. Turn the view until you like it.
2. Press **Share**, **Save Picture** (Ctrl+Shift+P).
3. Choose the **Size** and the **Background**: **Scene**, **White** or **Transparent**.
4. Press **Save**, or **Copy** to paste it somewhere else.

**Each Step** saves one picture for every step, numbered `car-01.png`, `car-02.png` and so on. Marks for selected parts never show in a picture.

## Make a finished picture

**Share**, **Render Image...** follows the light as it bounces between the parts, for soft, lifelike shadows. Choose the **Size** and the **Samples**: more samples make a smoother picture and take longer. You can go on building meanwhile. Glowing parts light what stands around them; the lighting **Night** shows that best. See-through and glowing parts can look grainy; give them more samples.

For the best result, light the model and set up a camera first · see [[Manual-Lights-and-Cameras]].

## Record a video

1. Press **Share**, **Record Video**.
2. Choose an animation, for example **Rain Down** or **Exploded View**.
3. Press the round button. The build plays once and is saved as a WebM video.

To choose how several animations follow each other, move the camera or save an MP4 · see [[Manual-Animation]].

## Make a building manual

Press **Manual** at the top · see [[Manual-Building-Manuals]].

## Export for other programs

**Share**, **Export Model** (Ctrl+E). Choose the kind of file by the end of its name:

| File | Good for |
|---|---|
| `.glb` | Most 3D programs. Keeps colours, submodels, cameras and lights. **Size** is Scene, right for most programs, or Real |
| `.obj` | Older 3D programs. A second file, `.mtl`, holds the colours |
| `.stl` | 3D printing, in millimetres. Has no colours |

Hidden parts are left out, and so are parts your library does not have.

## Send to FormShot

**Share**, **Send to FormShot** (Ctrl+Shift+E) opens your model in FormShot. **Keep FormShot in Sync** sends every change too. FormShot runs on a computer only.

## Related

[[User-Manual]] · [[Manual-Building-Manuals]] · [[Manual-Animation]] · [[Manual-Android]] (where exports go on a tablet or phone)
