# Manual: Files, Tabs and Home

Full text: `docs/MANUAL.md`, "Files", and "The window" for tabs and Home.

## The kinds of model file

| File | What it is |
|---|---|
| `.ldr` | An LDraw model: one line per part, with steps. Every LDraw program opens it |
| `.mpd` | Several models in one LDraw file: the main model and each submodel |
| `.fblk` | FormBlocks' project: the same LDraw text plus lines other programs skip (the library update, snap and grid step, the step shown, hidden parts, saved views, pivots, the manual layout, the parts bin). Keep your work in `.fblk` |
| `.dat` | A single part; opens as a new model holding that part |

A model never holds a library part's own lines; it names parts by number. Since 0.26.0 pivots and the manual layout are also kept in `.ldr` and `.mpd`; hidden parts are left out of them.

## New, open, save

- **New Model** (Ctrl+N), **Open...** (Ctrl+O, with your recent files), **Save** (Ctrl+S), **Save As...** (Ctrl+Shift+S). A dot after the model's name means unsaved changes; closing or replacing asks **Save**, **Discard** or **Cancel**.
- In the desktop app, drop files on the window to open them.
- The engine keeps the open model, so reloading the window shows it again; that is not a save.

## Tabs and Home

Each open model has a tab (up to 24), with its own undo. **+** or Ctrl+T opens a tab, Ctrl+Alt+Right and Left move between tabs, Ctrl+Shift+W closes one. Opening a file puts it in a new tab unless the one shown is empty. Tabs are kept across restarts.

**Home** (the house button, or Ctrl+Shift+H) has **Start** (Open file, New model), **Recent models** with a picture of each, starters (an empty model and baseplates), **Examples** from the library, the models open now, **Show at launch** and **Preferences**.

## When a file will not open or save

- Every refusal is one sentence naming the file and what to do; the open model and the file stay as they were.
- A file over 64 MB is refused. A file with more than 25,000 part lines asks first: **Open anyway** or **Cancel**.
- A file that is not UTF-8 is read as code page 1252 and saved as UTF-8; lines FormBlocks cannot read are kept and listed.
- A save to a locked or read-only place changes nothing and offers **Save As**.

## Other outputs

Pictures, renders, manuals, videos, 3D export and the parts list CSV: see [[Manual-Manuals-Pictures-and-Play]] and [[Manual-Steps-and-Submodels]].

## Related

[[User-Manual]] · [[LDraw-and-Meshes]] · [[Manual-Android]]
