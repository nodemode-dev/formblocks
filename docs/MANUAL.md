# FormBlocks manual

This manual is for a person who wants to build with bricks on a computer. It describes FormBlocks 0.42.0 as it runs in its window, and it says plainly at the end what does not work yet. Nothing here needs you to read code. Words in **bold** are the names you see on screen; keys are written as Ctrl+S (on a Mac read Ctrl as Cmd and Alt as Option).

In a hurry? The user manual in the wiki answers one question a page, and **Help**, **First Build Guide** in the app builds a first model with you. This file is the long version, with every case.

Contents: [Starting](#starting-and-the-parts-library) · [The window](#the-window) · [Panels and workspaces of your own](#panels-and-workspaces-of-your-own) · [A first model](#a-first-model-a-little-car) · [Finding parts and colours](#finding-parts-and-colours) · [Placing, snapping and the grid](#placing-snapping-and-the-grid) · [Moving, turning and deleting](#moving-turning-and-deleting) · [Selecting](#selecting) · [Submodels](#submodels) · [Steps](#steps) · [The parts list](#the-parts-list-and-its-csv) · [The Info tab](#the-info-tab) · [Export](#export-and-send-to-formshot) · [Save Picture](#save-picture) · [Lights and cameras](#lights-and-cameras) · [Building manuals](#building-manuals) · [Play Build](#play-build) · [Animations](#animations) · [Files](#files) · [Tablets and phones](#tablets-and-phones) · [Preferences and themes](#preferences-and-themes) · [Keys and mouse](#keys-and-mouse) · [The agent dock](#the-agent-dock) · [What does not work yet](#what-does-not-work-yet)

### Names that changed in 0.35.0

Some commands have plainer names now; their keys are the same. If you knew an older version:

| Before | Now |
| --- | --- |
| Brush, Sampler | **Paint**, **Pick Colour** |
| Move Handles | **Move Tool** |
| Pivot Tool | **Turn Tool** for the rings; since 0.37.0 **Pivot Tool** is a tool of its own that moves the turning point |
| Next Pick Mode | **Change What a Click Selects** |
| Step Back (Esc) | **Let Go** |
| Pack into a Submodel, Unpack Submodel | **Group as Submodel**, **Ungroup Submodel** |
| Array | **Repeat** |
| Transform Space, Absolute or Relative | **Move Along the Part** |
| Set Step Camera, Clear Step Camera | **Keep This View for the Step**, **Forget the View of the Step** |
| Split Horizontal, Split Vertical | **Two Views, One Above**, **Two Views, Side by Side** |
| Saved views | Cameras (0.33.0) |
| Stars | A flame, and the word favourite (0.31.0) |

## Starting and the parts library

FormBlocks is a brick building app that runs on your own computer. From its folder, `./formblocks_oc_install` sets it up once (the engine's Python packages and the window's packages), and `./formblocks` starts it. The launcher opens no browser: it prints the two addresses it is serving and you open `http://localhost:5410` in a browser yourself, or you use the desktop app, which has a window of its own. Keep the terminal open while you build; closing it stops FormBlocks. `./formblocks doctor` says what is missing if it does not start. It has no account and no telemetry, and it reaches the internet only when you ask it to fetch the parts library.

`./formblocks serve` is the other way to run it: the engine serves the built window itself on `http://127.0.0.1:8410` (it builds the window first when there is no build). The engine gives its key to the first page that loads, so use one browser tab; a second tab or window opened on that address shows "The engine did not answer". Starting `serve` again gives the key to a new first page.

The bricks themselves are not part of FormBlocks. They are the **LDraw Parts Library**, an open collection of brick shapes made by many people and kept at `library.ldraw.org`. A model you save is an ordinary LDraw file that refers to parts by number, so other LDraw programs open it too.

### The first start

On the first start FormBlocks has no library, so the viewport shows a card called **The parts library** and the palette on the left says "No parts library yet". The card offers two ways forward and does nothing until you choose.

1. **Use a library folder on this computer.** If you already have an LDraw library, type the folder's full path (it must hold `parts`, `p` and `LDConfig.ldr`) and press **Use this folder**. FormBlocks reads it where it is and never writes into it.
2. **Fetch the library.** The card shows exactly what will happen before it happens:
   - **From**: `https://library.ldraw.org/library/updates/complete.zip`, the only address it will contact.
   - **Size**: "147 MB at the last check", the size FormBlocks was last told, until you press **Ask the server**, which asks `library.ldraw.org` how big the archive is now and downloads nothing.
   - **Licence**: CC BY 2.0 and CC BY 4.0. The parts are the work of the library's many authors; each part's own file names its author and licence, and the card ends with the credit line, which is also in Preferences under Library and agents.
   - A paragraph in plain words saying that FormBlocks will download the library and keep it on this computer, and that it fetches nothing else.

   The download starts only when you press **Fetch the library**. That press is your consent. The status bar then reports the stages (starting, downloading, unpacking, reading the release, indexing parts). An agent program cannot press it for you: the engine refuses a fetch that an agent asks for, even one that quotes the address and the licence.

A fetched library is kept in the `library` folder inside FormBlocks' data folder, which is `~/Library/Application Support/FormBlocks` on macOS, `%APPDATA%\FormBlocks` on Windows and `~/.local/share/FormBlocks` on Linux (or the folder named by `XDG_DATA_HOME`). Nothing is checked for updates by itself; **Check for an update** in Preferences asks the server whether a newer archive exists and downloads nothing. When one does, and you have not set a folder of your own, **Fetch the library** appears under the button with the address, size, licence and consent; it updates your library.

The first time a library is used, FormBlocks reads every part's file once to build its index of about 20,000 parts. The palette says "Reading the parts library" and the status bar counts "Indexing parts" up as a percentage; it takes a little while, and the palette fills when it is done. The index is kept in the data folder, so later starts do not repeat it, and it is built again only when the library changes.

When a library is in place the card goes away, the palette lists the library's categories (83 in release 2026-10), and a card called **Start building** offers **Choose a part**, **Show me how** (the guide) and **Open...**.

### When FormBlocks will not start

The engine checks three things before it takes the model: that it can write its data folder, that no other FormBlocks has that folder, and that the port is free. When one fails it stops at once and prints one line that starts with `formblocks-start-error:` and says what to do. Two that were run from source: with the data folder under `/proc` the line said FormBlocks "cannot write its data folder" and named `--user-data-dir` as the way out (the engine ended with exit code 4), and with the port already taken it said "Port 9260 on 127.0.0.1 is taken by another program, perhaps another FormBlocks" and named `FORMBLOCKS_PORT` (exit code 3; set it to 0 and the engine chooses a free port). A second copy on the same data folder is named in the same way.

The desktop app shows that line in a dialog and then closes, instead of showing nothing; an engine folder missing from the install, an engine that stops before it is ready (the dialog gives its exit code) and one that does not answer within 90 seconds are named too. The dialogs were seen in the Linux package under a virtual display only.
The engine inside the desktop app listens on this computer alone: if `FORMBLOCKS_HOST` names any other address it stops with a line saying so (exit code 6), which the dialog shows. The desktop app asks for the same address at every start when it is free, so what the window remembers (the dock's side and size, the parts list's sort, the picture options) is still there after a restart; when that address is taken it uses another and starts with those empty.
The installers carry `LICENSE`, `NOTICE.md` and the licence texts of the dependencies they ship. `./formblocks serve` and the launcher run the engine's Python directly and print a Python traceback for an unwritable data folder instead.

### Using FormBlocks without the window

The same engine answers a command line and an MCP server, so a script or an agent program can do what the window does. `./formblocks help` lists the commands; `./formblocks cli help` lists the command line's own. Only you can give the consent to fetch the library.
What the window changes is changed the same way from outside: the camera and saved views (`camera.*`, `views.*`), hidden parts (`part.hide`, `part.hidden`), and the keys (`keys.list`, `keys.set`, `keys.reset`). `./formblocks cli commands` prints every command with its sentence, and a command run from outside the window that changes the model waits for your answer in the window.

## The window

The window has a top bar, a column at each side, the 3D view in the middle and a status bar at the foot. Each keeps its place, so nothing jumps when something new arrives.

**Workspaces.** In the middle of the top bar you switch between four workspaces (since 0.31.0): **Build** (Ctrl+1) to place parts, **Scene** (Ctrl+2) for lights and cameras, **Animate** (Ctrl+3) to make a film of the build, and **Manual** (Ctrl+4) to make a building manual. Each has panels of its own. The view, the selection and every scroll position stay as they are when you switch. The small arrow after the four opens a menu with workspaces of your own, **New Panel...** and **What Shows on the View...**. On a phone the switch is a row at the foot of the window. The regions below are those of Build.

**Top bar.** At the left is a menu bar: **File**, **Edit**, **View**, **Select**, **Model**, **Step**, **Window** and **Help**, each opening its commands with their keys. Moving the pointer along the bar while a menu is open opens the next one, and Left and Right do the same from the keyboard. Alt pressed alone goes to the bar, F10 opens the first menu, and Alt with a menu's first letter opens that menu, unless a command already has that key (Alt+H hides parts). In an open menu, typing letters jumps to the row that starts with them and Esc closes it. Since 0.36.0 the long menus are in groups: a row with a small arrow, such as **Move**, **Turn** and **Build Tools** in Edit or **View cube**, **Display**, **Grid** and **Cameras** in View, unfolds its commands under itself when it is pressed, and Right and Left do it from the keyboard. A command this manual places in a menu can be in one of its groups; **Search Commands** finds any of them by name. A menu too long for the window fades at its foot and scrolls. On a Mac in the desktop app the menus are in the system menu bar at the top of the screen instead, with their keys, and the window's own row is not drawn; the window's buttons sit at the top left over the title bar, and the top bar leaves room for them. On Windows and Linux the desktop app draws its own minimize, maximize and close buttons at the right end of the top bar, as the rest of the Form apps do, and the top bar is where the window is dragged from. After the menu bar comes the model's name. A coloured dot after the name means there are changes not saved yet. Then come **New**, **Open** and **Save**, with **Undo** and **Redo** beside them (their tooltips name what they would undo).
At the right is **Share** (since 0.35.0), one menu with everything a finished model can become, a sentence under each: **Save Picture**, **Render Image...**, **Record Video**, **Make Building Manual...**, **Save Parts List as CSV**, **Export Model**, **Send to FormShot** and **Keep FormShot in Sync**. After it stand **Clear View** (hides or brings back both side columns so the model fills the window), **Search Commands**, the theme switch, the **Agent Dock** button, the **?** button for help and, at the far right, the **Settings** gear, which opens Preferences (also Ctrl+comma). In a narrower window the words beside the buttons go first, and what does not fit stays in the menus. Preferences has its pages on a rail that floats beside the dialog, joined to it by a wire that follows the page you are on, like the rest of the Form apps.

**The tool rail.** Since 0.30.0 a column at the left edge of the 3D view holds the building tools, each with its icon and name: **Select** (V), **Move** (M), **Turn** (J), **Join** (L), **Paint** (B), **Stamp** (C), **Pick colour** (I), **Hide** (K) and **Build tools** (Shift+B). The one in use is lit; press it again, or press **Select**, to end it. Hold **Select**, right-click it or press the mark in its corner to choose what a click selects. In a short window the names go and the icons stay. The rail shows in Build, and in Scene with Select, Move and Turn; **View**, **Tool Rail** shows or hides it for the open workspace.

**Help.** **F1** or the **?** button opens **What Can I Do Here?**: what the open workspace is for, four things to try, and the main keys. The **?** key shows every key worth knowing by task, or the gestures on a touch screen; hold it to look and let go to close. **First Build Guide** in the Help menu goes through a first model in five steps, with a card that points at each control and moves on when you have done it. It never fetches the parts library for you.

**Tabs and the home page.** Since 0.21.0 a row of tabs sits under the top bar, one for each open model, so several models can be open at once, each with its own undo. Click a tab to show its model; the dot on a tab means unsaved changes, and the cross closes it (with unsaved changes it shows the model and asks to save, discard or cancel first). The **+** at the end (Ctrl+T) opens a new tab with an empty model; Ctrl+Alt+Right and Left go to the next and previous tab, and Ctrl+Shift+W closes the one shown. Opening a file puts it in a new tab, unless the tab shown is still empty. The open tabs come back the next time FormBlocks starts.

The house button at the left end of the row (Ctrl+Shift+H) opens the **home page**, as in the other Form apps. The arrow on the side list's edge hides it and brings it back; drag the edge, or use Left and Right on it, to change its width, and double-click it for the first width. The side list has **Start**, **Recent models**, **Examples**, the models open now, **Show at launch** and **Preferences**. Start begins with one large button (since 0.35.0): **Continue**, with a picture of your last model, or **Build your first model**, which starts the guide, when you have none yet. Beside it are **New model**, **Open file**, **Examples** and **Ask your agent**. Under them come your recent models with a picture of each, three baseplates to start on (32 x 32 green, 48 x 48 grey and 16 x 16) and the example models that come with the parts library. A recent model gets its picture once you have looked at it unchanged for a moment. With **Show at launch** ticked the home page opens when FormBlocks starts on an empty model. Esc, **Back to building** or the house button closes it.

**Parts palette (left column).** A search box, four lists (**Categories**, **Favourites**, **Recent**, **This build**), a count line with three thumbnail sizes, and a switch that shows or hides printed and stickered parts. At the foot, pointing at a thumbnail shows that part's number, description, category, keywords, author and licence.

**Viewport (the middle).** The 3D view of the model on a ground grid, with the red X axis and the blue Z axis drawn through the origin. A path at its top left (for example "Main model › Base") appears while you edit a submodel, and a **Show all** button at its top right appears while anything is hidden. Under it is the **step strip**: first, previous, next and last buttons, "Step 2 of 3", one chip for each step, a button that dims earlier steps, the **New Step** button, and buttons for Play Build and the building manual.

**The bar over the view.** Since 0.35.0, while parts are selected, a bar at the top of the view says what is selected and offers what is done most: **Colour**, **Turn**, **Tip**, **Up**, **Down**, **Duplicate**, **Join**, **Hide**, **Group** (**Ungroup** for a submodel), **Delete** and **More**, which is the right-click menu. While you hold or drag a part, a short line stands there instead and says what to do next: click to place, R to turn, T to tip, Esc to stop. On a touch screen the bar leaves out what the round keys do.

**Right column.** Three panels, each with a header. At the top the **Colours** section: the **current colour** (a large swatch with its name and LDraw number), a colour search, hue families, and the colours themselves. In the middle the tabs, **Model** (the model tree and the list of submodels), **Steps**, **Parts list** and **Info** (the model's own facts, see "The Info tab"). At the bottom **Details**, which describes the selected part, names the unit of each number and explains the row you point at.

The middle panel is the one that grows: it takes all the height the other two leave, because the list you are working in is the one that needs rows. The Colours and Details panels keep the height you drag them to. A divider is dragged, or moved one row at a time with Up and Down when it has the focus, and a double-click puts it back to its first height.

The arrow at the left of a header folds the panel to its header. The Colours header says the current colour ("Red · 4") and the Details header names the selection, so a folded panel still tells you what is in it. When the window is too short for every open panel, Details and then Colours are shown folded without losing your choice, but never the one you are typing in. Heights, folds and the tab shown are kept from one start to the next and are in place before the window first draws.

**Widening the side panels.** Since 0.14.0 the inner edge of the parts palette and the inner edge of the right column can be dragged, so either can be made wider or narrower (from 200 to 800 pixels, always leaving the viewport room). The edge lights up under the pointer. When it has the focus, Left and Right move it 16 pixels at a time, and a double-click puts it back. A wider parts palette shows more part pictures in a row: in a 1400 pixel window the Brick category shows 3 a row at the first width and 5 at 432 pixels. The widths are kept from one start to the next and are in place before the window first draws. **Reset Panel Widths** in Search Commands puts both back.

**Status bar.** From the left: a dot that is green while the window is connected to the engine and red when it is not; a summary of the selection ("2 parts selected in 2 colours"); messages, such as the name and place of a file just saved; the pointer's place in LDU while a part is held or dragged; and four controls (since 0.35.0): **Snap**, on or off; **Grid** and **Angle**, which name their step and open a list of steps; and **Building rules**, a menu of switches with a sentence beside each: **Overlap Check**, **Overlap Marks**, **Floor**, **Ball Socket Limits**, **Move Along the Part**, **Ground Grid** and **Report Nested Pairs**. Its last row, **Reset building rules**, puts snap, grid, angle and all of these back as they were at first. In Animate and Manual, where these mean nothing, the bar says how many parts and steps the model has. Where this manual says that a switch is in the status bar, look in **Building rules**. The version is at the far right.

Everything you see is the engine's model. The window draws it and sends your clicks and keys to the engine, which does the work. That is why the model is still there after you reload the page, and why an agent program's changes appear at once.

### Start card, menus and the command palette

With an empty model the viewport shows **Start building**, which offers **Choose a part**, **Show me how** (the first build guide) and **Open...** (and your recent files, once you have some). The menu bar lists the window commands; **Search Commands** (Ctrl+K) opens a box where typing finds any command by name, including the engine's own, and runs it. A command that needs values asks for them in a small form.

## Panels and workspaces of your own

Since 0.31.0 every panel at the side can be moved, and each workspace remembers its own arrangement.

- **Move.** Drag a panel by its heading. A line shows where it lands, higher, lower or in the other column; Esc puts it back. Dropped on another heading, the two become tabs of one place; a tab dragged away comes out again. Dropped over the 3D view, it floats there as a small window you can move and size. By finger, hold the heading for a moment and then drag.
- **Without dragging.** The **...** menu in every heading (or a right click on it) has **Move Up**, **Move Down**, **Move to Other Side**, **Put in Tabs With** each other panel, **Float Over the View**, **Shrink Column to Icons**, folding and **Hide Panel**. From the keyboard, Alt with the arrow keys moves the panel whose name has the focus.
- **Room for the view.** The small button in a column's top heading shrinks the column to a strip of icons; an icon opens its panel over the view.
- **Bring back.** The **Window** menu lists every panel of the open workspace; choose one to show or hide it. **Reset Panels** puts the open workspace back as it was at first, and **Lock Panels** keeps panels from being moved by accident.

**A panel of your own** (since 0.35.0). **Window**, **New Panel...** makes one and opens it for editing: give it a name and an icon, and press **Add Buttons**, **Add Parts** or **Add Colours**; there is room for a note. Buttons can be icons, names or large. Drag to change the order, press one to rename or remove it, and press **Done**. A right click on a command in a menu or in Search Commands offers to add it to a panel or to the tool rail, and a part can be dragged from Parts onto the panel. Pressing a part on the panel holds it.

**The tool rail.** Right-click it and choose **Customise Tool Rail...** to change the order, take tools off, add any command, add lines, move the rail to the right side or hide the names. **Put Back the First Tools** undoes it.

**A workspace of your own.** **Save Workspace As...** (the Window menu, or the small arrow after the four workspaces) keeps where the panels are, the tool rail and what shows on the view under a name. Choosing it later brings all of that back, and **Update** keeps what you changed since. **What Shows on the View...** has a switch each for the tool rail, the selection bar, the view cube, the layout buttons, the display and view buttons, the turn read-out, the stick, the touch keys, the step strip and the status bar, for the open workspace. Preferences, **Workspace** has all of this in one place, with **Export Workspaces...** and **Import Workspaces...** for another computer.

**Arrange View Buttons** (since 0.35.0) moves everything that stands over the 3D view: the selection bar, the view cube, the two buttons that open the side panels in a narrow window, the stick, the two groups of round keys, the display and view buttons and the turn read-out. It is in the menu after the four workspaces, in the View menu, in What Shows on the View and in Preferences, **Touch and handles** (**Arrange...**). While it is on, the model is dimmed and each of them has a frame: drag it, or move it with the arrow keys by 10 pixels, with Shift by 1. It holds to the edges, the middle and the other buttons, and two never lie on each other. The eye on a frame, or Delete, hides that button. The bar at the bottom has the size of the stick and keys, **Opacity** (30 to 100%), what is hidden, **Reset** and **Done**; Esc ends it too and keeps what you did. Computers, tablets and phones keep places of their own, tablets and phones also for upright and sideways.

**In a narrow window** (under 1024 pixels) the side columns are drawers. A button with a name stands at each edge of the view and opens its column over it; Esc, a press outside or a swipe closes it. On a phone the drawer rises from the bottom.

## A first model: a little car

This walk takes you from an empty window to a saved model with a parts list and a picture. It builds a small car: a blue base plate, a yellow cab, a red roof, a hood on a hinge, a clip on a bar and four wheels, in six steps. Every part number below is a real part of the library, and every key and button is described in the sections that follow, so read on when you want the whole story of one of them. The car was built this way with the real pointer and keyboard in the window.

1. **Start and wait for the parts.** Start FormBlocks and open the window (see Starting). When the palette lists categories, the library is ready.
2. **Choose a colour first.** The colour you have chosen is the colour of the next part. In **Search colours** at the top of the right column type `blue` and click the swatch called **Blue · 1** under **Solid**. Nothing may be selected when you do this, because choosing a colour with parts selected recolours them.
3. **Place the base.** Click the palette's search box, type `plate 4 x 8` and press Enter (or click the picture of part 3035). A ghost of the plate follows the pointer over the viewport. Click to drop it, then press Esc, because another copy waits under the pointer after every drop. The part you dropped is now selected, and a second Esc clears the selection. Do that after every drop in this walk before you choose a colour: a colour chosen while a part is selected recolours it (in one test the second brick came out red because red was chosen with it still selected).
4. **Look from above.** Click on empty space in the viewport so the keys reach it, press **Alt+5** for the top view and **F** to fit the model to the view. From above, the studs form a square grid and it is easy to aim. Changing the view never changes the model, and the camera stays as you left it when you reload the page.
5. **Build the cab in steps.** Press **Ctrl+Enter** for step 2. Choose Yellow · 14 the same way, search `brick 2 x 4` and drop one brick on the back of the plate, then a second beside it. Press **Ctrl+Enter** for step 3, drop a third brick across the joint of the two, choose Red · 4 and drop a `plate 4 x 4` on top as the roof. While a part is held, a line at the top of the view says what to do next, the status bar shows where the ghost would go in LDU, and small violet marks on the studs show the joins it will make.
6. **Make the hood hinge.** Press **Ctrl+Enter** for step 4 and choose Black · 0. Place a `44302a` (a hinge plate with two fingers) on the free studs at the front, then search `44301a` (the half with one finger) and press **R** twice to turn it a half turn about the vertical axis, because a half seats only when its fingers run the other way. Bring it up to the first half's fingers; when marks show the two joined, click. Then place a red `plate 2 x 2` on the studs of the free half as the hood. A hinge half seats on a half of its own family only; the table under "Clips, bars and hinges" lists them.
7. **Add a bar and a clip.** Press **Ctrl+Enter** for step 5. Choose Light Bluish Grey · 71 (the library spells grey with an e: typing `gray` finds no colour) and drop a `2540`, the plate 1 x 2 with a handle, on the roof. Choose Black again, search `4085c`, the plate 1 x 1 with a clip, and hold it with its jaws at the handle. When the marks show the clip on the bar, click.
8. **Give it wheels.** Press **Ctrl+Enter** for step 6. A wheel is two parts, a rim (`4624`) and a tyre (`3641`), each placed on its own. Drop them anywhere on the ground, and with the part selected type its exact place in the **Details** panel: X, Y and Z, each followed by Enter. A rim and its tyre share one place; the first wheel went to X -50, Y -18, Z -52, and the others to X 50 and Z 52 in the same way. Parts that nest like this are counted as nested pairs and never block anything.
9. **Save.** Press **Ctrl+Shift+S**, type the full path of a `.fblk` file, for example `/home/you/littlecar.fblk`, and press Enter. The dot after the name goes away. After this **Ctrl+S** saves again. Open the **Info** tab and change **Name**: the model's own name stays `untitled.ldr` after a Save As until you change it there.
10. **Walk the steps.** Open the **Steps** tab, or use the step strip under the view: first, previous, next and last, or a chip for each step. Earlier steps are drawn faded so the new parts stand out. An empty step that you did not mean to make (the car had one) is removed with its delete button on the Steps tab.
11. **Count the parts.** Open the **Parts list** tab: one row per part and colour. The car built for this walk read "18 parts in 12 rows"; yours reads differently where you chose other colours. The button at the foot, **Save as CSV**, asks for a file name and writes a spreadsheet; the box starts with a name beside your model.
12. **Take a picture.** Press **Ctrl+Shift+P**. The box starts with the model's file name and `.png`; press **Save**. The picture is the view as you see it, without the selection outline.

Things you will meet, and what to do. A ghost that will not seat where you point may be over a part that is higher than the ground: seen from above, a raised part's studs sit a little off the place the pointer is over, so move a stud or two and watch the status bar. A part that landed in the wrong place is moved by dragging it, by the arrow keys or by typing its place in Details, and Ctrl+Z takes back any change. The overlap count on the **Info** tab says how many places parts cut into one another; **Show Overlaps** in the Model menu selects them.

## Finding parts and colours

### Parts

Click in the search box at the top of the palette (or press `/` or Ctrl+F when the cursor is not in a text field) and type. The list narrows as you type and the order of the words does not matter: `brick 2 x 4` finds 157 parts in the 2026-10 library with the plain **Brick 2 x 4**, number 3001, first. A part number alone, such as `3022`, finds that part. Press Down in the box to move into the results, Enter to pick the highlighted part, and Esc to clear the box.

With the box empty, the palette shows one of four lists, chosen with the tabs under the box:

- **Categories**: the library's own categories (Brick, Plate, Slope, Tile and so on) with a count each. Choosing one opens a grid of its parts, and the arrow at the left of the count line goes back. Each category has a small picture of a usual part (since 0.35.0), and the flame at the right of its row keeps it near the top.
- **Favourites**: parts you marked. Since 0.26.0 they can be put in folders from a favourite's right-click menu, and **Export Favourites...** and **Import Favourites...** in the File menu take them to another computer. Pointing at a thumbnail shows a flame at its corner; press it, or press S while the thumbnail is highlighted, to add or remove the part. Since 0.42.0 a favourite has only a small dot at that corner until you point at it, so the mark does not cover the part.
- **Recent**: the parts you placed last, newest first. Pointing at a thumbnail in this list shows a pin at its corner; press it, or press P while the thumbnail is highlighted, and the part stays at the top however many others you place (press again to unpin). Pins belong to you, not to the model.
- **This build**: the parts in the model's parts bin, the parts gathered for this model before building (see "Planning a model and gathering its parts"). Empty until the bin has parts; it belongs to the model and is kept in its `.fblk` file.

A part you do not want to see again can be hidden from the palette with the crossed eye at the other corner of its thumbnail; a **Hidden** button then appears in the row under the lists, from which you can bring parts back. Printed and stickered parts are left out of the lists by default so the plain shapes are easy to find; the switch beside the size buttons shows them. Favourites, recent parts and hidden parts belong to you, not to the model, and are the same for every model.

Since 0.40.0 an **Undo** button in the same row takes back the last part you hid, showed again, or added to or took from your favourites. The row's **...** menu has two switches: **Buttons on pictures** takes the flame, the pin and the crossed eye off the thumbnails so a slip of the finger cannot hide a part, and **Part numbers and names** takes the words away. S and H still add a highlighted part to your favourites and hide it.

The three size buttons change how large the thumbnails are. Thumbnails are drawn by FormBlocks from the part's own file, so the first time a list is shown they appear a moment after the names.

Clicking a thumbnail (or pressing Enter on it) **picks** the part: the palette marks it and a half transparent ghost of it follows the pointer over the viewport. The next sections say what to do with the ghost.

### Colours

The right column's top panel holds the colours. The big swatch at the top is the **current colour**: the colour the next part you place gets. Under it:

- a search box in which word order does not matter (`light blue`), and a row of hue families (reds, blues, greys and so on, and **All**) that narrows the list. The library's names are spelt as the library spells them, so the greys are **Light Grey**, **Light Bluish Grey** and so on, and typing `gray` finds no colour; the first swatch listed is not always the one you mean (a search for `blue` can list Maersk Blue before Blue), so point at a swatch to read its name and number before you click;
- one row whose heading chooses what it shows: **Recent**, the colours you used last, **In this model**, the colours the model uses, or **Favourites**, the colours you marked. Point at a swatch and press **S**, or right click it, to make it a favourite or take it off; favourites belong to you and stay from one start to the next. Since 0.40.0 they fill as many rows as they need, and **Export Favourite Colours...** and **Import Favourite Colours...** in the row's **...** menu take them to another computer;
- every colour of the library, grouped by finish: **Solid**, **Transparent**, **Chrome**, **Pearl**, **Metallic**, **Rubber**, and **Glitter, speckle and fabric**. Transparent colours are drawn over a light check so they look transparent.

Pointing at a swatch writes its name, LDraw number, value and finish into the big swatch's second line. Clicking a swatch makes it the current colour, **and also recolours the parts that are selected**, as one change you can undo. The colours are the ones in the library's colour file; FormBlocks adds none of its own.

### Glowing parts

Since 0.39.0 any part can shine in its own colour. Select one or more parts and drag **Glow** in **Details**, 0 to 100, or choose **Glow On or Off** in the Edit menu or the right-click menu. Parts of different colours each glow in their own, so a row of red, yellow and blue bricks becomes a string of coloured lights, and glowing transparent parts look like lamps. A few colours of the library, such as the glow in the dark ones, shine a little by themselves.

**Glow colour** in **Details** (since 0.41.0) gives a glow a colour of its own, such as a white brick with a warm orange light; **As the Part** goes back to the part's colour.

A glowing part stays bright when the lights are low, with a soft halo around it. **Render Image** lets it light the parts and the ground around it, so try it with the **Night** lighting of the Scene workspace. The 3D view does that too when you ask for it: with nothing chosen in the Scene workspace, **Glowing parts** has **Light on parts nearby**, which the four brightest give, and **Brightness**, **Shine around them** and **How far it reaches** for all glows at once. The glow is part of the model: it is kept in `.fblk`, `.ldr` and `.mpd` files, goes along with copies, and reaches everything inside a submodel you give it to. Exported `.glb` and `.obj` files carry it too.

### Materials

Since 0.41.0 a part can be made of something else than plain plastic: oak boards, brick, marble, brushed copper, denim, moss, and about 3,000 more on 24 shelves. Select the parts and press **Material** in **Details**, or **Materials...** in the Edit menu or the right-click menu. Search by a word such as `oak`, or choose a shelf, and press a picture: it is on the selected parts at once, and one Ctrl+Z takes it off. The panel stays open, so you can choose other parts and go on. While it is open, chosen parts are marked by their edges only, so you see the material.

- **Pattern size** says how many studs one tile of the pattern reaches.
- **Part colour in it** mixes the part's own colour in, from none to all of it.
- **Relief** says how deep the surface looks.
- **Take Off** gives the plain colour back. The part's colour is kept all the time, and the parts list goes by it.

A material lies on the part and moves and turns with it, and two parts beside each other do not show the same spot. Printed faces keep their print. A material on a submodel reaches the parts inside that have none of their own. See-through parts are solid while they wear one. Since 0.42.0 the pages of a building manual show the materials as well, while the parts box and the parts list show each part in its own colour, so whoever builds finds the right piece; **Materials on Parts** in the Manual workspace turns them off.

Since 0.42.0 materials are sharp and have relief by themselves, on phones and tablets too, with nothing to download. A material shows at once and is sharp a few seconds later, the first time you use it; after that it is kept.

**Make Your Own...** at the foot of the panel, or **FormMaterials...** in the Edit menu, opens FormMaterials: a free download that every Form app shares. It changes the recipe of a material and keeps presets of your own, which then stand on the shelf **My Presets**, and it draws the materials you use from their recipes on your graphics card. It needs a computer with a graphics card.

Materials are kept in `.fblk`, `.ldr` and `.mpd` files, as names, not as pictures. Other LDraw programs show the part in its colour.

## Placing, snapping and the grid

### Units

FormBlocks measures in LDU, the LDraw unit. One stud is 20 LDU across (8 mm), a plate is 8 LDU high and a brick is 24 LDU, three plates, high. The ground is the plane Y = 0 and **up is minus Y**, so a brick standing on the ground has its origin at Y = -24. You rarely need the numbers: the **Details** panel also says a part's height in plates and bricks ("3 plates up (1 brick)").

### Placing a part

1. Pick a part in the palette. A line at the top of the view names it and says **Click** place, **R** turn, **T** tip, **Esc** stop, and a ghost of the part, in the current colour and half transparent, follows the pointer.
2. Move over the viewport. The status bar shows the ghost's place in LDU.
3. Click, or press Space, to drop it. The part is placed in the step that is shown, becomes the selection, and appears in the model tree.
4. By default **another copy waits** under the pointer after a drop, so you can lay a row of bricks with a click each. Press Esc to stop, or right click. The behaviour is the first switch in Preferences, **Another copy waits after a drop**.

While the ghost is held you can still orbit, pan and zoom the camera, turn the ghost with R, T and Y (see the next section), change the current colour in the right column, and pick a different part, which replaces the one held. Moving the pointer out of the viewport hides the ghost without losing the pick.

### Where the ghost goes

With **Snap** on, which is the usual state, the ghost seats itself:

- **On studs.** Over another part, the ghost jumps onto the nearest free studs that fit its underside, and small violet marks show the connections it will make. It stays in that seat while the pointer wanders a little, rather than flickering between two equal seats.
- **On the ground.** Over empty ground it stands with its lowest point on the ground. A brick with a hollow underside lines up with the ground's stud lattice, so bricks set down side by side match stud for stud.
- **Over a gap.** A part never stands inside another part. When the place under the pointer would cut into another part, the ghost rests instead on the highest surface under the whole of its footprint where it fits. A 1 x 8 brick held over the space between two 2 x 4 bricks lies across both tops, seated on the studs of each (tried with the 1 x 8, number 3008, and two 2 x 4 bricks four studs apart).
- **Snap off.** Nothing seats. The ghost follows surfaces and the ground in grid steps only, and may be left floating.

Snapping never turns a part: it seats only in the turn you gave it. To seat crosswise, press R and the snap runs again.

### The grid steps

When a part does not seat, it moves in grid steps, and the same steps size the arrow key nudges. The status bar names the step in use beside **Grid**; press **G** to go to the next step and **Shift+G** to go back one, or click it and pick one from the list that opens.

| Step | Across (X and Z) | Up and down (Y) |
| --- | --- | --- |
| **Stud** | 20 LDU, one stud | 8 LDU, one plate |
| **Plate** | 10 LDU, half a stud | 8 LDU, one plate |
| **Quarter** | 5 LDU, a quarter of a stud | 4 LDU, half a plate |
| **Fine** | 1 LDU | 1 LDU |
| **Free** | no steps: parts go exactly where you put them | no steps |

Stud is the step at the first start; the last one you chose is kept. Up and down is one plate even at the Stud step, because a brick is three plates high and any mix of bricks and plates then lands on the grid.

### Snap, grid and the overlap check

A part that is a few degrees off square, tipped by hand with a fine angle step or read from a file, still seats: when it would not seat as you hold it and it is within 12 degrees of upright, snapping stands it upright (and squares it to the model if it needs to) and seats it, keeping any turn you gave it about the vertical axis. A part further off than that, or one that seats as held, is never turned by snapping.

Snap stands in the status bar itself, the rest in its **Building rules** menu. They are also keys: **S** turns snapping on and off, **G** goes to the next grid step and **Shift+G** back one, **O** turns the **overlap check** on and off. The overlap check is off at the first start. With it on, a place where the held part (or a dragged part) would go inside another part is not taken: the ghost stays at the last free place, its outline turns to the warning colour, and a click there says "That place overlaps another part." Holding Ctrl while you drag a part turns snapping off for that drag only.

The check compares the parts' real shapes, studs included. Two parts overlap when they cut more than 1 LDU into each other; parts that only touch, parts joined through their connectors, and a stud standing in the hollow of the part above never count. A part resting in a hollow it fits with no connector holding it, such as a rim in its tyre or a pin in its hole, is a **nested pair**: it never blocks placing, dragging or turning, and it is counted apart so nothing is hidden. Two hinge halves or a clip on a bar, seated, are joined by their connectors and are neither. While the check is on, every part of a real overlap already in the model is drawn washed out with edges in the warning colour, and is drawn as before once the overlap is gone or the check is off. Since 0.20.0 those outlines have their own switch, **Overlap Marks** in Building rules and in the View menu: off hides them and keeps the check, so a move into another part is still refused, and the outlines stay off as you keep building. Before, the marks were drawn again after every change while the check was on, so they came back a moment after any edit. The check is still a guide and not a proof that a model can be built: a part whose surface is not closed, or a part the library lacks, can be reported wrongly.

**Show Overlaps** (Model menu, or Search Commands) looks over the whole model, selects the parts of every overlapping pair and says the result in the status bar, for example "1 overlap, 24 LDU deep · 0 nested". It works whether or not the overlap check is on. **Report Nested Pairs** in Building rules, and on the General page of Preferences, chooses whether nested pairs are listed too; it is off at the first start, and only changes what is reported. The sample car in the library's `models` folder has 0 overlaps and 19 nested pairs (rims in tyres, pins and hinge halves).

### Clips, bars and hinges

Besides studs, FormBlocks seats three more kinds of join, found from the shapes of the parts themselves: clips on bars, and hinge halves on each other. They are not drawn as marks of their own; the small violet marks show where parts join, as for studs. Nothing here needs a setting.

**A clip on a bar.** A clip is a pair of jaws that closes round a rod 8 LDU across, and a bar is any free rod of that size with room round it for the jaws: the handle of a plate with a handle, the arm of a Bar 3L (`87994`), the rods many accessories carry.
Hold a part with a clip (a Plate 1 x 1 with Clip, `4085c`) with its clip at the side of a bar and it seats with the clip's centre on the bar's line. The clip then slides: along the bar it takes the places that are whole grid steps from the bar's middle. On the Bar 3L, whose free length is 60 LDU, a clip held near the bar's middle seats there or 20 LDU either side of it at the Stud step, in steps of 10 at the Plate step, and anywhere along the free part at the Fine step (a clip held 63 LDU up the bar came to rest at 70 at Stud, 60 at Plate and 63 at Fine). One bar holds several clips side by side, but two clips cannot share the same stretch: a second clip held where the first sits is not seated. A clip turns on its bar: select it and the pivot dial shows one ring about the bar.

**Plates that carry a clip, a handle or a hinge finger.** A plate with a side piece (`4085c` with its clip, `2540` with its handle, the hinge plates) seats on studs from above like any other plate, by the anti-studs on its underside. A `4085c` and a `2540` each held over a 2 x 4 brick came to rest on its studs. A clip also seats on a bar only with its body, the neck and the part it hangs from, turned away from the bar's own part; held the other way round it stays unseated, so turn the clip a half turn first. That second rule comes from the specification and has not been tried in the window.

**Hinge halves.** A hinge is two halves on one pivot line, the fingers of one between the fingers of the other. FormBlocks knows five families, and a half seats only on the other half of its own family:

| Family | The two halves | Example parts |
| --- | --- | --- |
| Click hinge | single finger, dual finger | the click-lock hinge plates, `44301a` and `44302a` |
| Plate hinge | two fingers, three fingers | `4276b` and `4275b` |
| Arm hinge | two fingers, three fingers | the hinge arms with discs of radius 10 |
| Brick hinge | base, top | the 1 x 2 hinge brick, `3937` and `3938` |
| Swivel plate | base, top | the 1 x 4 swivel hinge plates, `2429` and `2430` |

Two halves of the same kind never seat (two three-finger halves would occupy the same places). Snapping does not turn a part round for you (it only squares up a part a few degrees off, see "Snap, grid and the overlap check"), so turn the half first until its pivot line runs the same way as its partner's, then bring it up: it moves so the two pivot lines meet, the middles of the fingers together, and small marks show where they join. A half whose pivot line runs the other way, or that would fold flat onto its partner, does not seat. A `44301a` held near a `44302a`, turned a half turn about the up axis, came to rest against it with one pair of joins and the two parts side by side, 60 LDU apart.

Once seated, a hinge half turns about the hinge, not about the middle of its box: select the half and the pivot dial shows one ring about the hinge's own line, and dragging it opens or closes the hinge in angle steps (the status bar says "Turning 1 part 45° about the hinge: let go to put down, Shift for whole degrees, Esc to put back."). A hinge turns all the way round; the overlap check, when on, is what stops a half cutting into another part. Parts joined through a seated hinge are not reported as overlapping each other. The parts FormBlocks finds hinge halves and clips on are those drawn with the library's own hinge and clip pieces, together with a short list of corrections kept in FormBlocks for the 1 x 2 hinge brick, the swivel plates and the 1 x 1 tile with a clip; a hinge or clip drawn some other way is not found and simply does not snap.

### Pins and axles

Beams with holes, pins and axles seat the same way, from the shapes of the parts: nothing to set. A **pin** is a round shaft that turns freely in a **pin hole**, the round hole of a beam, 20 LDU deep. A friction pin is a pin with ribs; FormBlocks seats it as a pin and does not hold its angle. An **axle** is a cross-shaped shaft that goes through a pin hole (it turns there) or a cross-shaped hole such as a bush's (it slides there). A pin does not go into a cross-shaped hole, and neither goes into a stud.

Hold a beam over a pin that stands upright, or a pin over a beam's hole, and the ghost takes the hole's line and the small violet marks show the join. A pin standing in the middle hole of a `32524` (Technic Beam 7) came out with its tip at the beam's lower face and its collar at the upper face, and a second beam held over the pin's free end sat on top of the first with the pin through its own hole. As with a hinge, snapping never turns a part: turn the pin first with **R** or the dial so that it runs along the hole, or it does not seat. An axle is seated the same way and slides along the hole in steps from its middle (a `3705`, Axle 4, 80 LDU long, turned upright and held near the middle hole of a beam came to rest in it, centred on the hole).

A beam seated on a pin turns about the pin: select it and turn it, and the turn is about the pin's line. The status bar says what a part turns about ("Turning 1 part 45° about the pin: ..."), the pin, the axle, the bar or the hinge, and so does the angle box. It turns all the way round, and the overlap check does not count a pin fitted in its holes as an overlap.

### Turntables

Since 0.13.0 a turntable's top seats on its base and turns on it: the 4 x 4 turntable (base `3403` or `30516`, top `3404` or `30658`; since 0.14.0 also the dimpled and round kinds, bases `3404c` and `3404e` with tops `3404b` and `3404d` and their tops with a connector, `3404bc01` and the like), the 2 x 2 turntable plates (base `3680` or `4508`, top `3679`), and the flat 4 x 4 base `61485` with the round plate `60474`. Hold the top near its base and it seats with its middle on the base's; select it and the pivot dial shows one ring about the turntable's middle, and the angle box reads "the turntable". The joints were measured from the library's own assembled turntables (`3403c01` and the like), which you can still place whole.

### Ball joints

Since 0.13.0 a ball seats in a socket: the joint-8 balls and sockets of plates such as `14419` (a plate 1 x 2 with a ball at one end and a socket at the other), `14417`, `14418`, `14704`, `3170` and the bar `22484`. Hold a part with a socket near a ball and the ghost jumps so the ball sits in the socket, whichever way the part is turned, since a ball turns every way; marks show the join. A part hanging on a ball turns about the ball's centre: select it and the pivot dial shows three rings around the ball, and the status bar and the angle box name the ring with the ball ("45° about Y, ball"). A turn that would push it into the ground stops there; it is never lifted off the ball. Tow balls of the same size count as balls too, and the tow ball sockets of `3183a`, `3183b`, `3183c`, `3730`, `3491` and `3613`, and since 0.15.0 of the locking hinges `30396` and `51482`, the plate `3779` and both ends of the steering arm `6571`, take them: join one onto a tow ball such as `3731` with the join tool.

**How far a ball turns (since 0.15.0).** A ball in a friction socket (the sockets of `14418`, `14419`, `14704` and the like) turns only as far as the socket lets it. While level it swings up to 35 degrees to either side. It can turn up through the socket's slot until it stands upright, and the further it rises the less it can swing: upright, only 5 degrees. A turn past that is refused, and the status bar says how far to the side the ball would sit and what the socket allows there. The join tool offers allowed ways first, starting with the socket's level position. Free sockets and tow ball sockets have no limit. **Ball Socket Limits** in Building rules, or on the Building page of Preferences, switches the limits off; then only the overlap check stops a turn.

What is not here yet: a bar into a hole made for it, limits on how far a hinge or a pin turns, a friction pin holding the angle it was turned to, click positions on a click hinge or an axle, gears turning one another, and flexible parts. Parts whose pins or holes are not drawn with the library's own round and cross pieces are not found; place them by position.

## Moving, turning and deleting

Everything in this section acts on the **selection**, or on the held part when you are holding one. The next section says how to select.

### Dragging a placed part

Press on a part and pull. After about six pixels of travel the part comes loose, so an ordinary click never nudges it. If the part is selected, the whole selection moves together; if it is not, it becomes the selection and moves alone. Hold Shift at the press to add it to the selection first.

While you drag, the parts stay drawn where they are, faded, and a ghost of each shows where it would land, seated, resting or on the ground by the same rules as a part you are placing. The line at the top of the view reads "2 parts", then let go to put down, R to turn, Ctrl for no snapping and Esc to put back. Let go to put the parts down in one step you can undo. Press Esc to put them back. Ctrl held while dragging turns snapping off for that drag; R, T and Y turn what you are dragging about the point where you hold it.

Hold **Alt** at the press to drag copies instead: the originals stay, and letting go drops the copies, which become the selection. A use of a submodel has no studs to seat by, so pulling on one does not move it; the window says so and suggests the arrow keys or the Details panel.

### Nudging and typing places

- **Left** and **Right** move the selection one grid step to the left and right of the screen; **Up** and **Down** move it away from you and towards you.
- **Shift+Up** and **Shift+Down**, **Up** and **Down** in the bar over the view, and the round keys on a touch screen move it up and down. How far is your choice since 0.30.0, in Preferences, **General**, **Nudge Up and Nudge Down move by**: **The grid step** (the first choice: 8 LDU, one plate, at the Stud and Plate steps), **One plate, 8 LDU**, **10 LDU, half a stud** (which leaves parts between plate heights) or **One brick, 24 LDU**.
- Hold **Alt** with any of these to move by exactly 1 LDU whatever the grid step.
- In **Details**, the X, Y and Z fields hold the place of the selected part, or the centre of several. Type a number and press Enter to move there exactly; Esc puts the old number back. A nudge or a typed place ignores the studs: the part goes exactly where you sent it. With the overlap check on, a nudge or a typed place that would put the part into another part is refused and nothing moves. The **Turn** row holds three angles in degrees, about LDraw's X, Y and Z, each from -360 to 360: type one and press Enter to turn the part to it.
A typed turn is one undo step, turns about the part's own origin, follows every rule of a turn (lifted off the ground, refused into another part with the overlap check on), and the row reads "Several turns" and cannot be typed into when the selected parts have different turns. The **Colour** row is a list of the library's colours (it reads "7 colours" when the selection has seven): choosing one recolours the selection, as one undo step. On the sample car, typing 90 into the X turn of the right door turned it and lifted it 18 LDU, and all 61 parts selected read "Several turns". **Ctrl+Z** while you are dragging or holding a part cancels that drag or lets go of the part; it does not undo an earlier change.

### Turning

**R** turns a quarter turn about the vertical axis (clockwise seen from above), **Shift+R** the other way. **T** tips a quarter turn about the left to right axis, **Shift+T** back. **Y** rolls a quarter turn about the front to back axis, **Shift+Y** back. They work on a held part, on a dragged selection and on a selection that is standing still. Details shows a single part's turn as three angles, and "Several turns" when more than one part is selected.

Those keys turn by the **angle step**, which starts at 90°, a quarter turn, because a quarter turn leaves a part where its studs can seat again. The step is one of 90°, 45°, 22.5°, 15°, 5° and 1°. Press **A** to go to the next one and **Shift+A** to go back one, or click **Angle** in the status bar and pick one from the list; it is your setting like the grid step and is kept from one start to the next. Hold **Alt** with R, T or Y (Alt+Shift reverses) to turn by the angle step instead of a quarter turn, on a part you hold, a selection you are dragging or a selection standing still. Each key press on a standing selection is one step you can undo.

The arrow keys turn too, with **Ctrl** (Cmd on a Mac): **Ctrl+Left** and **Ctrl+Right** turn a quarter turn about the vertical axis, **Ctrl+Up** and **Ctrl+Down** tip a quarter turn about the left to right axis, and **Ctrl+Shift** with an arrow does the same by the angle step: a quarter turn at the first start, 45° once you press A. If you come from a program where the plain arrows turn the part, switch on **Arrow keys turn parts** on the Keys page of Preferences, or run **Arrow Keys Turn Parts** from Search Commands: then the arrows turn a quarter turn, Shift with an arrow turns by the angle step, Ctrl with an arrow nudges and Ctrl+Shift+Up or Down nudges up or down. Running it again, or switching it off, puts those keys back.

While a part is in your hand, held under the pointer or dragged out of the palette with the mouse button still down, the plain arrow keys turn it (since 0.40.0): Left and Right a quarter turn, Up and Down tip it. Once it is placed they nudge, as before.

### Turning with the pointer

Whenever parts are selected and nothing is held or dragged, a **pivot dial** shows in the viewport: one green ring lying flat about the vertical axis through the middle of the selection, a little wider than the selection. When the selection stands on studs, the middle is taken over those studs rather than over the whole shape, so a 1 x 1 brick with a clip turns on its own stud and not about a point between the brick and the clip; R, T and Y turn about the same point. Press on the ring and drag along it to turn the selection about that axis in angle steps; hold **Shift** to turn in whole degrees. The parts turn in place as you drag, and the status bar says "Turning 1 part 45° about Y: let go to put down, Shift for whole degrees, Esc to put back." Letting go is one undo step, "Rotate"; Esc, or losing the pointer, puts the parts back and leaves no step.

**J**, the **Turn Tool** (**Turn** in the tool rail), shows three rings, about LDraw's X, Y and Z, each in its own colour, so a part can be tipped or rolled; J again, or Esc with no drag, goes back to the one ring. With the Turn Tool on, a click on a part sets the pivot there: on the nearest connector, a stud for example, when there is one within 8 LDU of the click, else on the point itself. The rings move to that point and stay there for that selection; they go back to the middle of the parts when you select something else. A selection that is one part joined by a hinge turns about the hinge's own axis, see the next part.

**The Pivot Tool.** Press **N**, or **Pivot** in the tool rail, to move the point a part turns around and do nothing else. The rings go away, and the pivot's dot stands on the selection with three arrows. Click or tap a stud or any other point on a part and the pivot goes there; drag the dot, or an arrow to move it along one direction. A sign at the top of the view says where the pivot is and has **Reset Pivot**. While the tool is on, a drag beside the dot turns the view and never moves a part. **N** again, **V** or **Esc** ends it. With nothing selected, the first click chooses the part. **Reset Pivot** (Shift+J) on a part that never had its pivot moved says that there is nothing to put back.

**Moving the pivot without the tool.** A small dot sits in the middle of the dial. Press on it with the left or the middle button and drag: the dial follows in the grid step shown in the status bar (Stud 20 LDU across and 8 up, Plate 10 and 8, Fine 1), across when you look down on the dial and up and down too when you look from the side, or 1 LDU with **Shift**; the parts stay where they are. Let go and the status bar says where the pivot now is; the pivot stays with the last selected part, in the model and in its file, `.fblk`, `.ldr` or `.mpd`. Esc while dragging puts the dot back. With the Turn Tool or the Pivot Tool on, a middle click on a part also sets the pivot there; with it off, a middle click still centres the view.

**Moving the pivot along one axis.** With the Pivot Tool on (N), or the Turn Tool (J) and no move handles, three short arrows stand at the dot, along X, up and Z in their axis colours. Drag one, with the left or the middle button, and the pivot moves along that axis only, in grid steps ("Pivot 40 LDU along X in steps of 10, to 40, -12, 0"); press **G** while dragging to change the grid step, and the drag snaps to the new step at once. For an exact place, type it in the **Pivot** row of the Details panel: X, Y and Z in LDU, as in the file, Enter to move the pivot there as one undo step.

### The join tool

Press **L**, click **Join** in the tool rail or in the bar over the view, or choose **Join Tool** from the right-click menu, to bring one connector of a part to a connector of another. Point at a part: rings show its connectors, green where nothing joins them yet, grey where something does, and a larger ring on the one nearest the pointer. Click that one; the status bar names it ("Joining the anti-stud of p3"). Now only connectors of other parts that take it are ringed, and pointing at one shows the part, see-through, where the join would put it; in the warning colour when the overlap check would refuse it. Click to join: the part turns as little as it must (its connector's axis brought onto the other's, then squared to the other part) and moves so the two meet. If the part is in the selection, the whole selection moves with it. It is one undo step, "Join". The tool stays on for the next pair; **Esc** picks another connector, Esc again ends the tool, and **V** or any other tool ends it too. While it is on, dragging draws a selection box and never moves a part.

**Choosing the way round.** Most pairs join more than one way: a brick on a stud four ways, a hinge either end round. While the preview shows, **Left** and **Right** go through the ways ("Way 2 of 4") and the click joins the one shown. The first way is the one that cuts into nothing and stays above the ground with the smallest turn, so it is usually right.

**Placing new parts joined.** With the join tool on, pick a part in the parts palette: instead of a ghost under the pointer, the status bar says "Join tool with a new 3005". Point at a connector of a placed part and the new part shows, see-through, joined there by its connector nearest its middle; **Up** and **Down** join it by another of its connectors, **Left** and **Right** choose the way, and a click places it (one undo step). The tool keeps the part, so each click places another. Pressing **L** while you hold a part from the palette does the same with that part. On a 2 x 4 brick, picking a 1 x 1 brick and clicking stud after stud builds a row with no ghost to aim.

To see the rings whenever you point at a part, without the tool, choose **Show Connection Points** (**Shift+L**, Search Commands, the right-click menu over empty space, or the row on the **Building** page of Preferences). It is kept as your setting.

**Typing an angle.** A small box at the foot of the viewport shows the dial's angle (for example "Turn 0° Y") whenever parts are selected, in place from the first paint. With the Turn Tool on (J), click the box, or just type digits: the status bar says "Type an angle in degrees about Y, Enter to turn, Esc to stop." Type a number, with a minus sign for the other way, and press **Enter** to turn the selection by exactly that angle about the ring you last used (the up axis when you have used none). The turn ignores the angle step, is one undo step, and follows the rules below: lifted off the ground, refused into another part with the overlap check on. **Esc**, or a value that is not a number, turns nothing. Without the Turn Tool on, typed digits do nothing. Checked in the window: 30 and -30 degrees turned a plate and a brick, digits without the Turn Tool turned nothing, and `abc` turned nothing.

Two rules hold for every turn, by key, by pointer or from an agent. A turn never leaves a part below the ground: if it would, the whole turned selection is lifted straight up until it rests on the ground (a brick tipped a quarter turn on its side is raised by the difference). And with the overlap check on, a turn that would push a turning part into a part that does not turn is refused, and while you drag a ring the parts stay at the last free angle, drawn in the warning colour, until the pointer comes back to a free one. Snapping never turns a part and a turn never seats one: a turned part stays where the turn puts it.

### Align Hinges

Since 0.40.0, **Alt+L**, or **Align Hinges** under Edit, Tools, closes a linkage. Build the arms on their hinges, pins, clips or ball joints first, wherever they stand. Click a connector at the loose end, then the connector it should meet: every joint between the two turns until they do. Nothing leaves its joint, and the piece with most parts, such as a machine's frame, stays where it is. A see-through copy shows the result before the click, and **Left** and **Right** show the other ways the arms can fold.

It says so when the arms are too short, when nothing between the two can turn, and when the parts already make a closed loop, which cannot turn without coming apart.

### Flexible Parts: hoses, ropes, bands, belts and chains

Since 0.40.0, **Alt+F** or **Flexible Parts** in the tool rail opens a panel that makes parts that bend.

- **Hose**, **Ribbed Hose**, **Flexible Axle**, **String**, **Rope** and **Own Outline** run through points. With two or more parts selected they run from one to the next; else a new one stands in front of the model.
- **Rubber Band**, **Flat Belt** and **Chain or Tread** go round wheels. Select the wheels, pulleys or gears first, in the order the loop goes round them. **Crossed** makes a figure eight.
- **Repeat a Part** puts a part of your choice down again and again along a curve.

**In the view.** While one flexible part is selected, its points show. Drag a point; let an end go over a pin hole, a stud or another connector and it joins there and points the right way. A click on the line adds a point. The chosen point has two square handles that bend the curve. For a loop the marks are the wheels' middles.

**In the panel.** **Tension** pulls a curve straight. **Hang** lets it hang like a rope. **Keep Length** holds a length, so the curve bends more when its ends come together. **Closed** joins its ends. For a point, **By itself** lets the curve find its own way, **Smooth** keeps your handle, **Kink** lets its two sides point apart, and **Twist** turns the shape about itself. A loop has **Slack** and which run **Hangs Down**, and each wheel a **Radius** and **Passes on the Other Side**, for a roller outside the loop.

**Chains and treads** take a link: type its number, or hold it from the palette. FormBlocks works out how the links follow each other from the link's own joints, or from its size when it has none that FormBlocks knows; **Spacing**, **Runs Along** and **Faces Out** correct it. The number of links is always whole and the loop always closes: what is left over hangs as slack. The links are ordinary parts in a submodel, so the parts list counts them, and Unpack turns the chain into ordinary parts.

Everything stays editable in a `.fblk` and an `.mpd`. An `.mpd` or `.ldr` also carries the finished shape, so other LDraw programs show it. The shapes are made by FormBlocks and are not in the parts library, so the parts list names them **Hose, 12 studs long** and so on, without a catalogue number. A flexible part does not follow when the parts it runs to are moved: move its points, or press **Take Other Wheels**.

### Build Tools: rows, grids, rings, stacks, chains and walls

Since 0.16.0, **Shift+B** or **Build tools** in the tool rail opens a panel at the top left of the viewport for building many parts at once. **Repeat Parts...**, **Stack...** and **Chain...** in the right-click menu over a part open it on that tab. Every tool shows each copy it would make as a ghost while you change the numbers. A copy that would cut into a part is drawn in the warning colour, and the line under the fields counts them. **Build** (or Enter in a field) places them all as one undo step and selects them, so you can build again from them. With the overlap check on, a build with a blocked copy is refused unless you tick **Leave out blocked copies**. The panel stays open while you select other parts, and its ghosts follow the selection; Esc or the cross closes it.

- **Repeat** (Array before 0.35.0). **Row**: so many copies, each a step apart, in studs along X and Z and in plates upward. **Grid**: columns and rows, the selection counted, with a step for each. **Ring**: so many items round an axis (Y, X or Z), the selection the first, on a ring of the radius you give, spread over the angle you give (360 spreads them evenly). Each copy is turned with the ring.
- **Stack.** So many copies straight up (or down), each seated on the studs of the one below: bricks stack a brick apart, plates a plate apart.
- **Chain.** Select one part. Its copies are joined one after another by a pair of its own connectors, each sitting on the one before exactly as the first sits on your part. **Joined by** lists the pairs, farthest apart first (Automatic takes that one). A stud and an anti-stud make a staircase; two hinge halves make a hinge chain, and **Bend** turns each link about its joint so the chain curls. **Way round** tries the other ways the pair can join.
- **Wall.** A wall of one brick (the part you last picked, or type one), so many studs long and layers high, from a start point on the ground. The pattern **Staggered** shifts every other layer half a brick, so the joints never line up and the wall holds together. Those layers come out half a brick short at each end. **Stacked** puts the bricks straight above each other.
- **Check.** Counts the groups of parts that hold together and the joins between them, and names the floating parts: those not joined to the rest that do not stand on the ground. **Select floating parts** selects them so you can join or delete them.

### Copying, deleting and undoing

- **Ctrl+D** holds copies of the selection under the pointer: a click or Space drops them (and they become the selection), Esc stops. Another set waits under the pointer after each drop until you press Esc.
- **Ctrl+Shift+D**, or **Duplicate in Place** in the right-click menu (since 0.14.0), copies the selection exactly where it stands, on top of the originals, and selects the copies. Then put them where they belong: drag them, nudge them with the arrow keys, type a place in Details, or press **L** and join one of their connection points to another part with the join tool. This works with the overlap check on. A copy may move off its original a step at a time even while the two still overlap, but it is stopped from moving into any other part, and from moving back onto the original once it is clear.
- **Ctrl+C**, **Ctrl+X** and **Ctrl+V** copy, cut and paste. A copy puts the selection on the clipboard as LDraw part lines, text that other LDraw programs paste too, and the status bar says "Copied 1 part to the clipboard."; if the page may not use the system clipboard it says so and Ctrl+V still pastes inside this window. Paste holds the parts under the pointer, seated like a drag of copies, and a click or Space drops them in the step shown. Lines that are not part lines give "The clipboard holds no LDraw part lines to paste." Cut is a copy followed by removing the parts. Seen in the window: a brick copied and pasted, held under the pointer on its studs; cut, pasting into another program and the "no part lines" refusal were not tried.
- **Mirror Copy** (the Edit and right-click menus) copies the selection as in a mirror, with Left parts swapped for their Right counterparts. **Mirror Copy Front to Back** in the Edit menu does it the other way.
- **Delete** or **Backspace** removes the selection.
- **Ctrl+Z** undoes the last change, **Ctrl+Shift+Z** or **Ctrl+Y** redoes it. While a part is held, Ctrl+Z lets go of it instead. The Undo button's tooltip names the change it would undo ("Undo Place 3001.dat").

### Hiding

**H** hides the selected parts, **Shift+H** shows every hidden part again, and **Alt+H** hides everything except the selection so you can work on one area. Hiding changes only what is drawn: hidden parts stay in the model and in the parts list, and cannot be picked in the view. While anything is hidden a **Show all (n)** button sits at the viewport's top right. Each row of the model tree has an eye that hides or shows that part.

**The hide tool.** Press **K** (or choose **Hide** in the tool rail, **Hide Tool** in Search Commands, the Edit menu or the viewport's right-click menu) and a sign at the top of the viewport says "Hide tool: click or box parts to hide them · Esc stops". Click a part to hide it, or drag a box on the view to hide every part the box touches, in either direction; nothing needs selecting first. While the tool is on a drag never moves a part. Press **K** again, **V** or **Esc** to stop; starting the stamp, brush, sampler or pivot tool stops it too. Each hide is one change that Ctrl+Z takes back, and **Show all (n)** at the viewport's top right counts every hidden part of the whole model and brings them all back. A project file (`.fblk`) keeps which parts are hidden; an exported `.ldr` or `.mpd` does not. On the sample car, a box over the roof and body hid 39 parts and the button read "Show all (40)" with the one part hidden earlier.

**Freezing parts.** Since 0.38.0, **U** (or **Freeze Selection** in the Edit menu and the right-click menu) freezes the selected parts. A frozen part stays in view in an icy colour, but a click or a box goes past it, so you can pick out what stands behind or in front of it without choosing it by mistake. Other parts still stand on it and join it. **Shift+U**, or the **Unfreeze All (n)** button at the top right of the view, lets every frozen part be chosen again; to let go of one, right click it and choose **Unfreeze This Part**, or press the snowflake in its row of the model tree. Freezing is a change that Ctrl+Z takes back. A project file (`.fblk`) keeps which parts are frozen; pictures and an exported `.ldr` or `.mpd` show them as they are.

### The right-click menu

Click the right button on the viewport without dragging (a right drag still orbits) and a menu opens beside the pointer. Over a part it first selects that part, unless it is already in the selection, then offers **Copy**, **Cut**, **Paste Here**, **Duplicate**, **Duplicate in Place**, **Mirror Copy**, **Delete**, **Hide**, **Hide Others**, **Freeze Selection**, **Select Attached**, **Select Same Part and Colour**, **Take Its Colour**, the **Turn Tool**, **Reset Pivot**, the **Join Tool**, **Repeat Parts...**, **Stack...**, **Chain...** and **Details** (which opens the Details panel), each with its key; a use of a submodel adds **Edit Submodel**. Over empty space it offers **Paste Here**, **Show All** with the number hidden, **Select All**, **Fit**, the **Corner View** and the six preset views (Front, Back, Left, Right, Top, Bottom), the **Hide Tool**, **Show Connection Points** (marked when on), and **Leave Submodel** while you are inside one.
The menu key or **Shift+F10** opens it from the keyboard, for the selection or for the view; the arrow keys, Home and End move through it and Enter chooses. Esc, a click elsewhere, the wheel or a camera move closes it, and it always fits inside the window. Hidden parts are passed through, so a right click over one answers for what is behind it. While a part is held, a right click lets go of it instead. Opened on a part and on empty space of the sample car, both menus held the items above.

## Selecting

The selection is what the keys act on. The status bar counts it ("3 parts selected in 2 colours") and **Details** describes it.

- **Click** a part in the viewport to select it alone; click empty space or the ground to clear the selection.
- **Shift+click** adds a part. **Ctrl+click** adds it if it is not selected and removes it if it is.
- **Drag from empty space** to draw a box. Dragged **left to right** it selects the parts that are wholly inside it; dragged **right to left** it selects every part it touches. Hold Shift or Ctrl to add to the selection instead of replacing it.
- **Ctrl+A** selects every visible part of the submodel being edited, **Ctrl+I** inverts the selection, and **Esc** steps back: it lets go of a held part first, then clears the selection, then leaves a submodel.
- A click on a row of the **Model** tab or of the **Parts list** tab selects the part or parts it stands for, and selecting in the viewport scrolls the lists to the row. A click on a row of the **Steps** tab shows that step.
- **Shift+F** moves the camera so the selection fills the view; **F** does the same for every visible part.

The selection belongs to the engine like the rest of the model, so it is still there if you reload the page.

### Selecting by kind, and the tools

- The **Select** menu selects by what parts are: **Same Colour** (every visible part in the colours of the selection), **Same Part**, **Same Part and Colour**, and **Attached**, which adds every part joined to the selection through seated connectors, however far the chain goes. The same four are commands in Search Commands, and an agent can ask each to add to the selection instead of replacing it.
- **Q** changes what a click selects: one part, same colour, same part, same part and colour, or attached. Holding **Select** in the tool rail opens the same list. The status bar says "A click selects: same colour." and a plain click then selects that kind from the part you click; Shift adds.
- **B**, **Paint**, recolours each part you click with the current colour; dragging across parts recolours every part the stroke crosses, as one undo step. **I**, **Pick colour**, makes the colour of the next part you click the current colour, selects nothing and ends. **C**, the stamp, holds copies of the selection under the pointer, or with nothing selected of the next part you click, and each click drops another set. **V**, the select tool, or Esc, ends each of them. A line at the top of the view says what each is waiting for ("Click a part to take its colour, Esc to stop.").
- **M** shows move handles on the selection: three arrows along X, up and Z, three small squares between them, and the pivot dial's three rings. Dragging an arrow moves the selection along it in grid steps ("Moving 1 part 20 LDU along X: let go to put down, Esc to put back."); dragging a square moves it in that square's plane, along two axes at once ("Moving 1 part 40 LDU along X and 20 LDU along Z: ..."); dragging a ring turns it about that axis by the angle step. A drop is one undo step and Esc puts everything back. A square seen edge on cannot be taken; turn the view a little. M again hides them. Preferences, **Touch and handles** makes the arrows, squares and rings larger or smaller, from 50 to 250% (since 0.30.0).
- **P** switches the view between perspective, where far parts look smaller, and orthographic, where every part keeps its size; **Ctrl+=** and **Ctrl+-** zoom towards and away from the centre of the view. The view is only a view: no switch changes the model. P and the orthographic notice were tried.
- A part dragged from the palette into the viewport is placed where you let go, seated like a click.
- A double click on empty space inside a submodel leaves it, as **Leave Submodel** in Search Commands and Esc with nothing selected do.

### Display: styles, background, highlight and lighting

The round half-filled button above the view menu button (or **D**) opens the **Display** panel:

- **Style**: **Edges** (shaded with edge lines, the usual look), **Shaded** (no edge lines), **Flat** (even light, like printed instructions), **Wireframe** (only the edges, each in its part's colour) and **See-through** (every part partly transparent, to see what is inside or behind). **W** switches Wireframe on and off, **X** See-through, and **E** the edge lines.
- **Background**: the theme's own, **White**, **Solid** (the colour below) or **Gradient** (that colour fading down to near black). Choosing a colour switches to Solid.
- **Selection**: **Tint** washes selected parts in the accent colour, **Outline** draws only their edges in it, and **Off** marks nothing (and nothing lights up under the pointer). With the edges off, Outline falls back to Tint so a selection never disappears.
- **Lighting**: **Studio**, **Bright** or **Dramatic**.
- **Ground**: the **Grid** and the **Axes** lines, each on or off.
- **Line thickness** (since 0.40.0): from 100% to 800%, for large models and large screens. Saved pictures follow it.
- **Surfaces**: **Smooth**, on unless you switch it off (since 0.14.0). Curved surfaces such as studs, round bricks, cones, arches and curved slopes are shaded smoothly instead of showing their flat facets. Corners stay sharp where the part has an edge line, or where it bends more than 60 degrees. Switch it off to see every facet flat. **Smooth Shading** in Search Commands does the same, and the part pictures in the palette follow it. **Realistic** (since 0.26.0; also **Realistic Viewport** in the View menu) adds soft contact shadows, studio light, a shadow on the ground, and plastic, transparent, chrome, metallic, pearl and rubber surfaces. It is off at first, because building is quicker without it.

**Reset display** puts everything back. Your choice is kept for the next start and is the same for every model; pictures you save follow the style, the highlight and the lighting. The cross at the top right closes the panel, as Esc does.

**More settings** at the foot of the panel (or **3D Space Settings** in the View menu) opens Preferences at its **3D space** page, since 0.22.0. It has every choice of the panel and more:

- **Background colour** and **Gradient bottom**: the gradient's lower colour, Auto (a darker shade of the top) or your own.
- **Edge lines**: each part's own edge colour, or **Black**, **Grey** or **White** for every edge.
- **Light strength**: from 50% to 200% of the lighting chosen.
- **Grid colour** (the theme's or your own), **Grid strength** (how strongly the lines are drawn) and **Stronger lines every** 4, 8, 10, 16, 32 or 48 studs; 16, 32 and 48 match the baseplate sizes.
- **Solid ground**: fills the ground under the grid with a colour that fades into the background. Parts below the ground stay in view.
- **View cube**: shows or hides the cube at the top right.
- **Projection** and **Field of view**: the open model's camera, perspective or orthographic, and how wide it sees, from 10 to 100 degrees.
- **Realistic viewport** and **Realistic quality** (low, medium or high), and the size and samples **Render Image** starts with.

Sliders change the view as you drag and keep the value when you let go. **Reset this page** puts the whole display back.

### A camera for each step

Turn the view the way a step is best seen and press **Shift+C** (**Keep This View for the Step**): from then on, showing that step, with the step strip, the Steps tab or the keys, slides the camera there. **Forget the View of the Step** in the View menu takes it away. Step cameras are saved with the model, in `.fblk`, `.ldr` and `.mpd` files, so a booklet made from the model uses them too.

### Showing a submodel alone

While you edit a submodel in place, **Shift+O** (**Show Submodel Alone**) hides the faded rest of the model so you see only the submodel (every use of it), and fits the view to it. Leaving the submodel shows everything again.

### The view cube and several views

The small cube at the top right of the viewport turns as the camera turns, with its faces named. Click the middle of a face to look straight at it, an edge to look along that edge, or a corner to look down at that corner; the camera slides there and fits the model.

Four buttons left of the view menu button choose how many views the viewport shows: **Single View** (Alt+7), **Quad View** (Alt+8), **Two Views, One Above** (Alt+9) and **Two Views, Side by Side**. The first view is yours as you left it; the others look flat from Top, Front and Right (Top alone in a split) and keep the model framed. The view you work in has a thin accent outline. Click another view to work in it; from then on it keeps its own camera. Each view has its own cube. Changing the layout keeps the first view's camera, so going back to Single View shows the first view. The window remembers the layout for the next start.

### The view menu and cameras

A small button at the bottom right of the viewport opens the **view menu**. It lists, in this order: the **Corner View** and the six preset views (Front, Back, Left, Right, Top, Bottom) with their Alt keys; **Fit** and **Fit Selection**; **Perspective** and **Orthographic**, the one in use ticked; the four choices of how many views, the one in use ticked; your cameras; **Add camera from this view**, **Rename a camera...** and **Delete a camera...**; and **Snapping**, **Overlap check** and **Fade earlier steps**, each ticked when on. Open it with a click, or with Enter or Space on its button; the arrow keys move through it, Enter chooses and Esc closes it. Nothing else in the window moves when it opens.

**Add camera from this view** keeps the view as it is (its place, the point it looks at, which way is up, the field of view and the projection) under a name, "Camera 1", "Camera 2" and so on. Before 0.33.0 these were called saved views; views you saved then are here as cameras. Choosing one slides the view to it. Rename and Delete ask which one in a small form. A name is 1 to 80 characters and two cameras never share one, whatever their capitals; a model keeps at most 100. Cameras belong to the model and are written into `.fblk`, `.ldr` and `.mpd` files. Adding, renaming or deleting one is a change you can undo and marks the model unsaved; going to one only moves the view and is never an undo step. The **Scene** workspace has more for them, see [Lights and cameras](#lights-and-cameras).

The camera itself is kept too: the engine remembers where it was, so reloading the page leaves the view as you left it, and a `.fblk` file reopens looking from where it was saved. The same camera is reached from the command line and by agents, `camera.get` to read it and `camera.set`, `camera.view`, `camera.fit`, `camera.orbit`, `camera.pan`, `camera.zoom` and `camera.projection` to move it, and `views.save`, `views.list`, `views.goto`, `views.rename`, `views.move` and `views.delete` for saved views; `./formblocks cli commands camera` lists them. Moving the camera never asks the person's leave, but saving a view from outside the window does.

## Submodels

A submodel is a group of parts that you build once and use as many times as you like, such as a wall or a wheel. Every use shows the same contents, so a change inside it shows in all its uses. In an LDraw file a submodel is one more `0 FILE` section.

### Making one

Select the parts, press **Ctrl+G** (**Group** in the bar over the view, or **Group as Submodel** in the Model menu) and type a name (the name is required and `.ldr` is added for you). The selected parts are replaced, in the same place, by one **use** of the new submodel, which becomes the selection.

The tree shows it with the word `submodel`, and the **Submodels** list under the tree names each submodel with the number of uses. **Ungroup Submodel** (**Ctrl+Shift+G**) puts a selected use's parts back into the model at the same places, and **Make Independent** copies a submodel for one use so it can be changed alone. Each row of the model tree also has a menu with actions for it: group, rename (Enter keeps the new name, Esc puts the old one back, and every use is renamed), make independent, ungroup, hide or show, and delete, which asks first when the submodel is still used and is one change that Undo puts back.

### Editing a submodel in place

Double-click a use in the viewport, or select it and press **Enter** (or choose **Edit Submodel** in the command palette). The rest of the model stays drawn but faded and cannot be picked, a path at the viewport's top left reads "Main model › Base", the tree and the Steps tab show only that submodel, and the step strip shows the submodel's own steps. Click "Main model" in the path to go back, or press **Esc** with nothing selected.

New parts, steps, hiding and the Parts tab's "This submodel" scope all act on the submodel being edited. A use of a submodel has no studs of its own to seat by, so it moves with the arrow keys or the Details fields, or by pressing on one of the other selected parts.

## Steps

A model is built in **steps**, as in a set's instruction booklet. Every submodel has its own steps, numbered from 1. A new model has one empty step.

### Walking through the steps

The step strip under the viewport shows "Step 2 of 3" and a chip for each step; the chip of a step later than the one shown has a dashed outline. Use the first, previous, next and last buttons, click a chip, or press **Home**, **,** (comma), **.** (full stop) and **End** when the cursor is not in a text field. A mouse with back and forward buttons walks the steps with them: back shows the previous step and forward the next, with the pointer anywhere in the window.

Showing step k draws the parts of steps 1 to k and hides every later part. The parts added in step k are drawn as they are and **the parts of earlier steps are drawn faded**, so the new parts stand out; once you have walked to a step this also holds at the last step, where the whole model is shown with the earlier steps faded. A model you have just opened is drawn plainly, with nothing faded, until you move to another step. The button at the right of the strip (**Dim Earlier Steps**, also in the command palette) turns the fading off, and then every part is drawn plainly. The model tree and the Parts tab still list the parts of later steps, which you can select, but they are not drawn until their step is shown. A model you open starts at its last step, so you see all of it.

### Building in steps

- New parts go into the step that is shown.
- **Ctrl+Enter** (or the **New Step** button) adds an empty step after the one shown and shows it.
- **Shift+,** and **Shift+.** move the selected parts one step back or on. Past the last step, moving on starts a new step.
- The **Steps** tab lists the steps of the submodel being edited, each with the number of parts. Click a row to show that step, double-click to name it (Enter keeps the name, Esc drops it), open the row with the arrow at its left to see its parts, use the eye on a row to hide or show every part of that step, and use the row's delete button to delete the step; its parts move into the next one. The filter box narrows the rows to parts whose name, number or colour matches. The arrow keys move through the list; **F2** names the highlighted step and **Delete** deletes it.
- **Putting steps in order.** Drag a step's row to move the whole step, or highlight it and press **Alt+Up** or **Alt+Down**; drag a part's row onto another step, or use the same keys on a part, to move that part there. **Ctrl+Shift+Enter** moves the selected parts into a new step after the one shown. The engine commands are `step.reorder` and `step.move_to_new`.
- **With a finger** (since 0.40.0). On a touch screen the tab has four more buttons: two arrows move the chosen step or part up and down, the plus makes each part or step you tap join the selection, and the minus makes it leave. Tap the plus or minus again to stop.
- Step names are saved in the file, as a line of FormBlocks' own that other LDraw programs ignore.

## The parts list and its CSV

The **Parts list** tab in the right column (called Parts before 0.31.0) is the shopping list: every part and colour the model needs, with how many of each.

Each row shows a small picture of the part in its colour, the description and number, the colour (swatch, name and LDraw number) and the count. The foot says what is counted and the total, for example "Whole model · 5 parts in 4 rows". At the top are a filter box (name, number or colour), two buttons, a menu that chooses **which parts to count**, and a button that chooses how submodels count.

- **Whole model** counts everything. **This submodel** counts only the submodel being edited. **Up to this step** counts the step shown and the steps before it. **This step only** counts the step shown alone.
- A submodel's parts count once for each use, so the list is what you would need to build the whole model. The button at the right of the menu switches to **Count each submodel as one row**, where a submodel is a row of its own.
- Click a column heading (**Number**, **Description**, **Colour**, **Count**) to sort by it, and again to turn the order round.
- Clicking a row selects the placements it counts, when they are in the submodel being edited; otherwise the tab says to enter the submodel or choose **This submodel**. A row whose parts are all hidden says to show them first.
- Parts the library does not have are listed first and marked **Not in this library**, with the number the file gives them; the foot counts them. A part whose number moved in the library is counted under the number it moved to.
- Hidden parts are counted like any other.

### Copy and save

The first button, **Copy as text**, puts the list on the clipboard as tab separated text with a header row, ready to paste into a spreadsheet. The second, **Save as CSV**, asks for the full path of the file (a path ending in `.tsv` writes tab separated text instead), writes it, and says "Saved the parts list as parts.csv." in the status bar. The same two actions are in the Model menu, and Save Parts List as CSV is in **Share**.

The CSV has a header row and then one row for each part and colour, with five columns and nothing else:

```
Part,Description,Colour,Colour name,Count
3001,Brick 2 x 4,1,Blue,1
3001,Brick 2 x 4,2,Green,1
3001,Brick 2 x 4,4,Red,2
3022,Plate 2 x 2,14,Yellow,1
```

The **Part** and **Colour** columns are LDraw part and colour numbers, the numbers every LDraw program uses; there are no shop numbers yet. The file is UTF-8 with a byte order mark so spreadsheet programs read the characters correctly, and its lines end in CR LF. A cell that starts with `=`, `+`, `-` or `@` is written after an apostrophe so a spreadsheet reads it as text and never as a formula. The save uses whatever the tab is set to count, so choose **Whole model** first if you want the whole list. The file and **Copy as text** follow the order the table shows, the engine deciding it once for all three: the column you sorted by and its direction, colours ordered by their name (Black before Blue, not by number), rows that tie by part number and then colour number, and parts the library lacks first.

## The Info tab

The **Info** tab, the fourth tab of the right column after Parts list, is the model's own information: what the model is called, who made it and how big it is. It is about the model, not the app; **About FormBlocks** in the Help group of the menu is about the app. The tab has four groups, and every value has its place from the start, so a value arriving or changing moves nothing else.

- **Model**: **Name**, **Description**, **Author** and **Licence**, which you can change in place. The name is the main model's `Name:` line (renaming it renames every use of it too); the description is the title line an LDraw file starts with; the licence is chosen from a list (None, CC BY 4.0, CC BY-SA 4.0, CC BY-NC 4.0, CC BY-NC-SA 4.0, CC BY-ND 4.0, CC BY-NC-ND 4.0 and CC0 1.0). Press Enter or leave the field to set it, Esc to put the old value back. Each change is one undo step ("Change model information"), so Ctrl+Z takes it back. The licence line describes your model only; the parts keep their own.
- **Counts**: **Placements** (as written in the file), **Parts in all** (counting through every use of a submodel), **Different parts**, **Colours**, **Parts list rows** (a part in a colour is one row), **Submodels**, **Steps** (of the main model), **Not in library** and **Overlaps** (pairs, counted as the overlap check counts them, so nested pairs are not in it). The library's sample car reads 61 placements, 26 different parts, 7 colours, 32 parts list rows, 8 steps and 0 overlaps.
- **Size**: **Across**, **Deep** and **High** in studs, in studs and bricks or plates, and in millimetres (an LDU is 0.4 mm). The sample car is 4.5 studs (36 mm) across, 10.8 studs (86.4 mm) deep and 5.17 bricks, 15.5 plates or 49.6 mm high.
- **File**: the **Path** the model was opened from or saved to, its **Format**, the library update it was last saved with ("Not recorded in the file" for an LDraw file that did not come from FormBlocks), and the library update now in use. When the file's name and the model inside it differ, a line under the file says so ("Saved as littlecar.fblk · named untitled.ldr inside"); nothing is renamed unless you change **Name** above, so a model saved under a new file name keeps its old inside name until you do.

Under the groups, **Not in this library** names each part number the library lacks and how many the model needs of it, or says "Every part is in the library." A model of one 2 x 4 brick and two copies of an unknown `99999x.dat` listed "99999x · 2 needed".

The same values come from `model.info` and are changed with `model.set_info` and `submodel.rename`, so an agent reads and edits what the tab shows. The values are counted by the engine and the tab only shows them.

Under the groups, **Plan** shows the model's building plan when it has one: the title, the goal, who builds it, the size, the sections and sub-assemblies and the step outline, and whether you agreed to it.

## Planning a model and gathering its parts

An agent asked to build something for you starts by asking you a few questions and writing down what you agreed as the model's **plan** (`plan.set`): what it is and for whom, its size, its colours, its sections in building order, the groups built on the side and a step outline. You see it on the Info tab and the agent asks you before marking it agreed. It then builds against the plan, and stops to ask when the build shows the plan was wrong.

The model can also keep a **parts bin**: the parts and colours gathered for it, with counts, as you would sort the bricks for a model out of the box. `bin.add` gathers a part, `bin.fill` makes the bin exactly what a finished model uses, and `bin.list` says for each how many were gathered, how many the model already uses and how many are left, and which parts are short. The palette's **This build** tab shows only the bin's parts, and a manual made by an agent opens with a page of them to gather. The plan and the bin are kept only in `.fblk` files; an `.ldr` or `.mpd` keeps the model alone. Changing either is one undo step, and an outside agent asks you first.

## Export and Send to FormShot

**Export Model** (in **Share** and the File menu, or Ctrl+E) writes the whole model for other 3D programs. Since 0.40.0 it asks first for the kind of file, the **Size** and, for `.obj`, **Quads**, and keeps your answer. **Scene** makes a brick 20 units wide, which most 3D programs work with well; **Real** is the true size, in metres, or in millimetres for `.stl`. `.glb` and `.obj` start with Scene and `.stl` with Real, so a print comes out at its true size. The kinds are:

- `.glb` for most 3D programs and renderers: submodels stay grouped, every LDraw colour is a material with its transparency and finish, your cameras and the views of the steps come along as cameras, and the model's lights that are on as lights.
- `.obj` with a `.mtl` of the same name beside it. Curved faces carry smoothing groups, so they can be bevelled and look round, and with **Quads** on, two triangles of a flat face are written as one quad.
- `.stl` for 3D printing: one mesh with Z up. Colours are not kept.

Since 0.41.0 a part made of a material has it in the file: a `.glb` carries its picture and relief once the material was shown sharp on this computer, and its average colour where not; an `.obj` always has the average colour. Floors and environments stay in FormBlocks.

Hidden parts are left out, and so are parts not in your library (the message says how many).

**Send to FormShot** (in **Share** and the File menu, or Ctrl+Shift+E) exports the model as a `.glb` into the Form apps' shared hand-off folder (`Formsculpt/GoF` in your home folder), writes it into that folder's list for FormShot, and starts FormShot with it, so one press takes the model into the renderer. If FormShot is not found, the file waits in the folder and FormShot offers it when it starts. **Keep FormShot in Sync** (Search Commands) sends the model again a moment after every change until you turn it off; with FormShot's Hand-offs set to always allow FormBlocks, the render follows your building.

## Save Picture

**Save Picture** writes a PNG picture of the viewport. Open it from **Share**, from the **File** menu, or with **Ctrl+Shift+P**. The panel asks:

- **Size**: **View** (the viewport's own size in pixels, shown in the two boxes), **2x** or **4x** that size, or **Typed**, where you give the width and height. Each side may be 16 to 8192 pixels; anything else is refused before anything is drawn.
- **Background**: **Scene** (the window's own background), **White** or **Transparent**.
- **Ground**: whether the ground grid and axes are drawn.
- **Steps**: the step shown ("Step 2 of 3") or **Whole model**.
- **File**: the full path of the PNG file to write, ending in `.png`. For a model that has been saved the box starts with the model's own file name and `.png` in the same folder (`littlecar.fblk` offers `littlecar.png`); for a model that was never saved, type a path.

**Save** draws the picture and writes it; the status bar says "Saved whole.png". **Copy** puts the picture on the clipboard instead, where the window is allowed to do that. The picture is what the viewport shows, from the same camera, with the same colours and edge lines, but without selection outlines, ghosts or buttons. A step picture draws the parts of earlier steps faded, as the viewport does while you walk through the steps. Saving a picture changes nothing in the model and is not an undo step.

**Each Step** writes one picture for every step of the submodel being edited, into the folder of the file you named, numbered after it: with `/home/you/car.png` you get `car-01.png`, `car-02.png`, `car-03.png` for a model of three steps. Picture *n* shows the steps up to *n*, which is what an instruction booklet needs.

The window draws the picture off screen in tiles, so a large size works, but it takes the time a large picture takes; the panel says "Drawing 872 by 794 pixels." and, for each step, "Drawing step 2 of 3." while it works.

A picture is always drawn by the open window. A command line or an agent program that asks for a picture (`./formblocks cli run picture.save path=/home/you/car.png`) is refused when no window is open ("No FormBlocks window is open, and the engine cannot draw by itself"), and when a window is open it draws the picture for them.

### Render Image

**Render Image...** in **Share** and the File menu (since 0.26.0) makes a finished picture by following the light as it bounces between the parts. Give the size, the samples per pixel (more is smoother and slower), the background and whether the ground shows a shadow. It works in the background with its progress and **Cancel**, and further pictures wait their turn. See-through parts and the light of glowing parts can still look grainy at 256 samples.

## Lights and cameras

The **Scene** workspace (Ctrl+2, since 0.33.0) lights the model and keeps the best views of it. Your parts do not change.

**Ready-made lighting.** One press on a card lights the model, whatever its size: **Built-in**, **Three point**, **Soft studio**, **Window light**, **Sunset**, **Top light**, **Night** and **Stage**. It replaces the lights you have, as one change that Ctrl+Z takes back.

**Lights of your own.** **Bulb** shines every way, **Spot** makes a cone, and **Sun** is even light from one side. A new light stands above and in front of the model, aimed at its middle. It shows in the 3D view as a round mark in its own colour: drag the mark or its arrows, and drag its target onto the part to light. Esc during a drag puts it back. The panel at the right sets **Brightness** (50 lights a white surface fully), **Colour** (seven swatches or any colour), **Cone width**, **Softness** and **Shadow**. Under **Where it stands** a round pad shows the model from above: drag the dot round it, and set **Height** and **Distance**. **Aim at selected part** points the light at what you selected, and **Exact place** takes numbers. The eye in the list turns a light on and off. A model holds up to 32 lights.

**A beam in the air.** A spot has **Beam in the air** (since 0.40.0), from 0 to 100%: it shows the light's cone, as in mist. In the 3D view the cone passes through parts; in **Render Image** parts throw shadows through it.

**Shadows.** At most four lights cast a shadow in the view at once, in the order of the list, and a bulb counts as two; on a touch screen it is two. A light that has to do without says so in its panel. **Render Image** has no such limit.

**Cameras.** Turn the view and press **Add camera** to keep it. A small picture of each camera stands along the bottom; press one to look through it, and **Done** to go back. While you look through it the camera is held still; turn on **Camera follows the view** to move it with the view, or press **Set to this view** at any other time. Each camera has a **Lens** (**Wide**, **Normal**, **Close-up** or millimetres), a **Picture shape** (**Free**, **Wide 16:9**, **Classic 4:3**, **Square 1:1**, **Page**, **Tall 9:16**) with a frame over the view that shows what will be in the picture, a **Depth** (**Natural** or **Flat**), **Tilt sideways**, and a **Background blur** with **Sharp on selected part**, which shows in Render Image only.

**Environments** (since 0.41.0). With no light or camera chosen, **Environment** at the right holds 16 photographed places: studios, nature, sunsets, a night, a room and a city square. Press one, and its light falls on the model from all round, with its own sun and shadows, and it stands behind the model. **Turn it** moves the sun round, **Brightness** makes it stronger or weaker, and **Show it behind the model** can be switched off to keep only the light. It takes the place of the built-in light; your own lights stay on. Since 0.42.0 the photos are 8,192 by 4,096 pixels, so the place behind the model is sharp (half as wide on a phone or tablet). They are by Poly Haven's photographers, who gave them free for any use. The most of them shows in **Realistic** and in **Render Image**; the usual style takes its colours and the direction of the sun.

**The floor** (since 0.41.0). **Floor** lays one under the model: **One colour**, **Checkered** with two colours and a size, or a **Material** from the 3,000. **Shine** makes a coloured or checkered floor glossy. From about 50% on it mirrors the model, blurred at first and clear towards 100%, in the 3D view (since 0.42.0) and in **Render Image** alike. The floor fades out in the distance. It is in Save Picture when the background is the scene's, and in Render Image when the ground is on as well. A white or see-through picture has only the shadow.

**The scene.** With no light or camera chosen, the panel also has the **Built-in light** on or off, **Light all around**, **Overall brightness**, **Shadows** (**Off**, **Low**, **Medium**, **High**) and a **Background** (**As in Display**, **Studio**, **Sky**, **Dark**, **White**, **Environment**), then how parts are drawn, as in the Display panel. **Show lights and cameras in Build** shows their marks while you build.

Save Picture and Render Image take the camera you look through, in its shape. Lights and scene settings light the view, pictures, videos and Render Image alike; the Flat style and building manuals keep their even light. All of it is saved in `.fblk`, `.ldr` and `.mpd`, and a model without lights is drawn as it always was.

## Building manuals

The **Manual** workspace (Ctrl+4, Ctrl+Shift+M, the button on the step strip, or **Make Building Manual...** in Share, since 0.34.0) shows the finished manual of the submodel you are editing as soon as you open it, page by page as it will print: a cover, the steps with their new parts outlined and counted in a box, the finished model and a parts list. Everything you change is one undo step, and the look is kept in the model file.

**Pages.** The small pages at the left, the arrows at the foot, Page Up, Page Down, Home and End go through them. The wheel with Ctrl, **+** and **-** zoom, and **0** fits the page.

**Styles.** **Instruction** (the first one), Classic Booklet, Blueprint, Minimal, Playful, Technical Sheet, Night, Editorial, Retro Print, Widescreen, Pocket (A5), Overview Sheet (four steps a page), High Contrast and Ink Saver, each shown with your own model. **Save as My Style...** keeps the look you made for every model.

**Move and size.** Click the picture, the parts box, the step number, a sub-assembly, a detail, a note, the page number or the title, and drag it, or drag a corner to size it. It holds to nine places with guide lines; with Ctrl or Alt held it stands anywhere. **Every step** or **This step** above the page says where the change counts, and **Reset** puts it back as the style has it. From the keyboard: Tab chooses, the arrows move (with Shift further), + and - size, Delete removes a detail or note or hides the parts box on that step, and Esc lets go.

**The view.** Corner, Back corner, Front, Back, Left, Right, Top, each step's own view, or the view as shown; a small cube turns it to any angle. Front, back and side views look a little from above so that studs and depth show; **Straight on** gives the flat view. A single step can have its own view: click its picture, choose **This step** and pick one.

**Details and notes.** **Add Detail**, then a click on the model, shows that spot larger beside the picture, round or square, with a line to its place. **Add Note** puts a few words with an arrow there. **Show small parts larger** adds details by itself where a new part is small on the page. An automatic detail becomes yours when you change it.

**Parts and arrows by hand** (since 0.40.0). Choose a step's picture and press **Parts**. Click a part on the page to pick it, with Shift for more, and drag it: it moves on the page and not in the model, and holds to the model's own directions unless you hold Alt. **Outline** draws a line round it in a colour of your choice, **Hide** leaves it out, **Show Only** leaves all the others out, and **Put Back** undoes the move. This works on the pages of a submodel too, for a small exploded view. **Add Arrow** draws an arrow where you drag, and **Edit Arrows** makes the step's automatic arrows your own, so each can be moved or removed.

Each step's view has its own turn and tilt, **Steps on this page** puts 1 to 6 steps on the page you see, and **Edge lines** sets how thick the lines in the pictures are, in points.

**The other groups** at the right set the picture (scale, how much of the page it fills, flat or shaded, **Materials on Parts** since 0.42.0, perspective, fading of earlier steps), the parts box (pictures or names, place, sizes, columns, part numbers), the step number, the outline of new parts with a pale halo that shows on parts of the same colour, insertion arrows, the page (shape, steps a page, margins, corners, page number), the cover and title, and colours and lettering. A group that differs from the style says **Changed** and has a **Reset**.

**Steps of the manual only.** The **Steps** tab beside **Pages** switches between **Automatic** (the model's own steps) and **By hand** (since 0.26.0). By hand, drag parts onto another step, move steps up and down, start a **New page**, set **Steps a page**, leave out a **Parts box**, pull chosen parts out along a direction with an arrow, and give a submodel pages of its own before the step it goes into. The model's own steps never change, and **Start Again** returns to them.

**Saving.** Each way writes a folder named after the manual, shows its progress and can be stopped.

- **PDF**, when FormDesign is found; otherwise **Print or PDF...** opens the print window with the same pages, where Save as PDF is one of the printers.
- **Web page** writes `manual.html`, which any browser shows and prints one page to a sheet, with its pictures beside it.
- **Open in FormDesign** makes `manual.fdes` and opens it there, with real text, named styles and layers, so you can change anything. FormDesign asks first whether FormBlocks may open it.

Under **More choices** are the **Folder** (in a browser; the desktop app asks), a **Build video** shown at the top of `manual.html` and left out when you print, which needs ffmpeg, and **All styles**, each in its own folder.

**FormDesign** is found by itself when it is installed or open. If it is not, press **Find**, or give the app, its folder or its program in Preferences, **Building**, **FormDesign**. A `manual.fdes` or `manual.pdf` you changed yourself is never written over: the new one is `manual-2`, and so on.

## Play Build

Since 0.18.0, **Shift+P**, or **Play Build** in the **View** menu and on the step strip, plays your model's build as an animation: every part arrives in building order, step by step, without changing the model. A bar above the step strip lets you pick the animation, pause, start again, drag the scrubber to any moment, change the **Speed** (0.25 to 4 times), and loop. Since 0.31.0 **Length** says how long the building takes (**Auto**, or 5 to 120 seconds) and **Hold** how long the finished model stays at the end (0 to 5 seconds, 2 at first, the same at any speed). **Esc** or the cross closes it and the view is as it was; changing the model closes it too.

The 15 animations are Rain Down, Step by Step, Exploded View, Macro Assembly (the camera follows each part in close), Manual Flipbook (each step appears at once, like turning the manual's pages), Layer Sweep, Spiral In, Grow, Scatter and Gather, Wireframe to Solid, Orbit Cinematic (the camera turns once round the model), Colour Sort, Rewind (the model comes apart until one part is left), Conveyor Slide and Pop In. The line under the controls says what the chosen one does.

The round button records one run as a WebM video; **Record Video** in **Share** opens the bar with that button ready. In the desktop app you choose where to save it; in a browser it is downloaded. Marks for selected parts, rings and handles never show in a recording. **Open in Animate** takes the animation you chose to the Animate workspace.

## Animations

The **Animate** workspace (Ctrl+3, since 0.32.0) chains animations one after another, moves the camera and saves the result. The library is at the left, the timeline along the bottom, the settings at the right.

**To begin**, press **Build It for Me**, which makes an animation that suits the model, or one of the three cards beside it: **Showcase**, **Step tour**, **Build and take apart**.

**Clips.** Tap a type in the **Library** or drag it to the timeline. There are 26: the 15 of Play Build and Snowfall, Magnet, Domino, Curtain, Whirl, Float in, Fold down, Shuffle, Wave, Blueprint and Assembly line; **Hold still** keeps the model standing while the camera moves. Tap a clip for its settings: the type, **Play backwards**, **Which parts** (**All**, **Steps**, **Colours** or the parts **Chosen** in the view), its **Length** and **Speed**, a wait before and after, and how it starts: **After** the clip before it, with a **Fade**, or with an **Overlap**. Parts no clip has reached yet are not there; parts a clip has brought stay. So "rain for steps 1 to 4, pop for steps 5 to 9, then a turn of the camera" builds one model.

**The timeline.** Drag a clip to reorder it and its edge for its length; drag the head to any moment. The buttons under it move a clip earlier or later, split, duplicate and delete it. From the keyboard, with a clip chosen: Left and Right go along the clips, Alt with them moves the clip, Shift with them changes its length, S splits, Ctrl+D duplicates, Delete removes, and Space plays. Esc, or a click on an empty place, shows the settings of the whole animation: name, **Total length** (which stretches everything together), **Stay at the end** and **Loop**. The button at the left holds the animations of this model: new, rename, duplicate, delete.

**Types of your own.** **New Type**, **Copy and Change...** in a type's **...** menu, or **Make My Own Version...** on a clip opens a form in plain words: in which order parts arrive and how many together, where they come from and how far, how they move, spin and grow, and how they fade, glow or dim. The result plays on your model while you change it, and **Surprise Me** makes one for you. Your types are kept on this computer for every model, and a model takes the ones it uses along.

**Camera moves.** The **+** beside **Camera** adds **Fly round the model**, **Follow the build**, **Go to a saved camera**, **Fly a camera path** or **Leave the camera to me**. Each has a start, a length, a pace and **Glide in**, the time it takes to come out of the move before.

**Camera paths.** In the **Camera Paths** tab turn the view, press **Add Point Here** (Shift+K), and again; the camera flies through your points. **Record My Moves** follows the view for up to a minute, and six ready-made paths are one press away: **Ring**, **My cameras** (which needs two), **Fly over**, **Low sweep**, **Spiral up** and **Zoom in**. In the view, drag a numbered point or its arrows, drag what it looks at, or click the line to add a point. A path is **Smooth** or **Straight**, **Steady** or **Timed**, looks at the model or where each point says, and can close back to its start. **Look Through Path** shows what the camera sees. **Use in Animation** puts it on the timeline.

**Movement** (since 0.40.0). The **Movement** panel records how parts move, for stop motion, gears, linkages and machines. Press **Record Movement**, move or turn parts in the view with the ordinary tools, and press **Add Key**: every part that moved since the last key gets a key at the **Time** shown, and the time goes on by **Next key after**. **Finish** puts the model back as it was. The keys stand in the **Movement** lane of the timeline: drag one to another time, or choose it and type how far its parts are **Moved** and **Turned**, also past a full turn. **Goes there** says how it gets there: evenly, softly, with a jump for stop motion, and more. The movement plays with the clips and the camera, and in saved videos. FormBlocks does not work out how one gear turns another: turn each, and type the angles for an exact ratio.

**Presets.** Nine ready-made animations stand in the Library's **Presets** tab. **Save as Preset...** keeps yours, for any model; a preset's menu exports it to one `.json` file, and **Import Preset...** reads one.

**Save Video...** offers **Video of the view** (a WebM recorded while it plays once), **Video at a size** (an MP4 drawn frame by frame, wide, tall or square, at 24, 30 or 60 frames a second, which needs ffmpeg on the computer) and **Pictures** (every frame in a folder).

Animations and paths are saved in `.fblk`, `.ldr` and `.mpd`; other LDraw programs ignore them. An agent plays and saves them with the `anim.*`, `path.*` and `play.*` commands.

## Files

### The three kinds of model file

- **`.ldr`** is an LDraw model: plain text, one line for each part (its colour number, its place and turn, and its part file), with `0 STEP` between steps. Every LDraw program opens it.
- **`.mpd`** is the same format holding several models in one file, one `0 FILE` section for the main model and one for each submodel.
- **`.fblk`** is FormBlocks' project file. It is the same LDraw text, so other programs can still read the model, plus a few lines beginning `0 !FORMBLOCKS` that other programs skip. Keep your work in `.fblk`; save as `.ldr` or `.mpd` when you want to give the model to another program. Those two keep step names, pivots, cameras, lights, scene settings, animations, camera paths and the look of the manual too, in the same kind of line; what they leave out is which parts are hidden (the parts themselves are written like all others), the library update, the snap and grid step, the step shown, the plan and the parts bin.

A model never contains a library part's own lines: it refers to `3001.dat` by name, and the file that holds the shape is in the parts library. Opening a file whose parts are not in your library still works; those parts are marked **Not in this library** in the lists.

### New, open, save

- **New Model** (Ctrl+N) starts a model called Untitled with one empty step.
- **Open...** (Ctrl+O) opens a `.fblk`, `.ldr`, `.mpd` or `.dat` file. A small box asks for its full path and lists your **recent files** under it; the start card lists them too. A `.dat` file, which is a single part, opens as a new model holding one of that part. When an `.ldr` or `.mpd` uses other model files in its folder, those come in as submodels and the message names them. A file that is already open in a tab is not opened twice: its tab is shown. Since 0.40.0 a `.io` or `.zip` file opens too, when there is an LDraw model in it and it has no password; Save then asks for a new `.fblk`.
- **Save** (Ctrl+S) writes to the file the model came from when it is a `.fblk`. A model that was never saved, or that came from an LDraw file, asks where first. When something else has changed the file since you opened or last saved it, Save writes nothing, says so and opens **Save As**, where you replace the file or keep both.
- **Save As...** (Ctrl+Shift+S) asks for a path. The box starts with the path of the file the model came from, already selected, so typing replaces it. A path ending in `.fblk` is the project file; one ending in `.ldr` or `.mpd` writes LDraw. When a file of that name is already there, FormBlocks asks before it is replaced, here and wherever else you type the path of a file to write. After saving, the status bar says the name of the file and where it is.
- A dot after the model's name in the top bar means unsaved changes. Starting a new model or opening another one with unsaved changes asks **Save**, **Discard** or **Cancel**.

The engine keeps the open model, so reloading the window shows the same model and the same selection. That is not a save: nothing is written to your file until you save.

### When a file will not open or save

Every refusal is one sentence that names the file, says what to do next, and leaves the open model and the file on disk as they were. A file of more than 64 MB is refused before it is read.
A path that is not there is refused with "path names no file ... It may have been moved or deleted; choose it again where it is now."
A file with more than 25,000 part lines (every submodel and every file it brings in counted) is not refused but asked about: before it is read the window says how many lines it holds, that opening it may take minutes and much of the computer's memory and that the view may be slow, and offers **Open anyway** or **Cancel**, and Cancel leaves the open model as it was.
From the command line or an agent, `model.open` answers that sentence ("path holds 25,001 part lines, more than the 25,000 that open quickly ... open it again with large true to open it anyway.") until it is asked again with `large` true.
An empty file opens as an empty model named after the file.
A file that is not UTF-8 is read as code page 1252 and saved as UTF-8, and a message says that it is written in an old text format.
A line FormBlocks cannot read is kept as it is and listed in the open report; the rest of the file opens.
A submodel that uses itself opens, with the use that closes the loop kept, saved unchanged and drawn as a marked box, and the report names it.
A save that cannot write (a locked or read-only place) changes nothing and offers **Save As**.
Every model FormBlocks saves starts with a title line, so other programs show a description; an empty model gets its name without the extension.
The 25,001-line question and the answer with `large` true (25,001 placements opened in half a second), the missing path and the empty file were run on a running engine. In a headless window under 4x CPU the question appeared, Discard came first for the unsaved car, and after **Open anyway** the engine had the file open in about 11 seconds; the other cases are as the specification says and were not tried here.

## Tablets and phones

FormBlocks runs as an app on Android 14 or newer (64-bit Arm), and, since 0.36.0, on an iPhone or iPad with iOS or iPadOS 17 or newer when you build it yourself with a Mac (`docs/ios/BUILD.md`). Whoever has a tablet with Android 13 can build the app for it (`android/README.md`, Android 13); no release runs there. It is the same window and engine. Neither app has been run on a device here, and the iOS app has never been compiled; see [What does not work yet](#what-does-not-work-yet).

**Fingers.** Tap a part in the palette and then the place where it should go. Tap selects, a drag on a part moves it, a drag over an empty place selects several, two fingers slide the view, a pinch zooms, and a tap on the view cube looks from that side. The round stick turns the view; pushed further, it turns faster.

**Nine round keys** stand over the view while a part is selected or held (since 0.30.0): **Nudge Up**, **Nudge Down**, **Duplicate in Place**, **Delete** and **Let Go** beside the stick (in one row above it on a phone), and a cross that tips and turns on the other side. **Arrange View Buttons** moves them and the stick. Preferences, **Touch and handles** swaps the sides, sets their size, shows them always or never, and sets the speed of the stick, which can be shown with a mouse too.

**More room on Android** (since 0.37.0). **Full Screen** in the View menu hides Android's status bar and navigation bar, and brings them back. Preferences, **Appearance** has a switch for each, so you can hide one and keep the other. A swipe from the edge shows a hidden bar for a moment. **Interface size** on the same page makes everything smaller or larger, and a tap lands where your finger is at every size.

**Where files go on Android.** The first export asks: **Choose a place each time**, where Android's own window takes the place and the name, or **Always in Documents/FormBlocks**, where each export goes into the folder `Exports` under a name of its own. For the second Android asks you to allow access to all files; if you refuse, you are asked for a place instead. Preferences, General, **Where exports are saved** changes it. An export of several files, such as a manual, arrives as one new folder. A model is always saved where you choose, and Save writes back to the file you opened when Android allows it. After every save the message names the file and the folder. **A file seems to be missing?** Read that message, and look in the folder it names with a file manager.

**On an iPhone or iPad** the same files are in the Files app under On My iPhone or On My iPad, FormBlocks, or in the folder you choose. The first export asks there too, and the second choice keeps every export in FormBlocks' own folder, under Exports.

**The parts library** is fetched in the app after you agree and kept inside it. **Add Parts...** in Preferences, Library and agents adds parts of your own. On Android, **Keep the library in Documents/FormBlocks** on the same page puts it where a file manager can reach it.

**Not there:** terminal tabs and agent programs in the dock (on Android, agents in Termux can connect), Send to FormShot, FormDesign, and what needs ffmpeg: a video at a size you choose and a video inside a manual. **Save Video...** records the view (WebM on Android, MP4 on an iPhone or iPad) or saves every frame as a picture. The Assistant works.

## Preferences and themes

**Preferences** (Ctrl+, or the menu) is a box with a search field and nine pages. Changes take effect at once, and **Reset this page** puts the page back to its first-start values.

- **General**: **Language** (30, counting from the next start), **Another copy waits after a drop** (on at first start), **Snap**, **Grid step**, **Nudge Up and Nudge Down move by**, **Overlap check** and **Report nested pairs**. Snap, grid step and overlap are the same switches as in the status bar, and the engine keeps them from one start to the next. On a phone or tablet it also has **Where exports are saved**.
- **General** also has **Show agent dock tour again**: the short tour shows by itself only the first time you open the agent dock, whether you finish it or press Skip.
- **Building**: the **Angle step** (90, 45, 22.5, 15, 5 or 1 degrees, the same setting as the status bar's and the A key), **Fade earlier steps while walking**, the same switch as the step strip's button, **Show connection points**, **Ball socket limits**, and **FormDesign**: where it was found, **Find**, and a box to say where it is.
- **Workspace** (since 0.35.0): your own workspaces and panels, which panels show, **Lock panels**, the tool rail, and what shows on the view; see "Panels and workspaces of your own".
- **Touch and handles** (since 0.30.0): the round keys over the view, their side and size, the stick's speed, and the size of the move and turn handles.
- **General** also has **Add to the applications menu (AppImage)** when FormBlocks runs as a Linux AppImage: on, the app keeps an entry with its icon in your applications menu; off removes it.
- **3D space** (since 0.22.0): how the model view is drawn, from the background to the grid, the ground, the lights, the edge lines, the view cube and the camera; see "Display: styles, background, highlight and lighting" above.
- **Appearance**: **Theme** (26 themes, FORM-DARK first), **Accent colour** (FormBlocks orange, Classic violet, six more or Custom) and **Interface size** (75, 90, 100, 110, 125 or 150%, or Custom from 50 to 200%). Since 0.23.0, **Density**: Compact makes the bars, buttons and list rows smaller so more rows show, and Roomy makes them larger; the colour and details sections keep their heights. Since 0.22.0 also **Interface font** (Inter, the system's font, or a rounded system font), **Corners** (Square, Soft or Round, for buttons, panels and dialogs) and **Reduce motion** (no fades or slides, and the camera jumps instead of sliding; the system's own reduce-motion setting is followed too). These are kept in the window and in place before it first draws.
- **Keys**: a list of every command and the key it answers to, and where you change a key. Click a command's key, press the new one (Esc leaves it as it is) and the command answers to it from then on, with no reload. If the key already belongs to another command the page says so, names the key each command would have after a swap, and waits for **Swap** or **Cancel**. A command with no key shows **No key** and can be given one the same way.
The arrow beside a changed key puts its first key back, **Reset this page** puts every command back ("Every command is back to its first key."), and a key the window needs for itself (one that moves the focus, opens a menu, reloads the window or opens the agent dock) is refused with a sentence. Your keys are kept in `settings.json` in the data folder. The keys work when the cursor is not in a text field.
- **Library and agents**: **Library in use** (the update and the folder it is read from), **Whose work the parts are** (the library's credit and licence text), **Use another folder** (a folder holding `parts`, `p` and `LDConfig.ldr`), and **Check for an update**, which asks `library.ldraw.org` whether the archive has changed and downloads nothing. **Outside agents** opens the choice about agent programs, which is in the agent dock's menu too (see below). **Parts of your own**, **Add Parts...** adds `.dat` or `.ldr` files, or a `.zip` of them, that are not in the LDraw library; FormBlocks keeps a copy and lists them with the others.
  Under them, **Shadow library (optional)**: a community-made library of connection data that you may add. Nothing is read until you **Fetch** it, after the consent shown beside the button, or choose a folder of yours with **Shadow library folder**. When it is in use and a model uses a part it covers, FormBlocks reads that part's data to add pins, pin holes, axles, axle holes, bars and clips it would otherwise miss; parts it does not cover connect as before. It is made and kept by a third party, not by FormBlocks: it may lag behind the parts library, may or may not be maintained, and a change on its side may break or change how parts connect. That is on its maintainers, not FormBlocks. **Remove** goes back to FormBlocks' own connections. An agent can read whether it is in use (`shadow.status`) but cannot fetch, choose or remove it.

### Themes

FormBlocks starts on **FORM-DARK**, the Form family's black theme, with an orange accent; if you used FormBlocks before 0.12.0 it keeps the dark theme and violet accent you had. Preferences, Appearance offers 26 themes, six of them light, among them **AMOLED Black**, black on every surface. The sun or moon button in the top bar and the command **Switch Theme** switch to **Light**, or from a light theme back to FORM-DARK. Text on the accent colour turns black or white, whichever reads better. The choices are kept for the next start. The window reads the theme from one set of colour tokens, so everything changes together, the viewport's ground and background included. **Clear View** (Ctrl+\) hides or brings back both side columns when you want the model to fill the window.

The settings you choose are kept in `settings.json` in the data folder, together with your favourites, recent parts and the library folder.

## Keys and mouse

### Every key

On a Mac read **Ctrl** as **Cmd** and **Alt** as **Option**: the window writes the keys that way there, and a key made with Control on a Mac (or with the Super key elsewhere) runs nothing, so it cannot toggle a switch by accident. That was written from the specification and the code and was not run on a Mac. All of these work when the cursor is not in a text field; only the keys with Ctrl also work inside one, and the editing keys among them (Ctrl+A, Ctrl+C, Ctrl+X, Ctrl+V) stay with the field: Ctrl+A in the parts search box selects the field's text and no part. The same list, as the window itself reports it, is on the **Keys** page of Preferences. Each key below, and each mouse action after it, was tried in the running window.

| Key | What it does |
| --- | --- |
| Ctrl+1, Ctrl+2, Ctrl+3, Ctrl+4 | The Build, Scene, Animate and Manual workspaces |
| F1 | What Can I Do Here? |
| ? | Keys and Gestures: press, or hold to look |
| Ctrl+N | New model |
| Ctrl+O | Open a model |
| Ctrl+S | Save |
| Ctrl+Shift+S | Save As |
| Ctrl+E | Export Model (GLB, OBJ or STL) |
| Ctrl+Shift+E | Send to FormShot |
| Ctrl+Shift+P | Save Picture |
| Ctrl+Z | Undo (while a part is held, let go of it) |
| Ctrl+Shift+Z, Ctrl+Y | Redo |
| Ctrl+K | Search commands |
| Ctrl+, | Preferences |
| Ctrl+J | Show or hide the agent dock |
| Ctrl+F, `/` | Put the cursor in the parts search box |
| Ctrl+A | Select all visible parts of the submodel being edited |
| Ctrl+I | Invert the selection |
| Esc | Let go: stop holding a part, then clear the selection, then leave the submodel |
| Delete, Backspace | Delete the selection |
| Ctrl+D | Hold copies of the selection under the pointer |
| Ctrl+Shift+D | Duplicate in place: copies on top of the originals, selected |
| Shift+B | Build Tools: repeat, stack, chain, wall, check |
| Ctrl+Shift+M | Make Building Manual: opens the Manual workspace |
| Shift+P | Play Build: open or close the animation bar |
| Ctrl+C, Ctrl+X, Ctrl+V | Copy, cut and paste parts as LDraw lines; paste holds the copies under the pointer |
| Space | Drop the held part or copies |
| R, Shift+R | Turn a quarter turn about the vertical axis, and back |
| T, Shift+T | Tip a quarter turn about the left to right axis, and back |
| Y, Shift+Y | Roll a quarter turn about the front to back axis, and back |
| Alt+R, Alt+T, Alt+Y (with Shift to reverse) | The same turns by the angle step instead of a quarter turn |
| Ctrl+Left, Ctrl+Right | Turn a quarter turn about the vertical axis, anticlockwise or clockwise seen from above |
| Ctrl+Up, Ctrl+Down | Tip a quarter turn about the left to right axis |
| Ctrl+Shift with an arrow | The same turns and tips by the angle step |
| A, Shift+A | Next angle step, the step before: 90°, 45°, 22.5°, 15°, 5°, 1° |
| J | Turn tool: three rings, and a click sets the pivot; J again goes back to one ring |
| N | Pivot tool: move the point the selection turns around |
| Shift+J | Reset Pivot: forget the pivot you set |
| Shift+M | Move Along the Part: move and turn along the part itself, or along the model |
| L | Join tool: click a connector, then the connector to join it to |
| Alt+L | Align Hinges: click a loose end, then the connector it should meet; the hinges between turn |
| Alt+F | Flexible Parts: hoses, ropes, bands, belts and chains |
| Shift+L | Show Connection Points: ring the connectors of the part under the pointer |
| Left, Right; Up, Down (join tool, while it previews) | Another way round; join a new part by another of its connectors |
| Left, Right | Nudge one grid step left or right |
| Up, Down | Nudge one grid step away from you or towards you |
| Shift+Up, Shift+Down | Nudge up or down, as far as Preferences, General says (8 LDU at first) |
| Alt+Left, Alt+Right, Alt+Up, Alt+Down | The same nudges by exactly 1 LDU |
| Alt+Shift+Up, Alt+Shift+Down | Nudge up or down by exactly 1 LDU |
| K | Hide tool: click or box parts to hide them; K, V or Esc stops |
| ContextMenu key, Shift+F10 | Open the viewport's right-click menu from the keyboard |
| H | Hide the selection |
| Shift+H | Show every hidden part |
| Alt+H | Hide everything except the selection |
| U | Freeze the selection: it stays in view, and clicks and boxes go past it |
| Shift+U | Unfreeze every frozen part |
| Enter | Edit the selected use of a submodel |
| Ctrl+G, Ctrl+Shift+G | Group the selection as a submodel, ungroup the selected use |
| Q | Change what a click selects: one part, same colour, same part, same part and colour, attached |
| B, I, C, V | Paint, pick colour, stamp, and back to the select tool |
| M | Show or hide move handles on the selection |
| P | Perspective or orthographic view |
| Ctrl+=, Ctrl+- | Zoom in and out at the centre of the view |
| S (over a colour swatch or a part's picture) | Add to or remove from the favourites |
| digits, with J on | Type an angle for the pivot dial; Enter turns, Esc stops |
| Ctrl+Shift+Enter | Move the selected parts to a new step after the one shown |
| F2, Delete (on a step in the Steps tab) | Name the step, delete it |
| Alt+Up, Alt+Down (on a step or part in the Steps tab) | Move it earlier or later |
| S | Snap on or off |
| G, Shift+G | Next grid step (Stud, Plate, Quarter, Fine, Free), the step before |
| O | Overlap check on or off |
| F | Fit the camera to every visible part |
| Shift+F | Fit the camera to the selection |
| Alt+1, Alt+2, Alt+3, Alt+4 | Front, back, left and right views |
| Alt+5, Alt+6 | Top and bottom views |
| Alt+0 | Corner view, the starting view |
| D | The Display panel |
| W, X, E | Wireframe, See-through, edge lines on or off |
| Shift+C | Keep this view for the step shown |
| Alt+7, Alt+8, Alt+9 | One view, four views, two views one above the other |
| Shift+K | Add the view as a point of a camera path |
| Shift+O | Show the submodel being edited alone |
| Ctrl+\ | Clear View: hide or bring back both side columns |
| Home, End | First step, last step |
| `,` (comma), `.` (full stop) | Previous step, next step |
| Ctrl+Enter | New step after the one shown |
| Shift+`,`, Shift+`.` | Move the selected parts one step back, one step on |
| Ctrl+T, Ctrl+Shift+W | New tab, close the tab |
| Ctrl+Alt+Right, Ctrl+Alt+Left | Next tab, previous tab |
| Ctrl+Shift+H | Home |

The timeline of the Animate workspace, the pages of the Manual workspace and the headings of the panels have keys of their own, named in their sections.

Commands that have no key of their own are reached through **Search Commands**: Switch Theme, Dim Earlier Steps, Show Parts Tab, Copy Parts List, Save Parts List as CSV, About FormBlocks, and every engine command.

### The mouse

| Action | What it does |
| --- | --- |
| Click | Select a part; click empty space to clear. While a part is held, drop it |
| Shift+click | Add a part to the selection |
| Ctrl+click | Add a part, or remove it if it is selected |
| Drag from empty space | Draw a selection box (left to right: wholly inside; right to left: touching) |
| Press on a part and pull | Move it, or the selection it is in |
| Alt+press on a part and pull | Drag copies |
| Press on a ring of the pivot dial and drag along it | Turn the selection about that ring's axis in angle steps; Shift for whole degrees; Esc puts it back |
| Press on the dot in the middle of the dial, with the left or middle button, and drag | Move the pivot in grid steps; Shift for single LDU |
| Press on an arrow at the dot, pivot tool on, and drag | Move the pivot along that axis in grid steps; G changes the step while dragging; Shift for single LDU |
| Middle click on a part with the pivot tool on | Set the pivot there |
| Click with the join tool on | Pick a connector to move, then the connector to join it to |
| Ctrl while dragging a part | No snapping for that drag |
| Right button drag, or Alt+left drag | Orbit the camera |
| Shift+right drag, Alt+Shift+left drag, or middle drag | Pan the camera |
| Wheel | Zoom towards the pointer (Ctrl makes it faster) |
| Two finger scroll on a trackpad | Orbit; with Shift, pan. Preferences, Touch and handles, can make it zoom, for a mouse that is taken for a trackpad |
| Middle click | Centre the view on the point (with the pivot tool on, over a part: set the pivot) |
| Right click while a part is held | Let go of it |
| Right click, without dragging | Open the menu for the part under the pointer, or for the view over empty space |
| Back and forward buttons | Previous step, next step |

## The agent dock

You can build everything in this manual by hand. You can also ask an **agent** to build for you. This part is for someone who has never used one.

### What an agent program is

An agent program is a separate program from another company that you talk to in words. You type "place a red 2 x 4 brick on the ground" and it works out the steps and does them. It does not draw on the screen; it sends commands to FormBlocks' engine, exactly the commands this window sends when you click, and the window shows each change as it happens. Everything it does can be undone with **Ctrl+Z** like your own work. FormBlocks works with five such programs:

| Program | Made by | Started with |
| --- | --- | --- |
| **Claude Code** | Anthropic | `claude` |
| **Codex** | OpenAI | `codex` |
| **Cursor** | Cursor (Anysphere) | `cursor-agent` |
| **Antigravity** | Google | `agy` |
| **Grok** (Grok Build) | xAI | `grok` |

FormBlocks does not contain them and installs one only when you press its **Install** button. They are the makers' programs, and each may ask you to sign in to an account with its maker before it will work (Grok needs a SuperGrok or X Premium+ plan); FormBlocks has no account of its own and never sees your sign-in. If a program is missing, the dock shows the line that installs it, a **Copy** button and an **Install** button, and runs nothing until you press it.

### The dock

Press the **Agent Dock** button at the right of the top bar, or **Ctrl+J**. A panel opens at the bottom of the window (the button at its right edge moves it to the right side and back; drag its edge to resize it; **Hide** closes it). The first time, a five step guide offers to show you round; **Show me around** in the dock's menu brings it back.

- **Chat** is a conversation with Claude Code in a single line: type under "Ask Claude Code about your model" and press Enter. A menu picks **Ask**, **Auto-accept edits** or **Plan** (Plan makes it propose before it acts), **Stop** stops it, **New Chat** starts over, and **Continue in Claude Code** carries the conversation into a terminal tab.
- **Terminal tabs** run a real terminal inside the dock. **New Terminal** (the plus) opens a plain shell. The robot button opens **Claude Code** in its own tab, and the **More agents** menu (three dots) opens **Codex**, **Cursor**, **Antigravity** and **Grok** the same way. A program that is not on your computer has an **Install** button there (and Claude Code's note has one too): it runs the maker's own installer in a new tab, where you see the command, and opens the program when it is done. The command palette has **Install Claude Code**, **Install Codex**, **Install Cursor**, **Install Antigravity** and **Install Grok** as well. The tab starts the program in the right folder with FormBlocks connected, so you can type to it as you would in any terminal. **Restart this tab** starts the program again.
- When Claude Code is installed but you have not signed in, the Chat line says so ("not signed in: run claude in a terminal and sign in with /login"). Open the Claude Code tab, type `/login` and follow the steps once.

Each tab gets its own pass to FormBlocks, made when the tab opens and thrown away when it closes. The pass lets the program use the engine's commands and nothing else: it cannot reach your files through the window's own routes, and it cannot press the button that fetches the parts library.

### Agent programs you start yourself

You can also start a program in your own terminal, outside the window, and have it use the running FormBlocks:

```
./formblocks claude        # or codex, cursor, antigravity, grok
./formblocks claude --print-config    # show how it would be started, and start nothing
```

Each starts that program in the current folder with FormBlocks attached. Claude Code and Codex are given the connection on their command line and no file is changed. Cursor, Antigravity and Grok read a configuration file, so FormBlocks adds a `formblocks` entry to `.cursor/mcp.json`, `.agents/mcp_config.json` or `.mcp.json` in the folder you are in, leaving every other entry as it was. `./formblocks agents status` says, for each program, whether it was found, its version, and where FormBlocks is registered with it; `./formblocks agents install` registers FormBlocks with Claude Code, Codex, Cursor and Antigravity for your user (`--dry-run` shows what it would do).

An outside agent can read your model without asking. **When it asks to change the model, the window stops and asks you**, in a box in the middle of the window: "Allow an agent calling itself (name) to make changes in FormBlocks?" with **Deny**, **Allow once** and **Always allow all outside agents**. Nothing changes until you answer, and a question nobody answers within 90 seconds is a refusal. The box lists every argument of the call in full; a call too long to show is refused without asking. The name is only what the program calls itself, so FormBlocks never trusts it: **Always allow** allows this one tool, for every outside agent, until you set **Ask me each time** again. It is not offered for running a command by name or for a step that asks every time, such as Send to FormShot. An outside agent reads and writes files only in the open model's folder and FormBlocks' own agent folder, and never over a file that is already there.

The dock's **More agents** menu has an **Outside agents** entry that opens a box with the standing choice: **Ask me each time** (the usual), **Allow every outside agent**, or **Block every agent**, which also refuses the dock's own tabs and Chat.
Every call an outside agent makes is written into a read-only **Outside agents** tab in the dock, which appears at the first call: the time, the agent's name, the command and its outcome ("done"). Nothing typed there is sent anywhere.

### What was tried

All four programs were real programs when this manual was checked, and none was signed in, so no turn with a model was run with any of them: Claude Code 2.1.332 was on the computer, Codex 0.172.0 came from the npm registry into a scratch folder, and Cursor's agent (2026.11.22) and Antigravity (1.5.18) came from their own installers into a scratch home folder. For each, FormBlocks found it and said its version, started it from a dock tab and from the launcher in the right folder, gave it a token that was in its environment and on no command line, and that token opened the engine's `/mcp` and was refused everywhere else and after its tab closed. How well each program then works with FormBlocks once you sign in has not been seen. `docs/AGENT_DOCK.md` has the full table.

## What does not work yet

Here is what FormBlocks does not do yet, and what is not proven.

**Not built in the window yet**

- The stamp takes the selection or one clicked part, not every part in a dragged box.
- Putting the model's lights in another order, which matters when more than four cast shadows, and a light's **range**, which only `lights.set` changes.
- Moving a point of a camera path by typing numbers: drag it, or turn the view and press **Use This View**. A finished path does not follow when the model changes size.
- Dragging a preset to the timeline: a tap makes a new animation of it.
- In the Manual workspace, moving the page number or the title for one step only: they move for the whole manual. A picture zoomed beyond its place cannot be dragged, and callouts of sub-assemblies go one level deep.
- In a panel of your own the order of the kinds is fixed: buttons, parts, colours, note. The widths of the side columns are not part of a saved workspace, and a panel along the foot cannot be folded or sized.
- Preferences for strict seating, the wheel's direction and how often a safety copy is made.
- In the model tree, a small picture on each row (drawing them made the window stall for about 90 milliseconds at a time on the software renderer it was measured on, so they were left out), dragging a submodel's row into the viewport, and keeping which rows are open in the project file. In Details, a turn that differs between several selected parts cannot be typed.
- Limits on how far a hinge opens or a beam turns on a pin; a bar into a hole made for it, the click positions of a click hinge or an axle, gears turning one another, and a pin that holds its angle. A flexible part does not follow the parts it runs to when they move. Pins and axles are described under "Pins and axles".
- Opening a submodel alone as if it were the main model, with its own steps panel: since 0.9.0 Shift+O shows it alone while you edit it in place, but the steps panel stays the submodel's place in the model.
- Safety copies of a model that was not saved, and an Export LDraw command with its own key; Save As with an `.ldr` or `.mpd` path is the export.
- Saving the parts list in another catalogue's numbers: the list has LDraw part and colour numbers only.
- The shadow library's data was mapped from its line syntax without reading its files, and checked only against test files written for FormBlocks; the real library has not been fetched or read here.
- A check that a model could stand, and a part designer. These are described in `spec/SPEC.md` as later work.
- Sound in videos, and an MP4 on a computer without ffmpeg: recording the view as WebM needs no other program.
- Send to FormShot has not been run against a real FormShot here: the GoF folder and its list were written and checked, and the exported `.glb` was read back by another glTF reader, but FormShot was not installed.
- Several views: a view that is not the one worked in is drawn flat and cannot be changed to perspective until it is clicked; the layout is kept in the window, not in the project file.

**Not proven**

- FormBlocks is built and released for macOS, Windows and Linux by FormCompiler. The app has no updater: a new version is a new download.
- **The iPhone and iPad app has never been compiled or run.** It was written without a Mac. The engine's start, its return from the background and the packages were run on Linux with stand-ins for what only iOS has. Whether Xcode builds it, whether it runs on a device, its file sheets and the Keychain are unproven.
- The Android app has been run on a real device with Android 14 or newer. The build for Android 13 is untested.
- Everything of 0.30.0 to 0.39.0 was run in a headless browser before its release. The desktop apps and a screen reader were not part of those checks.
- FormDesign: the documents and PDFs were made with FormDesign 0.99.1's own core, built here, and opened by its own export. FormDesign's window showing a manual, and an installed FormDesign on macOS, Windows or in a sandboxed Linux package, have not been seen.
- Printing a manual from the desktop app on a Mac was not tried. If the print window does not open there, use **Web page** and print from the browser.
- Render Image has been run on a real graphics card. How fast the window draws on one is not measured, because the checks of each release use software drawing. That counts most for lights with shadows, the realistic viewport and long animations.
- No agent program has been run signed in for this manual, so no real conversation with any of the five is described here.
- A very large model has not been timed in the window: a file of 25,001 part lines was opened by the engine in under a second, and in a headless window **Open anyway** was pressed and the engine had it open in about 11 seconds, but how long the window takes to draw it was not measured.

**Rough edges**

The rough edges seen while this manual was written were fixed before this version. If you see anything else, it is a bug and not a feature: please say so.
