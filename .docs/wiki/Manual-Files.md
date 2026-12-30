# Manual: Files, Tabs and Home

How to open, save and find your models.

**The short answer:** press Ctrl+S and choose a name ending in `.fblk`. That file keeps everything.

## The kinds of model file

| File | What it is |
|---|---|
| `.ldr` | An LDraw model: one line per part, with steps. Every LDraw program opens it |
| `.mpd` | Several models in one LDraw file: the main model and each submodel |
| `.fblk` | FormBlocks' own project. Keep your work in this one |
| `.dat` | A single part; opens as a new model holding that part |
| `.io`, `.zip` | Open only: the LDraw model inside is read. One with a password cannot be opened |

All of them keep your steps, animations, lights, cameras, glowing parts, materials, the floor, the environment and the look of the manual; other LDraw programs skip those lines. Hidden parts are written in all of them, but only `.fblk` also keeps which parts are hidden or frozen, the grid, the plan and the gathered parts.

A model names its parts by number and does not hold the parts themselves, so the person who opens it needs the parts library too.

## New, open, save

- **New** (Ctrl+N), **Open** (Ctrl+O) and **Save** (Ctrl+S) stand at the left of the top bar. **Save As...** (Ctrl+Shift+S) is in the File menu.
- A dot after the model's name means that something is not saved yet. Closing the model asks **Save**, **Discard** or **Cancel**.
- **Save** does not write over a file that something else changed since you opened it. It says so and offers **Save As**, which asks before it replaces a file.
- An `.ldr` or `.mpd` that uses other model files opens together with them when they lie in its folder.
- After every save, FormBlocks says the name of the file and where it is.

On a tablet or phone · see [[Manual-Android]] and [[Manual-iPhone-and-iPad]].

## Tabs and Home

Each open model has a tab (up to 24), with its own undo. **+** or Ctrl+T opens a tab, Ctrl+Alt+Right and Left move between tabs, Ctrl+Shift+W closes one. Opening a file puts it in a new tab unless the one shown is empty. Tabs are kept across restarts.

**Home** (the house button, or Ctrl+Shift+H) starts with one large button, **Continue**, which goes back to your last model. Beside it are **New model**, **Open file**, **Examples** and **Ask your agent**. Below stand your recent models with a picture of each, and three baseplates to start on. Turn off **Show at launch** at the foot if you do not want to see Home at every start.

## When a file will not open or save

- Every refusal is one sentence naming the file and what to do; the open model and the file stay as they were.
- A file over 64 MB is refused. A file with more than 25,000 part lines asks first: **Open anyway** or **Cancel**.
- A file in an old text format opens, and saving brings it up to date. Lines FormBlocks cannot read are kept and listed.
- A save to a locked or read-only place changes nothing and offers **Save As**.

## Other outputs

Pictures, renders, manuals, videos, 3D export and the parts list CSV: see [[Manual-Manuals-Pictures-and-Play]] and [[Manual-Steps-and-Submodels]].

## Related

[[User-Manual]] · [[LDraw-and-Meshes]] · [[Manual-Android]]
