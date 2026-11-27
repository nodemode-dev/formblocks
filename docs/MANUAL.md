# FormBlocks manual

This manual is for a person who wants to build with bricks on a computer. It describes FormBlocks 0.4.0 as it runs in its window, and it says plainly at the end what does not work yet. Nothing here needs you to read code. Words in **bold** are the names you see on screen; keys are written as Ctrl+S (on a Mac read Ctrl as Cmd and Alt as Option).

Contents: [Starting](#starting-and-the-parts-library) · [The window](#the-window) · [Finding parts and colours](#finding-parts-and-colours) · [Placing, snapping and the grid](#placing-snapping-and-the-grid) · [Moving, turning and deleting](#moving-turning-and-deleting) · [Selecting](#selecting) · [Submodels](#submodels) · [Steps](#steps) · [The Parts tab](#the-parts-tab-and-its-csv) · [Save Picture](#save-picture) · [Files](#files) · [Preferences and themes](#preferences-and-themes) · [Keys and mouse](#keys-and-mouse) · [The agent dock](#the-agent-dock) · [What does not work yet](#what-does-not-work-yet)

## Starting and the parts library

FormBlocks is a brick building app that runs on your own computer. You start it with `./formblocks` from its folder (or from the desktop app) and it opens a window at `http://localhost:5330`. It has no account and no telemetry, and it reaches the internet only when you ask it to fetch the parts library.

The bricks themselves are not part of FormBlocks. They are the **LDraw Parts Library**, an open collection of brick shapes made by many people and kept at `library.ldraw.org`. A model you save is an ordinary LDraw file that refers to parts by number, so other LDraw programs open it too.

### The first start

On the first start FormBlocks has no library, so the viewport shows a card called **The parts library** and the palette on the left says "No parts library yet". The card offers two ways forward and does nothing until you choose.

1. **Use a library folder on this computer.** If you already have an LDraw library, type the folder's full path (it must hold `parts`, `p` and `LDConfig.ldr`) and press **Use this folder**. FormBlocks reads it where it is and never writes into it.
2. **Fetch the library.** The card shows exactly what will happen before it happens:
   - **From**: `https://library.ldraw.org/library/updates/complete.zip`, the only address it will contact.
   - **Size**: unknown until you press **Ask the server**, which asks `library.ldraw.org` how big the archive is and downloads nothing. The archive is about 147 MB.
   - **Licence**: CC BY 2.0 and CC BY 4.0. The parts are the work of the library's many authors; each part's own file names its author and licence, and the card ends with the credit line, which is also in Preferences under Library and agents.
   - A paragraph in plain words saying that FormBlocks will download the library and keep it on this computer, and that it fetches nothing else.

   The download starts only when you press **Fetch the library**. That press is your consent. The status bar then reports the stages (starting, downloading, unpacking, reading the release, indexing parts). An agent program cannot press it for you: the engine refuses a fetch that an agent asks for, even one that quotes the address and the licence.

A fetched library is kept in the `library` folder inside FormBlocks' data folder, which is `~/Library/Application Support/FormBlocks` on macOS, `%APPDATA%\FormBlocks` on Windows and `~/.local/share/FormBlocks` on Linux (or the folder named by `XDG_DATA_HOME`). Nothing is checked for updates by itself; **Check for an update** in Preferences asks the server whether a newer archive exists and downloads nothing.

When a library is in place the card goes away, the palette lists the library's categories (83 in release 2026-10), and a card called **Start building** offers **New model** and **Open...**.

### Using FormBlocks without the window

The same engine answers a command line and an MCP server, so a script or an agent program can do what the window does. `./formblocks help` lists the commands; `./formblocks cli help` lists the command line's own. Only you can give the consent to fetch the library.

## The window

The window has five regions, and each one is where it is whatever you are doing, so nothing jumps when something new arrives.

**Top bar.** At the left is the menu button, which opens every window command in groups (File, Edit, View, Select, Model, Step, Window, Help) with its key beside it, and then the model's name. A coloured dot after the name means there are changes not saved yet. In the middle are the file buttons: **New Model**, **Open...**, **Save**, **Save As...** and **Save Picture**. At the right are **Clear View** (hides or brings back both side columns so the model fills the window), **Undo** and **Redo** (their tooltips name what they would undo), **Search Commands**, the theme switch, and the **Agent Dock** button.

**Parts palette (left column).** A search box, three lists (**Categories**, **Favourites**, **Recent**), a count line with three thumbnail sizes, and a switch that shows or hides printed and stickered parts. At the foot, pointing at a thumbnail shows that part's number, description, category, keywords, author and licence.

**Viewport (the middle).** The 3D view of the model on a ground grid, with the red X axis and the blue Z axis drawn through the origin. A path at its top left (for example "Main model › Base") appears while you edit a submodel, and a **Show all** button at its top right appears while anything is hidden. Under it is the **step strip**: first, previous, next and last buttons, "Step 2 of 3", one chip for each step, a button that dims earlier steps, and the **New Step** button.

**Right column.** From the top: the **current colour** (a large swatch with its name and LDraw number), a colour search, hue families, and the colours themselves. Under that, three tabs: **Model** (the model tree and the list of submodels), **Steps** and **Parts**. At the bottom, **Details**, which describes the selected part. The dividers between these panels can be dragged, or moved with the Up and Down keys when focused; a double-click restores them.

**Status bar.** From the left: a dot that is green while the window is connected to the engine and red when it is not; a summary of the selection ("2 parts selected in 2 colours"); notices such as "Holding 3001: click or Space to drop, R to turn, Esc to stop"; the step and submodel shown ("Step 2 of 3 · Main model"); the pointer's place in LDU while a part is held or dragged; and three switches you can click, **Snap**, the **grid step** (Stud, Plate or Fine) and **Overlap**. The version is at the far right.

Everything you see is the engine's model. The window draws it and sends your clicks and keys to the engine, which does the work. That is why the model is still there after you reload the page, and why an agent program's changes appear at once.

### Start card, menus and the command palette

With an empty model the viewport shows **Start building**, which says what to do first and offers **New Model** and **Open...** (and your recent files, once you have some). The menu button lists the window commands; **Search Commands** (Ctrl+K) opens a box where typing finds any command by name, including the engine's own, such as **Pack** and **Unpack** for submodels, and runs it. A command that needs values asks for them in a small form.

## Finding parts and colours

### Parts

Click in the search box at the top of the palette (or press `/` or Ctrl+F when the cursor is not in a text field) and type. The list narrows as you type and the order of the words does not matter: `brick 2 x 4` finds 157 parts in the 2026-10 library with the plain **Brick 2 x 4**, number 3001, first. A part number alone, such as `3022`, finds that part. Press Down in the box to move into the results, Enter to pick the highlighted part, and Esc to clear the box.

With the box empty, the palette shows one of three lists, chosen with the tabs under the box:

- **Categories**: the library's own categories (Brick, Plate, Slope, Technic and so on) with a count each. Choosing one opens a grid of its parts, and the arrow at the left of the count line goes back. A star at the right of a category's row keeps it near the top.
- **Favourites**: parts you starred. Pointing at a thumbnail shows a star at its corner; press it, or press S while the thumbnail is highlighted, to add or remove the part.
- **Recent**: the parts you placed last, newest first.

A part you do not want to see again can be hidden from the palette with the crossed eye at the other corner of its thumbnail; a **Hidden** tab then appears, from which you can bring parts back. Printed and stickered parts are left out of the lists by default so the plain shapes are easy to find; the switch beside the size buttons shows them. Favourites, recent parts and hidden parts belong to you, not to the model, and are the same for every model.

The three size buttons change how large the thumbnails are. Thumbnails are drawn by FormBlocks from the part's own file, so the first time a list is shown they appear a moment after the names.

Clicking a thumbnail (or pressing Enter on it) **picks** the part: the palette marks it and a half transparent ghost of it follows the pointer over the viewport. The next sections say what to do with the ghost.

### Colours

The right column's top panel holds the colours. The big swatch at the top is the **current colour**: the colour the next part you place gets. Under it:

- a search box in which word order does not matter (`light blue`), and a row of hue families (reds, blues, greys and so on, and **All**) that narrows the list;
- **Recent**, the colours you used last;
- every colour of the library, grouped by finish: **Solid**, **Transparent**, **Chrome**, **Pearl**, **Metallic**, **Rubber**, and **Glitter, speckle and fabric**. Transparent colours are drawn over a light check so they look transparent.

Pointing at a swatch writes its name, LDraw number, value and finish into the big swatch's second line. Clicking a swatch makes it the current colour, **and also recolours the parts that are selected**, as one change you can undo. The colours are the ones in the library's colour file; FormBlocks adds none of its own.
