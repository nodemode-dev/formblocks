# FormBlocks 0.x · functional specification

Version 0.1.0 · written 26 November 2026 · clean room, from the public sources in `PROVENANCE.md`

This file says what a person can do with FormBlocks 0.x and what they see. It describes outcomes, not code. Each rule ends with the id of the public source it was learned from, such as `[S1]`, or with `[our own design]`. The names used for FormBlocks' own tools and panels are listed in `NAMES.md`. How LDraw files and the parts library are read and written is in `LDRAW.md`; the connector kinds and the snapping rule are in `CONNECTIONS.md`.

## 0. Ground rules

### 0.1 What a model is

- A model is a tree of submodels; the top of the tree is the main model. [S2; our own design]
- Each submodel holds placements and steps. A placement is one part (or one use of another submodel) with a colour, a position and a rotation. [S1; our own design]
- Every placement belongs to exactly one step of the submodel that holds it. [S1; our own design]
- Parts come from the LDraw parts library on the person's machine; the model refers to a part by its library file name and never contains the part's shape. [S1, S10]

### 0.2 Units and axes

- Lengths are kept in LDU, the LDraw unit of about 0.4 mm. [S1]
- One stud pitch is 20 LDU, a brick is 24 LDU high and a plate 8 LDU high. [S1]
- Positions use the LDraw axes: right-handed, with -Y pointing up. Every number the person types, sees in a panel, or passes on the command line or to an MCP tool means the same thing as the same number in an LDraw file. [S1; our own design]
- One exception, decided in 0.3.0: a pointer ray belongs to the viewport, so the commands and routes that take one (`part.place_at_ray`, `part.move_at_ray`, `part.duplicate_at_ray`, `part.pick`, and the window's `POST /api/place/preview`, `/api/place/drag` and `/api/place/pick`) take its origin, its direction and a held rotation in the window's scene axes, +Y up, which are LDraw's turned half way round the X axis (`LDRAW.md`, "The one conversion to a +Y-up scene"). Their answers give the resulting pose in LDraw's axes beside the scene's, and every placement they make is stored and reported in LDraw's axes. An agent that works in LDraw positions uses `part.place` and `part.fit`, which take LDraw's axes for positions and rotations; decided in 0.4.0, `part.fit`'s optional pointer ray (`origin`, `direction`) is in the scene's axes like every other ray, so a ray means one thing wherever it is given. [our own design]
- Panels that show a height also show it in plates and bricks, because "-48" is harder to read than "6 plates up". [our own design]
- Rotations are kept as the 3 by 3 matrix an LDraw file carries; panels show them as three angles in degrees about X, Y and Z. [S1; our own design]

### 0.3 One command catalogue

- Every action in this specification is a command in one catalogue owned by the engine. The window's menus, buttons, keys and mouse gestures, the command line `./formblocks cli`, and the MCP tools all call the same commands with the same arguments. [our own design]
- A command has an id written as `area.verb` (for example `part.place`), named arguments, and a result. The command line runs it as `./formblocks cli run <area>.<verb> [name=value ...]`; the MCP tool is named `cmd_<area>_<verb>`, the id with its dots and dashes made underscores, the form every Form app's MCP server uses. [our own design]
- Each command has one of five kinds, and the kind alone decides whether it is an undo step, by the rule of section 16.2: `read` (reads only; no revision); `view` (changes only what is shown: the selection, the step shown, the submodel being edited; moves the revision, is no undo step); `change` (changes the model, hiding and showing included; exactly one undo step however many parts it touches); `file` (starts, opens or writes a file; never an undo step, and new and open start a new history); `setting`, since 0.11.0 (changes something the person keeps for every model and would miss: keys, favourites from a file, animation types and presets, saved workspaces; never an undo step). The camera and the switches of the status bar and the Display panel are not model changes either: their commands are of kind `view` and never undo steps. Undo and redo themselves are not commands of the catalogue. MCP tools of kind `change`, `file` or `setting` ask the person in the window before an outside agent's call runs, unless the person allows outside agents, has always allowed that one tool, or blocks agents; `read` and `view` tools never ask.
  So the kind is the one rule for outside agents: a hide waits for the person because it changes the model, a change of keys because the person would meet it in every model, and a grid step does not. [our own design]
- What an outside agent is held to, built in 0.11.0. The question shows every argument in full, so a call with an argument over 400 characters, or with more than 16 arguments, is refused without asking. The commands that read or write a file at a path the caller gives do so only in the open model's own folder and in the agent folder of the data folder (`formblocks_folders` lists both), and a write never replaces a file; anything else is refused without asking. Since 0.36.0 this holds for `picture.render`, `play.frame`, `play.frames` and `manual.make` too, which had been left out; the last two fill a folder, so they take one that is new or empty, inside the agent folder. `formshot.send`, `manual.open_in_formdesign` and, since 0.36.0, `manual.install_templates` ask every time. A program in a tab of the window's agent dock is the person's own and is not asked, but keeps to the same folders. [our own design]
  Not held to those folders: `manual.install_templates`, which takes no path and writes into FormDesign's own templates folder. [our own design]
- The window never changes the model by itself; it sends a command and draws what the engine reports back. [our own design]
- The command tables in each section below give the id, how the window reaches it, and its kind. They are the plan for the catalogue, not a final list of argument names. [our own design]

### 0.4 What the person sees while the engine works

- Every panel is in its final place and size from the first frame; content arrives into it without anything moving. [our own design]
- A command that takes longer than half a second shows its progress in the status bar and can be cancelled. [our own design]
- A command that fails changes nothing and says why in the status bar, in plain words, with the command id for reference. [our own design]
- Decided in 0.30.0, the live link. A change the person makes in the window shows from the command's own answer, within about a quarter of a second, even when the live link to the engine is dead: every command, undo and redo answers the `revision` and `tab` the engine stands at (and `settings: true` when it changed a setting), and a window still behind after 150 ms loads what it lacks. The link carries changes made elsewhere: an agent, the command line, another window. The window sends `{"type": "ping", "n": <number>}` over it every 20 seconds while visible, and at once when the person comes back, and the engine answers `{"type": "pong", "n": <the same>}`; three seconds without that answer replace the link, and a new link loads the model, the tabs and the settings again. The engine writes to each window by itself, gives a message five seconds, and closes a window that takes no more. [issue 43; our own design]
- Decided in 0.30.0, coming back. After the window was hidden, frozen or its app was in the background, the 3D view draws a frame at once even when nothing changed. When the system took the view's graphics away and gives nothing back within four seconds of the window being visible, the page loads again from the engine, which holds every open model; at most once a minute, after which a sentence says so. [issue 43; our own design]

## 1. The window's regions

### 1.1 What the person sees

- A menu bar across the top holds file, edit, view, select, model, step and help actions; on macOS it is the system menu bar. [S13, S14] Built in 0.20.0 as the Form apps have it: in the macOS desktop app the window commands are the system menu bar's (an app menu with About, Settings, Services, Hide and Quit; Window with Minimize, Zoom, Full Screen; Help last), with each command's key as its accelerator and its enabled and checked state kept current, and the window draws no menu row; the title bar is overlaid and the top bar starts after the traffic lights. On Windows and Linux the window is frameless and draws its own menu row (File, Edit, View, Select, Model, Step, Window, Help, moving along the row while a menu is open) and its minimize, maximize and close buttons at the right end; the top bar is the drag region. In a browser the menu row is drawn and there are no window buttons. Every menu opens with a box that searches every command, the window's and the engine's, by name and summary. [our own design, after the Form apps]
  Decided in 0.36.0, the order inside a menu (`menu-order.ts`): what is used most stands first (Undo, Redo and the clipboard in Edit, New and Open in File), rules part the groups, and long families fold into one row that opens them in place: Tools, Move, Turn and Build Tools in Edit; View cube, Layout, Display, Grid, Building rules, Cameras and Interface size in View; Workspaces, Tabs and More agents in Window. Several can be open at once, so nothing under the pointer moves away, and they are closed again when the menu opens next. A command no group names is added at the end of its menu. The macOS menu bar has the same order with submenus. [our own design]
- The Settings gear at the right end of the top bar opens Preferences (Mod+comma), whose page list is a rail floating outside the dialog, joined to the dialog's header by a wire drawn from the page shown, as in the Form apps. [our own design, after the Form apps]
- There is no toolbar row, decided in 0.3.0: the top bar holds the menu, the file tools and the edit and window tools, and the tools to come (select, stamp, pivot, hide, brush, sampler) take their place in it; the snap switch, the grid step and the overlap check switch are buttons in the status bar; the step controls are the step strip under the viewport, with a chip per step and the New Step button. This keeps the viewport as tall as it can be. [S13, S15; our own design] Changed for the tools, decided in 0.30.0: they leave the top bar, where they folded into a menu on most screens, for the tool rail.
- Decided in 0.30.0, the tool rail (issue 43). A column at the left edge of the viewport holds the building tools, an icon over a short name each, in three groups: Select, Move, Turn and Join; Paint, Stamp and Pick colour; Hide and Build tools. It stands beside the 3D view, so it covers nothing and the view is centred in the room that is left. The tool in use is lit and pressed to the screen reader, its tooltip gives its full name and key, and pressing it again ends it; Select ends whichever tool is on. From the rail one tool is on at a time, except Move and Turn, which work together. The rail never folds into a menu at any width: when the window is too short for every name the names go, and when it is still too short the rail scrolls, fading at the edge that has more. Its buttons are at least 36 pixels, 44 on tablets, phones and other touch screens. Tool Rail in the View menu hides it and shows it again, kept for this window. Play Build and Make Building Manual stay on the step strip and in the menus. [issue 43; our own design]
- The viewport fills the centre: the 3D view of the model on a ground grid. [S13, S14]
- The parts palette runs down the left side. [S13, S14; our own design]
- The right side is one column of three panels from top to bottom: the colour palette, a panel with tabs (the model tree, the steps, and since 0.4.0 and 0.5.0 the parts list and the model information), and the details panel for the current selection. [S13, S14, S15; our own design]
- The status bar runs along the bottom: on the left what is selected and a hint for whatever is under the pointer, in the middle the current step and submodel, on the right the pointer's position on the grid in LDU, the snap and overlap states, and progress of long work. [S13, S14, S15]
- Decided in 0.35.0, the status bar's controls. Ten switches became four: Snap, on or off; Grid and Angle, each naming its step and opening a list of steps with a sentence for each; and Building rules, a menu of switches that stays open while it is used: Overlap Check, Overlap Marks (off limits while the check is off), Floor, Ball Socket Limits, Move Along the Part (the transform space of 5.2, on is Relative), Ground Grid and Report Nested Pairs, each with one plain sentence and its key. Its last row, Reset building rules, puts snap, grid, angle and all of these back as they were at first. The button is lit while any rule differs from its first value. Where sections 5, 7, 8 and 9 name a switch in the status bar, it is in this menu. All commands and keys are as they were. The step and the submodel left the bar, since the step strip and the path over the view name them. In Animate and Manual, where building rules mean nothing, the same place says how many parts and steps the model has and what they become there; the bar keeps its height. On touch screens the bar and its controls are 36 pixels high. [our own design]
- Decided in 0.36.0, sizes for a finger (issue 43). Where the pointer is a finger, every button, tab, colour, field and list row is at least 36 by 36 pixels and no two overlap, in every workspace; only the elements of a manual's page keep the size they print in. The sizes come from the shared size tokens, not from each part. In a window up to 520 pixels high the top bar, the model tabs and the status bar are a little lower, so that the 3D view keeps its room. In the app for a tablet or phone the pointer counts as a finger unless a mouse or a trackpad is connected, whatever the web view reports: a screen that also takes a pen reports itself as fine. Connecting or removing a mouse changes it at once. [our own design]
- Below the status bar the family dock can be opened for terminals and agents; it is closed by default. [our own design]

### 1.1a Workspaces

Decided in 0.31.0. [our own design]

- The window has four workspaces: Build (the panels above), Scene (lights, cameras and display), Animate (playing the build) and Manual (the building manual). A switch with an icon and a name for each stands in the middle of the top bar and always shows which one is open.
- Mod+1 to Mod+4 open them, as do four commands at the top of the View menu. Arrow keys move along the switch when it has the focus.
- A workspace other than Build may fill a left panel, a right panel, an area along the bottom and a layer over the 3D view. A panel it does not use takes no room, and the step strip stays until the bottom area is used. The left and right panels have the widths of Build's side panels and the same grips.
- The 3D view stays the same view in all four: the camera, the selection, scroll positions and typed text are unchanged by a switch, and the view changes size at most once. In Manual the 3D view is covered, so the plain keys of the Edit menu (Delete, arrows, R and so on) do nothing there; undo and redo work.
- The workspace is remembered for the window it is open in; a new window starts in Build. Esc never changes it. Opening a workspace closes the home page. Search Parts, and any command that opens a section of the right column, goes to Build first.
- A keyboard person is never left without a focus: when what had the focus is hidden by the switch, the focus goes to the workspace's first panel, or to the switch.
- The top bar gives way in this order when it is short of room (changed in 0.35.0): the model's name, which the tab below shows too, the app's name, the words beside New, Open and Save, the word on Share, those three buttons, the names on the switch except the open one's (always under 1100 pixels), and last the switch moves to a full-width row above the status bar. Phones always have that row, with targets at least 44 pixels high. Undo, Redo and Share never go. New, Open and Save stay in the File menu. In a window too narrow even then, the theme button goes and the menu row slides sideways.
- Below 1024 pixels a workspace's side panels are drawers over the 3D view, opened one at a time by named buttons above it; Esc closes the open one.
  Decided in 0.35.0, one behaviour in all four workspaces, Build too, where the side columns used to vanish. The 3D view has the whole width. A button with an icon and a name stands on each side edge of it, named after the first panel of that column; it opens the column as a drawer 328 pixels wide, or 45 percent of the window when that is less. Under 600 pixels the column rises from the bottom instead, over 45 percent of the height, so that at least 55 percent of the view stays free; a swipe up on it, or typing in one of its fields, makes it as tall as the work area, and a swipe down makes it low again. In a window under 520 pixels high the drawer takes the height of the tab row and the step strip too.
  A press on the workspace already shown in the switch, and Clear View, open and close the left drawer. A drawer is closed by its cross, by a swipe toward its edge, by a tap outside it, by Esc or by its button. A tap outside does not close it while a part is held on a tablet, so several parts can be placed beside the open list, and turning the view by a drag never closes it. On a phone choosing a part closes the drawer, so the view is free to place it. When the drawer is too short for its panels, the one opened last keeps the room and the others show their headers. Nothing in a drawer is built again: scroll positions, open folders and typed text stay.

### 1.1b Panels a person arranges

Decided in 0.31.0. It replaces the fixed right column of 1.2; what a person had set there is carried over once. [the owner's request; our own design, after the Form apps]

- Everything beside the 3D view is a panel in a group. A group stands in the left column, in the right column, along the bottom of a workspace that has a bottom panel, or floats over the view. In Build the panels are Parts at the left, and Colours, then Model, Steps, Parts list and Info as tabs of one group, then Details at the right.
- A group with one panel has a header with the panel's name and its summary (the current colour, the selection); a group with several has a tab for each. The header holds a fold button, on the top group of a column a button that shrinks the column to icons, and a menu.
- Dragging a header moves its group; dragging a tab moves that panel alone. A line shows where it will land in a column, the whole header lights up when it will become a tab there, a strip lights up at an empty side, and an outline over the view shows where it will float. Esc during the drag puts nothing anywhere. With a finger the drag starts after a short hold. The 3D view changes size at most once, when the drag ends; dragging a column's edge shows a line and applies it at the end for the same reason.
- Shrunk to icons, a column is a strip with one button per panel. A button opens its panel over the view beside the strip; the button again, Esc, or a press anywhere else closes it. The strip's first button opens the whole column.
- A floating group moves by its header, is sized from its corner, comes to the front when pressed, and always stays inside the work area.
- One group in a column takes the height the others leave: a group with a list, shared between them when there are several. The rules of 1.2 for heights hold for every column: whole rows, shrink first, then fold for lack of room, the last opened folded last, and never the group being typed in.
- The Window menu lists the panels of the open workspace, with a mark on those in view. Choosing one that is not in view shows it: unfolded, in front of its tabs, its column brought back. Choosing one in view hides it.
- Lock Panels keeps every group where it is and its size; folding, tabs, hiding and showing still work. Reset Panels puts the open workspace's panels, heights and column widths back as they were at first.
- Everything has a way without a drag. The panel menu (the button, a right click on a header or an icon) has Move Up, Move Down, Move to Other Side, Put in Tabs With each other group, Move Tab Left and Right, Take Out of Tabs, Float Over the View, Put Back in Its Column, Shrink Column to Icons, Fold and Hide. With the focus on a panel's name, Alt and the arrow keys move it; the arrows alone go along the tabs.
- Moving a panel moves it as it is: scroll position, typed text, focus and what is drawn in it stay.
- Each workspace has its own arrangement, column widths are shared. It is kept in the window and in the engine's settings (`panel_layout`, checked, at most 32 KB), applied before the first frame, and when the engine's differs it is used from the next start.

### 1.1c A workspace of one's own

Decided in 0.35.0. [the owner's request; our own design, after the Form apps]

- A person makes panels of their own: New Panel in the Window menu, in the small menu after the four workspaces and in Preferences. A panel has a name, an icon, and any of four things: buttons for commands, shown as icons, as icons with names or large; parts, where a press holds the part and a drag takes it to the view; colours, where a press does what a press in the Colours panel does; and a note. It is a panel like every other: it docks, makes tabs, floats, folds and hides, and can be shown in every workspace. It is first shown under the left column of the workspace it was made in, and nowhere else.
- It is edited where it stands. Edit, at the end of its content, in its panel menu and on a right click, brings the name, the icon, the look and an Add button for each kind; Done or Esc ends it. Things are dragged into another order, by finger after a short hold; a press on one offers its name and icon (for buttons), Move Back, Move On and Remove; Alt and the arrow keys move it and Delete removes it. Add Buttons searches the window's commands and the engine's, as Search Commands does, but leaves out the engine's commands that only read, since a button for one would show nothing. A command that needs values opens its form.
- A right click on a command in a menu, in Search Commands, or on a button of the top bar, the step strip or the status bar offers Add to each panel of the person's, Add to a New Panel and Add to the Tool Rail. A part dragged from the Parts panel onto a panel of one's own is added to it.
- Customise Tool Rail shows what is on the rail beside what is not. Rows are dragged up, down and across, with the keys too, or moved by the button on each. Any command can be added, lines divide the groups, the rail stands at the left or the right of the view, and its names can be left out. A right click on the rail takes one tool off or opens this.
- What Shows on the View has a switch each for the tool rail, the selection bar, the view cube, the layout buttons, the display and view buttons, the turn read-out, the stick, the touch keys, the step strip and the status bar, for the workspace that is open. Only what the workspace has is listed. The tool rail is first shown in Build and in Scene and hidden in Animate and Manual; in Scene it holds Select, Move, Turn and whatever the person added, since the other tools change the build. Tool Rail in the View menu is the same switch, which until 0.35.0 was one for the whole window. With the status bar hidden, what it would say is shown for a moment over the bottom of the window, with its button.
- Save Workspace As keeps the panels' places, the tool rail and what shows, under a name, on top of the workspace that is open. Saved workspaces stand in the menu after the four, in the View menu and in Search Commands, where each can be given a key. Choosing one puts it back as it was saved. Changes made in it last until another workspace is chosen, or are kept with Update. The menu's button shows its name while it is open. Choosing one of the four, its own included, brings back what that one had before.
- Saved workspaces are renamed, put in order, deleted, exported and imported in Preferences, Workspace, which also has the person's panels, the panels of the open workspace with a switch each, Lock Panels, the tool rail and what shows. Deleting a panel or a workspace offers to bring it back.
- One file holds workspaces and the person's panels. Importing it adds them and changes nothing already there; what this FormBlocks does not have is left out, and one sentence says how many.
- All of it is kept in the window and in the engine's settings (`my_panels` at most 40 panels and 96 KB, `tool_rail`, `view_shows`, `view_buttons`, `my_workspaces` at most 24 and 192 KB), checked there, and applied before the first frame. A switch of workspace still changes the 3D view's size at most once.

### 1.2 Rules

- Panels are resized by dragging the separators between them; the viewport takes whatever room is left. [S15]
- Decided in 0.5.0, the right column's heights; since 0.31.0 its sections are groups that can stand anywhere (1.1b). Each of its three sections has a header and folds to it with a click on the header or Enter on it: the colour palette's header names the current colour, the details panel's names the selection, and the tab section's header is its tab bar, where a click on a tab opens the section again.
  The tab section is the one that grows: it takes every pixel the palette and the details panel leave, because the list a person is working in is the one that needs rows.
  The palette and the details panel keep the height the person dragged them to, held between a least and a greatest height set in the window's tokens: the palette between its search, hue row and two rows of swatches and a bound past which more height would only show more of a scrolled list, the details panel between its first three rows and all of them; corrected in 0.6.0, both heights move in whole rows of their own content, the swatch rows and the details rows, and neither ever shows part of a row, the room left over going to the tab section.
  The tab section keeps at least its bar, its filter and four rows of the model tree (corrected in 0.6.0 from five rows, which did not fit a 700 pixel window beside the palette's and the details panel's least heights). With the tab section folded the palette grows instead, and with both folded the details panel.
- Built in 0.14.0, the side panels' widths (issue 17). Until 0.14.0 the parts panel and the right column were fixed at 272 and 296 pixels, so the first rule above held only inside the right column. A grip on the inner edge of each now drags its width, from 200 to 800 pixels and never so wide that the viewport falls below its least width. Left and Right move a focused grip by 16 pixels, and a double-click puts the panel back. A wider parts panel shows more part pictures in a row, since the tile grid fits as many columns as its width allows. The widths are the person's setting (`side_widths`), mirrored in the browser's storage so they apply before the first frame. `view.panel_widths` and `view.panel_widths_get` set and read them for agents, and Reset Panel Widths in the command palette puts both back. [issue 17; our own design]
  Dragging a divider changes heights only; nothing in the sections is built again. Double-click on a divider, or Up and Down on it, work as before: back to the default height, or one row of the section's content at a time (corrected in 0.6.0 from 16 pixels, with the whole rows above).
  When the column is too short for every open section's least height (a short window, or the dock at the bottom), the palette and the details panel first shrink to their least heights, and then the one that still cannot fit is shown folded, the details panel before the palette, without changing what the person chose; the section the person opened last is the last to be folded this way.
  Decided in 0.30.0, typing in the column (issue 43). The section holding the text field being typed in is never folded for room, because a folded section loses the keyboard: the other sections give way first, the tab section too, and if nothing else fits it takes the whole column. The field is scrolled into view each time the height changes. When the person leaves the field the column goes back a moment later, and not while a finger or button is down, so nothing moves under it. Menus stay open and stay in place when only the window's height changes, as when an on-screen keyboard closes, and in a dialog the field being typed in stays in view above the keyboard. [issue 43; our own design]
  The heights, the folded sections and the tab shown are kept in the engine's settings (`right_column` until 0.31.0, `panel_layout` since) and restored before the window first paints, so nothing moves when it opens; the window keeps its own copy to restore from, and when the engine's differs (another browser, or the desktop app and a browser on one data folder) the engine's is used from the next start rather than moving the column under the person. [our own design]
- Each side column can be collapsed to a narrow rail and opened again; one key hides both side columns at once for a clear view. [S15; our own design]
- The layout (column widths, collapsed panels, which tab is open) is saved when the window closes and restored at the next start. [our own design]
- The interface is dark by default, and its colours come from a theme that can be changed in preferences. [our own design]
- One model is open per window in 0.x. Opening another model when the current one has unsaved changes asks to save, discard or cancel. [our own design] Changed in 0.21.0: up to 24 models are open at once, one per tab in a row under the top bar, each with its own file, undo history and unsaved state; the engine keeps each tab's working copy in its own store and the open tabs in `open-tabs.json`, so they come back after a restart. Opening a file goes into a new tab unless the tab shown is empty, so nothing open is replaced. Closing a tab with unsaved changes shows it and asks to save, discard or cancel; closing the last tab leaves one empty tab. The change feed carries the tab's id, so a window never applies one tab's changes to another. [our own design, after the Form apps]
- Built in 0.21.0, the home page. The Home button at the left of the tab row (and Mod+Shift+H) covers the work area with a page laid out like the Form apps' home: a side list (Start, Recent models, Examples, the open models, Show at launch, Preferences) and a page with a greeting, Open file and New model, an open-a-model panel naming the formats, recent models as cards with a picture of each, starters (an empty model, a 32 x 32 green baseplate, a 48 x 48 grey baseplate, a 16 x 16 plate) and the parts library's example models. A recent model's picture is taken in the window a moment after it is shown unchanged and kept in the window's storage (16 at most). With Show at launch on, the page opens at start when the tab shown is empty. Esc, Back to building, the Home button or any action closes it. The tab row and the status bar stay in view. [our own design, after the Form apps]
  Decided in 0.35.0, the first choice on Home. The page opens with one large button and four smaller ones, with the pointer's and the keyboard's first stop on the large one. The large button continues: the model in the tab shown when it holds anything, else the last model opened that is still there, with its picture; a person with no models yet gets Build your first model, which starts the guide of 1.3a. The four are New model, Open file, Examples and Ask your agent. Recent models follow, only when there are any, then three baseplates to start on, the examples and Show at launch. Under 900 pixels the side list is a row above the page and its open models, Preferences and grip are left out, since the tab row and the top bar have them; under 700 pixels the large button stands above the four, and cards stand two in a row. [our own design]
- The window title shows the model's file name and a mark while there are unsaved changes. [our own design]

### 1.3 Empty and first-run states

- With no model open the viewport shows a start card with "new model", "open", and the recent files list. [S15] Decided in 0.35.0: an empty tab already is a new model, so the card offers Choose a part, which shows the parts and puts the cursor in their search, Show me how, which starts the guide (1.3a), Open, and the last four files.
- When no LDraw parts library is known, the viewport shows the library card instead: find a library folder already on this computer, or fetch the library, with the address it will come from, its size, its licence and whose work it is shown before anything is downloaded. [S7, S8, S11; our own design]
- "Find a folder" accepts a folder that holds `parts`, `p` and `LDConfig.ldr`; FormBlocks reads it in place and never writes into it. [S59; our own design]
- "Fetch" names the one address it will use, `https://library.ldraw.org/library/updates/complete.zip`, and the size the server reports at that moment. The archive is rebuilt with every release, about monthly, so no stored size is shown; when last measured it was 146,853,687 bytes (about 147 MB), for the archive of 9 November 2026. [S7, S52, S53; our own design]
- The consent text beside the Fetch button reads, with the reported size filled in: "FormBlocks will download the LDraw Parts Library, about 147 MB, from library.ldraw.org and keep it on this computer. The parts are the work of the library's many authors. Each part is licensed under CC BY 4.0, or, for some older parts, under CC BY 2.0 and CC BY 4.0; each part's own file names its author and its licence. FormBlocks fetches nothing else." Under it the card shows the attribution set out in `LDRAW.md`, "The attribution FormBlocks shows". [S54; our own design]
- After a fetch FormBlocks records the address, the size, the server's date, the archive's SHA-256 and the library release, as `LDRAW.md`, "What FormBlocks records", sets out. [S53; our own design]
- Until a library is present, the parts palette shows an empty state that points at the library card, and every command that needs a part answers that no library is installed. [our own design]

### 1.3a The guide, help and keys

Decided in 0.35.0. [our own design]

- First Build Guide (`help.guide`, Help menu, Home, the start card and the help card): five steps done in the app itself: choose a brick, put it down, turn it, change its colour, play the build. A small card stands beside the control of the step with a ring round that control; when there is nothing to point at, the card stands at the top of the view. The step is marked done and the next one shown when the person does it, by whatever way they do it: key, touch key, menu or drag. Do it for me does the step for them. A step done early is skipped when its turn comes.
- Without a parts library a step comes first that points at the library card. The guide never fetches anything and never agrees for the person; it goes on when a library is there.
- The guide starts by itself once, the first time an empty model is shown to a person with no recent models, and never again on that device; it can be started again at any time. Started by hand while a model is open it uses a new tab. It never covers the whole window, never dims it and takes no click outside its own card. Its cross, or Esc in the card, ends it. It steps aside while Home, a dialog or another workspace is shown.
- What Can I Do Here? (`help.here`, F1, the question mark in the top bar): a card for the workspace shown with one or two sentences on what it is for, a way to search every command, four things to try, each a button that does it or shows and rings the panel where it is done, and the few keys or gestures to know. On a phone it is a sheet at the bottom. Esc, its cross or a press outside closes it.
- Keys and Gestures (`help.keys`, the ? key): the keys grouped by what a person wants to do, always the keys as the person has set them and named as the system names them. A press opens it and another closes it; held for longer than 0.4 seconds it closes when let go. With touch as the main way of pointing it opens at the gestures; a button switches between the two and another opens the Keys page of Preferences.
- The words a screen reader hears are the words shown: the guide's text is announced as it changes, the ring and the arrow are not. With reduced motion the ring does not pulse.
- Plain names. These commands have new titles since 0.35.0, with the same identifiers and keys; elsewhere in this specification the older names may still stand. A tool has the name its button in the rail has: Paint (was Brush), Pick Colour (Sampler), Turn Tool (Pivot Tool), Move Tool (Move Handles). Let Go (Step Back, which read as going back a building step), Change What a Click Selects (Next Pick Mode), Nudge Away and Nudge Closer (Nudge Back and Forward), Repeat Parts (Array), Group as Submodel and Ungroup Submodel (Pack into a Submodel and Unpack Submodel), Keep This View for the Step and Forget the View of the Step (Set and Clear Step Camera), Two Views, One Above and Two Views, Side by Side (Split Horizontal and Split Vertical). A refusal says why and no longer ends in the command's identifier.

### 1.4 Edge cases

- When the window is narrower than 1024 pixels both side columns start collapsed; the viewport never gets narrower than 320 pixels. [our own design] Since 0.35.0 they are drawers there (1.1a), and hiding both columns in a wide window has no effect on them.
- A panel never jumps or reflows when its content arrives; it shows a quiet placeholder of the same size until then. [our own design]

### 1.5 Commands

| Id | Window | Kind |
| --- | --- | --- |
| `view.panel` (name, open or closed) | View menu, rail buttons | settings [our own design] |
| `view.clear` (all side panels hidden or back) | View menu, key | settings [our own design] |
| `view.layout_reset` | Window menu, panel menu, command palette: Reset Panels (Reset Right Column until 0.31.0), a window command that puts the open workspace's panels back; not an engine command | settings [our own design] |
| `view.panelsLock` | Window menu, panel menu, command palette: Lock Panels, a window command since 0.31.0; not an engine command | settings [our own design] |
| `panel.<id>` | Window menu, command palette: one window command per panel since 0.31.0, showing it or hiding it when it is in view; not engine commands | settings [our own design] |
| `view.toolRail` | View menu, command palette: Tool Rail, a window command since 0.30.0 that shows or hides the tool rail; not an engine command | settings [issue 43; our own design] |
| `app.state` (what is open, library status, version) | none; status bar uses it | reads only [our own design] |
| `tabs.list`, `tabs.new`, `tabs.switch` (id), `tabs.close` (id, discard), `tabs.next`, `tabs.prev` | tab row, Window menu, Mod+T, Mod+Shift+W, Mod+Alt+Right and Left; built in 0.21.0 | reads only, file [our own design] |
| `model.examples` | home page Examples; built in 0.21.0 | reads only [our own design] |
| `app.home` | Home button, Window menu, Mod+Shift+H; a window command since 0.21.0 | none [our own design] |
| `help.here`, `help.guide`, `help.keys` | the question mark in the top bar, Help menu, F1 and ?; window commands since 0.35.0 (1.3a) | none [our own design] |
| `workspace.show` (name: build, scene, animate or manual) | the switch in the top bar, View menu, Mod+1 to Mod+4 (window commands `workspace.build`, `workspace.scene`, `workspace.animate`, `workspace.manual`); decided in 0.31.0; refused when no window is open | reads only [our own design] |
| `workspace.export` (path ending in .json, name of one saved workspace) | Window menu and Preferences, Workspace: Export Workspaces (window command `workspaces.export`); decided in 0.35.0; an agent may write only in the folders granted to it | changes files [our own design] |
| `workspace.import` (path) | Window menu and Preferences, Workspace: Import Workspaces (window command `workspaces.import`); decided in 0.35.0; adds, never changes or removes; answers how many were added, were already there and were left out | settings [our own design] |

- From the command line the panel commands change the layout the window will use at its next start or, when a window is running, the live layout. [our own design]

## 2. The parts palette

### 2.1 What the person sees

- A search box at the top of the palette. [S16, S19]
- Under it, a switch between four lists: Categories, Favourites, Recent, and Hidden (the last appears only when something is hidden). [S16, S17, S18, S20; our own design] Changed in 0.35.0: Hidden is a button in the row below, there only when something is hidden, so the switch is one row. [our own design]
- In Categories, a list of category names, each opening to a grid of part thumbnails. [S14, S16] Since 0.35.0 each name has a small picture of a usual part of that category (`sample` in the answer of `/api/parts/categories`: the 2 x 4 or 2 x 2 size where there is one, else the part with the shortest description), drawn when its row comes into view. [our own design]
- Since 0.35.0 the search box shows an example of what can be typed, and the line at the foot says how to place a part until one is pointed at; then it names the part first and its number after. [our own design]
- A size control with three thumbnail sizes. [S16]
- A switch that shows or hides printed and stickered parts; they are hidden by default so the plain shapes are easy to find. [S16; our own design]
- A part counts as printed when a word of its description is one of "pattern", "patterned", "print", "printed", "sticker", "stickers" or "decorated", or its category starts with "Sticker" (so the sticker shortcuts count too). Words are taken as search takes them, case ignored. A number with a pattern suffix whose description names only colours (an assembly in other colours) stays plain. On the 2026-10 library this marks 12,611 of 20,342 listed parts printed. [S5; our own design]
- Pointing at a thumbnail shows its part number, description, category and keywords, and the part's author and licence lines from its own file. [S5, S48; our own design]

### 2.2 Categories

- A part's category is the one named in its file's category line, or else the first word of its description. [S5]
- Categories are listed in alphabetical order; the person can drag a category to another place and the order is kept. [S17]
- A category can be starred; starred categories are listed first. [S17]
- Subparts and primitives are never listed; they are pieces of parts, not parts. [S1, S5]
- Files whose description marks them as special are not listed: alias parts (another number for the same shape), moved and obsolete parts, third-party parts and physical colour parts. Search still finds them when their number is typed exactly. [S5, S9, S48; our own design]
- A moved part is shown under its old number with a pointer to its new one; picking it picks the new part. The index follows every move, so typing `3023` finds the 1 x 2 plate, whose shape is now in `3023b`. A model that names the old number keeps that name when it is opened and saved, and is drawn and seated through the move. [S48, S61; our own design]
- Within a category, parts are sorted by description in natural order, so "Brick 1 x 2" comes before "Brick 1 x 10". [our own design]

### 2.3 Search

- The list filters on every keystroke. [S19]
- A search matches the part number, the words of the description, the keywords and the category. [S5, S19]
- Word order does not matter: "plate round" and "round plate" find the same parts. [S19]
- A size may be typed with or without spaces: "2x4", "2 x 4" and "2 by 4" are the same. [S19; our own design]
- Runs of spaces count as one, in what is typed and in the library's descriptions alike, since descriptions carry extra spaces (the 2 by 4 brick's description has two spaces before each number). [S61; our own design]
- Ranking: an exact part number first, then numbers that start with what was typed, then parts whose description holds every word, then parts that match only through keywords or category. Within a rank, shorter descriptions first, then by number. So "brick 2 x 4" lists part 3001 first. [S9, S19; our own design]
- The search covers every list: typing while Favourites is shown searches only favourites. [our own design]
- Ctrl+F (Cmd+F on macOS) puts the cursor in the search box from anywhere in the window. [S19]
- When nothing matches, the palette says so and suggests fewer words, a different word for the shape, or browsing the categories. [S19]

### 2.4 Favourites, recent and hidden parts

- A star on any thumbnail adds the part to Favourites; the star again removes it. [S17, S21]
  Decided in 0.31.0: the mark of a favourite, on parts, categories and colours, is a flame in place of the star, an outline when off and filled in the accent when on, and the words say favourite, never star. The S key and the commands stay. [our own design]
  Decided in 0.42.0: on a part's thumbnail a favourite at rest has a small dot in the accent at the corner; the flame is there while the thumbnail is pointed at or highlighted, smaller on small thumbnails. A flame on every favourite covered the part. [our own design]
- Recent lists the last thirty parts placed, newest first; a pin keeps a part at the top. [S20; our own design]
- A part can be hidden from the palette; Hidden lists such parts and restores them one at a time or all at once. [S17, S18]
- Favourites, recent and hidden parts belong to the person, not to the model: they are kept in the app's settings and are the same for every model. [our own design]

### 2.5 Thumbnails

- Each thumbnail is a small picture of the part drawn by the engine from the library, from the same corner angle for every part, in a neutral light grey. [our own design]
- A thumbnail is drawn once and kept on disk; it is drawn again only when the library is updated. [our own design]
- Until its picture is ready a thumbnail shows a quiet placeholder of the same size with the part number. [our own design]

### 2.6 Picking a part

- Clicking a thumbnail picks the part: a ghost of it follows the pointer in the viewport (section 4). [S16, S22]
- Dragging a thumbnail into the viewport and letting go places it where it is dropped. [S14, S22]

### 2.7 Edge cases

- A favourite or recent part that a library update removed stays listed, greyed, with "not in this library"; it cannot be picked. [our own design]
- After a library update the search index and the thumbnail cache are rebuilt in the background; the palette works from the old index until the new one is ready. [our own design]
- Each list keeps its own scroll position while the person switches between lists. [our own design]

### 2.8 Commands

| Id | Window | Kind |
| --- | --- | --- |
| `parts.search` (text, category, list, limit) | search box | reads only [S19; our own design] |
| `parts.categories` | Categories list | reads only [S5; our own design] |
| `parts.info` (part) | pointing at a thumbnail | reads only [our own design] |
| `parts.thumbnail` (part, size) | thumbnails | reads only; returns a picture file [our own design] |
| `parts.favourite` (part, on or off) | star | settings [S17; our own design] |
| `parts.recent` | Recent list | reads only [S20; our own design] |
| `parts.hide` (part, on or off) | context menu | settings [S17; our own design] |
| `parts.category_order` (names) | dragging a category | settings [S17; our own design] |

- `./formblocks cli parts search "brick 2 x 4"` prints the ranked list as JSON, the same answer as `parts.search`; with `--lines` it prints part number, description and category, one per line, separated by tabs. `--json` is accepted and changes nothing. [our own design]

- Decided in 0.40.0 (issue 51), a calmer palette: the pictures' buttons (star, pin, hide) and their numbers and names are each a switch of the person's, in the palette's menu, and both are on at first. Undo in the palette's bar takes back hiding, showing again, starring and unstarring, last first; it is not the model's undo, because none of these change the model. [our own design]

## 3. The colour palette

### 3.1 What the person sees

- At the top, the current colour as a large swatch with its name and LDraw number. [S23; our own design]
- A row of favourite colours. [S23]
- A row of the colours used in the open model, most used first. [S23]
- Corrected in 0.6.0: the recent colours, the colours used in the model and the favourite colours share one row, whose heading chooses which of the three it shows; three rows with headings did not leave the full list any room in a short right column (1.2). A colour is starred with S on its swatch or a right click on it. [our own design]
- A full list of colours, grouped by finish: solid, transparent, chrome, pearl, metallic, rubber, and the material finishes (glitter, speckle, fabric). [S3, S23]
- Two narrowing controls over the full list: a row of hue families (reds, blues, greys and so on, plus "all"), and a name search in which word order does not matter. [S23]
- Pointing at a swatch shows its name, number, value and finish. [S3; our own design]
- Transparent colours are drawn over a light checker so they read as transparent. [our own design]

### 3.2 Rules

- The colours are the ones the library defines in its colour definitions file; FormBlocks adds none of its own. [S3]
- The two special numbers 16 (the colour of whatever uses the part) and 24 (its edge colour) are never offered as swatches. [S1]
- The current colour is the colour the next placed part gets. [S16, S23]
- Choosing a colour while parts are selected also recolours the selection, as one undoable change. [S23; our own design]
- The brush tool recolours each part it is clicked on with the current colour; dragging across parts with the brush recolours each part the pointer crosses, as one undoable change. [S23; our own design]
- The sampler tool makes the colour of the clicked part the current colour and then returns to the previous tool. [S23; our own design]
- A colour is starred or unstarred from its swatch; favourite colours belong to the person, not to the model. [S23; our own design]
- Recolouring a use of a submodel changes only the parts inside it that are drawn in colour 16; parts with their own colour keep it. [S1]

### 3.3 Edge cases

- A model that uses a colour number the library does not define keeps that number, shows it in the "used in this model" row with its number and a neutral grey, and saves it unchanged. [S3; our own design]
- Colour definitions written inside a model file are kept and saved again; they appear in the "used in this model" row only. [S3; our own design]
- Recolouring a selection that is all in the current colour already changes nothing and adds no undo step. [our own design]

### 3.4 Commands

| Id | Window | Kind |
| --- | --- | --- |
| `colours.list` (group, the finish group; hue, one family named as in 3.1, plural: reds, oranges, yellows, greens, blues, purples, pinks, browns, greys, or all; text) | full list | reads only [S3; our own design] |
| `colours.used` | "used in this model" row | reads only [S23; our own design] |
| `colours.current` (colour) | clicking a swatch | settings [S23; our own design] |
| `colours.favourite` (colour, on or off) | star on a swatch | settings [S23; our own design] |
| `selection.recolour` (colour) | swatch with a selection, brush | changes the model [S23; our own design] |
| `placement.colour` (placement) | sampler | reads only [S23; our own design] |

- Colours are named on the command line by LDraw number or by name, so `--colour 4` and `--colour Red` are the same. [S3; our own design]

- Decided in 0.40.0 (issue 51), favourite colours: they take as many rows as they fill, and `colours.favourites_export` and `colours.favourites_import` write and read them as a small `.json` of colour codes. Importing adds what is missing and keeps the order of what is there. [our own design]

## 4. Placing a part

### 4.1 Pick

- A part is picked by clicking its thumbnail in the parts palette or in Recent. [S20, S22]
- Pressing Enter in the search box picks the first result. [our own design]
- A part can also be dragged from the palette straight into the viewport; it is placed where the button is let go. [S22]
- Decided in 0.6.0: the drop places the part as a click drop would at that point (seated, resting or on the ground, in the current colour, one undo step, selected). No ghost follows the pointer during such a drag, because a browser keeps a drag's data unreadable until the drop; the ghost of 4.2 belongs to a click pick. [our own design]

### 4.2 The ghost under the pointer

- After a click pick, a ghost of the part follows the pointer over the viewport: the part's shape in the current colour, drawn half transparent with a thin outline. [S22; our own design]
- While the ghost is held, the camera can still be orbited, panned and zoomed; while a part is being dragged from the palette, the camera stays still. [S22]
- The rotation keys turn the ghost while it is held (section 5.2). [S22]
- Where the ghost goes depends on what is under the pointer: [S22]
  - over a part with snapping on, it seats on the nearest free compatible connectors within reach, as `CONNECTIONS.md` defines; small marks show the connectors it would join; [S22; our own design]
  - over a part with nothing to seat on, or with snapping off, it rests on the surface under the pointer, moved to the grid step; [S22, S14; our own design]
  - over empty ground, it stands on the ground with its lowest point on the ground plane: with snapping on and anti-studs underneath, seated on the ground's stud lattice (section 7.3); otherwise moved to the grid step. [S22; our own design]
  - decided in 0.4.0: wherever the pointer is, a part never stands inside another part because the point under the pointer was lower than what lies under the rest of it. When the place found at the pointer would cut into another part, the ghost rests instead on the lowest top under its whole footprint where it fits, so a plate held over the open inside of four walls lies across their tops, seated on their studs; with nothing to rest on it keeps the place at the pointer. The rule is `CONNECTIONS.md`, "Resting on what is under the whole footprint". [our own design]
- With the overlap check on, a place where the ghost would overlap another part is not taken: the ghost stays at the last free place it had and its outline turns to the warning colour while the pointer is over the blocked place. [S22; our own design]
- When the pointer leaves the viewport the ghost is hidden and the pick is kept; it shows again when the pointer comes back. [our own design]
- Decided in 0.35.0, the placing hint. While a part, copies or a pasted model are held, or parts are dragged, a short line at the top middle of the view, where the selection bar stands otherwise, names what is held and what to do next: move over the view, then Click to place, R to turn, T to tip, Esc to stop; while dragging, let go to put down, R, Ctrl for no snapping, Esc to put back. Over a blocked place it says that there is no room. The keys are the person's own. With a finger it says Tap, leaves out the keys and has a Stop button. It fades while the pointer is near it, so it never hides the place pointed at, and it says what Paint, Stamp and Pick colour wait for while one of them is on. It replaces the sentence in the status bar. [our own design]

### 4.3 Drop

- A left click, or Space, drops the ghost: the part becomes a placement in the model at the ghost's place, rotation and colour. [S22]
- Corrected in 0.35.0: a click or a tap drops the part where it is pressed, also when the ghost has not been there yet, because a finger has no pointer that hovers. Until then a tap placed nothing, or placed the part where the finger had last been dragged. A tap on the sky places nothing. [our own design]
- After a drop, another ghost of the same part in the same rotation waits under the pointer, so a row of parts is a row of clicks; a preference turns this off. [S22]
- Esc or a right click drops nothing and ends the pick. [S22]
- The new placement goes into the submodel being edited and into the step being shown; when the last step is shown it goes into the last step. [our own design]
- The newly dropped part becomes the selection, so the colour palette and details panel describe it. [our own design]
- Each drop is one undoable change. [our own design]

### 4.4 Edge cases

- Hidden parts are ignored: the ghost neither seats on them nor rests on them. [our own design]
- When the pointer points at the sky, the ghost stays where it last was. [our own design]
- A part with no connectors at all (for example a sticker) is placed on surfaces and the ground by the grid only. [our own design]
- Picking a part that is missing from the library is refused with a message; this can happen only from a stale favourite or the command line. [our own design]

- Decided in 0.40.0 (issue 51), turning in the hand: while a part is held or dragged from a list, the plain arrow keys turn it by a quarter turn, Left and Right about the vertical and Up and Down about the left to right axis. A part is carried from a list by FormBlocks' own code and not by the browser's drag, because a browser sends no keys to the page during its own. [issue 51; our own design]

### 4.5 Commands

| Id | Window | Kind |
| --- | --- | --- |
| `part.place` (part, colour, position, rotation, submodel, step, on) | dropping the ghost | changes the model [S22; our own design] |
| `part.fit` (part, rotation, pointer ray or target placement) | moving the ghost | reads only; answers where the part would go and which connectors it would join [our own design] |

- `part.place` with `on` set to a placement and no position seats the part on that placement's first free compatible connectors, so an agent can build without coordinates: `./formblocks cli run part.place part=3001 colour=4 on=p12`. [our own design]
- `part.place` answers the new placement's id, position, rotation and the connectors it joined. [our own design]

## 5. Moving, rotating, duplicating, deleting

### 5.1 Moving with the mouse

- Pressing on a selected part and dragging moves the whole selection together; pressing on a part that is not selected selects it first and then drags it. [S24]
- While dragged, the selection follows the same rules as the ghost: it seats on connectors, rests on surfaces, or stands on the ground, on the grid step. [S22, S24]
- A part that is seated needs a short pull (six pixels of pointer travel) before it comes loose, so a click does not nudge it by accident. [S29; our own design]
- Letting go of the button puts the selection down; Esc during the drag puts it back where it was. [our own design]
- The parts being moved never seat on each other; they keep their places relative to one another. [our own design]
- A move seats the lowest point of what is being moved: the moved part whose lowest point is lowest (the part pressed on, when it is level with that one) is the part that seats under the pointer by the ghost's rules, and the others follow it, so a stack dragged by its top brick stands on whatever is under the pointer. [our own design]
- Nothing moved with the mouse may end below the ground: when any part of what is being moved, or of copies held under the pointer, would reach below the ground plane, the whole of it is lifted straight up until its lowest point is on the ground. Nudges and typed values stay exact (5.3). [our own design]
- Decided in 0.4.0, where this section was silent: [our own design]
  - The pull counts from the press on any part, seated or not, so a press that moves less than six pixels is a click (6.1) whatever is under it.
  - Shift held at the press adds a part that is not selected to the selection before the drag, and the whole selection moves; without Shift a part that is not selected becomes the selection alone. A press with Ctrl that does not move toggles the part (6.1); one that moves drags with snapping off (7.3) and selects as a plain press does.
  - Alt held at the press on a part copies instead of moving: copies of what would have moved follow the pointer, the originals stay, and letting go drops the copies, which become the selection, as one undoable change ("Duplicate"). Alt with a left drag from empty space still orbits and Shift with Alt still pans (15.1); only a press on a part is a copy.
  - While a selection is dragged, the parts stay drawn where they are and a ghost of each shows where it would go, by the ghost's rules of 4.2: seated with its marks, resting on what is under its whole footprint (`CONNECTIONS.md`, "Resting on what is under the whole footprint"), or on the ground; blocked, the ghosts stay at the last free place in the warning colour and letting go there changes nothing.
  - The engine works out every place: the window sends the pointer's ray on each move and on the drop, and the drop runs the same rule once more, so the parts land where the ghosts were. Each drag is one undo step ("Move"); Esc, or losing the pointer, puts nothing down and adds no step, and the selection the press made stays.

### 5.2 Rotating

- Built in 0.15.0: a part on a ball in a friction socket turns only as far as the socket allows, from the library's own notes (`CONNECTIONS.md`, "Ball joints"). A turn past it, by key, dial or the Details turn boxes, is refused with a sentence in the status bar. The join tool offers allowed ways first. Preferences, Building, Ball socket limits switches the limits off. [S69; issue 17]
- R turns the selection 90 degrees about the up axis, clockwise seen from above; Shift+R turns it the other way. [S24; our own design]
- T tips the selection 90 degrees about the horizontal axis that runs most nearly left to right on the screen; Shift+T tips it back. [S24, S26; our own design]
- Y rolls the selection 90 degrees about the horizontal axis that runs most nearly into the screen; Shift+Y rolls it back. [S24, S26; our own design]
- Holding Alt (Option on macOS) with any of these keys turns by the fine angle instead, 45 degrees unless preferences say 22.5, 15, 5 or 1. [S21, S24, S25]
- Later, decided in 0.3.0: 0.3.0 turns by quarter turns only. `part.rotate` takes whole quarter turns, the ghost turns by quarter turns, and the fine angle, its preference (17.2), Alt with R, T and Y (18.2) and the pivot tool below are not built yet; the details panel shows a part's angles but does not take typed ones. [our own design]
- The keys turn the selection about its centre. When the selection was seated and the turned selection still fits the same connectors (a 2 by 4 brick turned half way round), it stays seated; otherwise it lifts free. [S24; our own design]
- The rotation keys work on a held ghost and during a drag as well as on a still selection. A held ghost or a dragged selection turns about the connector it is held by, not about its centre, so it stays under the pointer, and the snap then runs again; `CONNECTIONS.md`, "Rotation", defines the point and axis. [S22, S24; our own design]
- The pivot tool turns about a chosen point instead: the person clicks a connector or a point on a part to set the pivot, then drags around a dial or types an angle; the drag moves in fine-angle steps and Shift frees it to whole degrees. [S25; our own design]
- With the overlap check on, a turn with the mouse stops at the last free angle; a turn by key that would overlap is refused with a message. [S25; our own design]
- Decided in 0.5.0, turning with the pointer, which replaces the quarter turn limit of 0.3.0 above: [our own design]
  - The pivot dial shows whenever parts are selected with the select tool, nothing is held and nothing is dragged: one ring lying flat about the up axis through the selection's pivot, a little wider than the selection. One ring and not three, because a turn about the up axis is the turn that leaves a part standing where it can seat, it is by far the most common, and three rings around a small selection cover the parts a press would take hold of to drag. J, the pivot tool, shows all three rings, about LDraw's X, Y and Z through the pivot, each in its own colour; J again, or Esc with no drag, goes back to the one ring. The rings are drawn in the viewport, so they appear and go without moving anything else in the window.
  - The pivot is the centre of the box around the selected parts' shapes as they are placed. When the selection is one part joined by a hinge connector (`CONNECTIONS.md`), the pivot is the hinge's axis: the dial shows that one ring, about the hinge axis through the hinge, in place of the others. The engine answers the pivot (`part.pivot`); the window draws what it is told. Corrected in 0.7.0: the readout and the status bar name what the part turns about, the pin, the axle, the bar or the hinge, which `part.pivot` gives as the axis's `joint`.
  - Corrected in 0.13.0 (issue 17, [S66]): a box around the whole shape puts the pivot off a part with a clip, a bar or a slope sticking out, so the rings sat off the brick and a turn about the up axis swung it off the stud it stood on. When the selected parts stand on studs, of other parts or of the ground, the pivot's X and Z are the middle of the studs they stand on and only its height is the middle of the box; a turn about the up axis then keeps them over those studs. With no such studs it is the box's centre as before. R, T and Y, and `part.rotate` with no point, turn about the same pivot. When the selection hangs on one ball joint, the pivot is the ball's centre with all three rings (`kind` "ball"). A dot marks the pivot in the middle of the dial: dragging it, with the left or the middle button, moves the pivot, across in steps of 10 LDU when the view looks down on the dial and up and across in steps of 10 across and 4 up when it looks from the side, Shift for single LDU; the moved pivot stays for turns of the same selection, as a clicked one does. With the pivot tool on, a middle click on a part sets the pivot there as a plain click does; otherwise a middle click still moves the focus point (15.3). `part.pivot` takes the point as `at`. [S66; our own design]
  - Pressing on a ring and dragging along it turns the selection about the ring's axis, in steps of the angle step; Shift held frees the turn to whole degrees. The selected parts turn in place in the viewport while dragged, with the angle turned in the status bar. Letting go sends one `part.rotate` with the axis, the point and the angle, which is one undo step ("Rotate"); Esc during the drag, or losing the pointer, puts the parts back and adds no step.
  - The angle step is one setting of 90, 45, 22.5, 15, 5 or 1 degrees, 90 at the first start, shown in the status bar beside the grid step; A goes to the next value and, since 0.13.0, Shift+A to the one before, and a click on it opens a list of the six to choose from (corrected in 0.13.0; it went to the next value before); it is the person's setting, like the grid step. It takes the place of the fine angle: Alt with R, T or Y turns by the angle step. 90 comes first because a quarter turn leaves a part where its studs can seat again; finer steps are a choice.
  - The engine decides every turn's result. A turn, by the pointer, by the keys or by `part.rotate`, never leaves what turned below the ground: when the turned parts' lowest point would be below the ground plane, the whole selection is lifted straight up until it rests on it, or, when it was already lower, until it is no lower than it was. Corrected in 0.13.0: the lowest point is measured on the part's own shape in LDraw's axes; before, the shape was read upside down, so a part tipped on the ground was lifted by the wrong height, up to its whole height at half a turn, and seemed to jump while the dial turned it [S66]. A turn about a hinge or a ball joint is never lifted, which would pull the part off its hinge: the ground stops it as a part would, and the dial stays at the last free angle. With the overlap check on, a turn that would put a turned part into a part that does not turn is refused with a message naming the parts, as a move is; while dragging a ring, the engine is asked once for each step reached, not for each pointer move, and the parts stay at the last free angle in the warning colour until the pointer comes back to a free one.
  - Snapping turns a part only to square it up (7.3, corrected in 0.13.0), and a turn does not seat a part: a turned part keeps the place the turn gives it. Rotation matrices of quarter turns stay exact: four quarter turns give back the same file, byte for byte (`LDRAW.md`, "Numbers FormBlocks writes").
  - With the pivot tool on, a plain click on a part sets the pivot there: on the connector (a stud, say) within 8 LDU of the point clicked, else on the point itself, with the three rings; the point stays for turns of the same selection, and a new selection, leaving the tool or a click on no part goes back to the centre. Shift and Ctrl clicks still change the selection. `part.pivot` takes the click's pointer ray for this.
  - Decided in 0.6.0, typing an angle: the dial's angle readout is a field at the bottom centre of the viewport, there from the first paint and shown while the dial is. It reads the angle turned and the axis a typed angle turns about, the axis of the ring last dragged, the up axis until one is. A click on it, or a digit, a minus or a point pressed while the pivot tool is on, starts typing; Enter turns the selection by exactly that many degrees about that axis through the pivot, with one `part.rotate` and one undo step, under the ground and overlap rules above; Esc leaves the field and nothing turns. `part.rotate` with `angle`, `about` and `axis_vector` turns by any angle about any point and axis from the command line and MCP tools.
- Decided in 0.24.0 (issue 31), the transform space: a switch in the status bar, Absolute or Relative, and the keys Shift+M (beside M, which shows the move handles; L is the join tool), choose the axes the dial's rings and the move handles' arrows and squares follow. Absolute is the model's X, up and Z, as before. Relative is the axes of the last selected part as it is turned, so a part tipped 30 degrees is turned and moved along its own length and across it; with no turn the two are the same. It is the person's setting (`transform_space`, `absolute` or `relative`), absolute at the first start. A hinge's one ring is the hinge's axis in both. [issue 31; our own design]
- Decided in 0.24.0 (issue 31), the floor: a switch in the status bar, Floor on or off, decides whether the ground stops parts. On, the rules above hold: nothing moved or turned ends below the ground, a turn lifts the selection to rest on it, and a turn about a hinge or ball stops at the ground. Off, the ground is only a surface to set parts on: a turn is never lifted, so the pivot no longer rises and falls while a ring is dragged, a turn about a ball or hinge is never stopped by the ground, and dragged parts may go below it. The ground is never an overlap with the overlap check off, either way. It is the person's setting (`floor`), on at the first start. [issue 31; our own design]
- Decided in 0.24.0 (issue 31), a pivot that is kept: a pivot the person moves, by dragging the dial's dot with the left or middle button or by a click with the pivot tool, belongs to the last selected part and is kept with it: in the model, through undo, in its file (`LDRAW.md`, "The project file"), in its copies, duplicates and pasted copies, and for a use of a submodel, the group's pivot. Selecting other parts and coming back finds it where it was left; the part's own row of the Details panel has Reset Pivot, which forgets it (`part.pivot_reset`). Setting it is one undo step ("Set Pivot"). [issue 31; our own design]
- Decided for issue 33, moving the pivot along one axis: with the pivot tool on and the move handles off, the dial's dot carries three short arrows, along X, up and Z in their axis colours (the part's own axes when the transform space is relative). Dragging one, with the left or the middle button, moves the pivot along that axis only, in the grid step of the status bar (stud 20 LDU across and 8 up, plate 10 and 8, fine and free 1 or finer), Shift for single LDU; changing the grid step while dragging (G) re-snaps the drag at once. Dragging the dot itself now follows the grid step too, in place of the fixed 10 across and 4 up. The status bar says how far along which axis, in what step, and where the pivot is. The Details panel has a Pivot row with X, Y and Z fields in LDU (LDraw axes), showing the last selected part's pivot; a typed value moves it there exactly, as one "Set Pivot" undo step. A kept pivot is also written in `.ldr` and `.mpd` files (`LDRAW.md`, "FormBlocks' own lines"), so it survives a save in LDraw and reopening. [issue 33; our own design]
- Decided in 0.37.0 (issue 47), the Pivot Tool: since 0.35.0 the tool with the three rings is the Turn Tool, and only Reset Pivot still said pivot, so people who wanted to move the pivot found the command that forgets it. `edit.movePivot` (N, Pivot in the tool rail after Turn, in Scene too, the Edit menu and the right-click menu) moves the pivot and nothing else. While it is on there are no rings and no move handles: the dot and its three arrows stand at the pivot, a click or tap on a part sets the pivot there as with the Turn Tool, and a plain drag beside the dot turns the view, so a finger that misses the dot cannot move a part. With nothing selected a click chooses the part. A sign at the top of the view says what to do, then where the pivot is while it moves and after, and has Reset Pivot and a button that ends the tool; Esc, V, N again or another tool end it too. Elsewhere in this specification "pivot tool" is the Turn Tool. `part.pivot_reset` on parts with no kept pivot changes nothing, adds no undo step and answers an empty `reset`; the window then says that the part already turns about its own middle or joint and names the Pivot Tool. A click with either tool that meets no part leaves the pivot where it is. [issue 47; our own design]
- Decided in 0.24.0 (issue 31), several parts selected turn about the last selected one: its kept pivot when it has one, else its own pivot by the rules above, and the move handles stand there too. Before, they turned about the middle of the box around all of them. A selection made by a box or a kind (6.1, 6.2) counts the part nearest the box's last corner, or the first in the list, as last. [issue 31; our own design]

### 5.3 Nudging and exact values

- The arrow keys move the selection one grid step along the horizontal axis nearest to the screen's left and right (Left and Right) or into the screen (Up and Down). [S26; our own design]
- Shift+Up and Shift+Down move the selection one grid step up or down. [S14; our own design]
- Decided in 0.30.0 (issue 43), how far Nudge Up and Nudge Down go is a setting of its own, `lift_step`, in Preferences, General: `grid`, the first value, follows the grid step (8 LDU, one plate, at Stud and Plate); `plate` is always 8 LDU; `half_stud` is 10 LDU, half a stud, as the ticket asked, which leaves parts between plate heights; `brick` is 24 LDU. It holds for the keys, the touch keys and every other way to run the two commands, never for a nudge by one LDU, a drag or a typed value. [issue 43; our own design]
- Holding Alt with any nudge key moves by one LDU whatever the grid step. [S26; our own design]
- Decided in 0.8.0: Ctrl with Left and Right turns the selection or the held part a quarter turn about the up axis (anticlockwise and clockwise seen from above), and Ctrl with Up and Down tips it a quarter turn about the screen's left to right axis; Ctrl+Shift with the same arrows turns or tips 45 degrees. A switch on the Keys page, "Arrow keys turn parts", swaps the two: the arrows turn, Shift with an arrow turns 45 degrees, Ctrl with an arrow nudges and Ctrl+Shift with Up or Down nudges up or down. The switch writes ordinary changed keys, so each key can still be changed alone afterwards. [our own design]
- Corrected in 0.13.0 (issue 17, [S66, S67]): Ctrl+Shift with an arrow, and Shift with an arrow under the switch, turn or tip by the angle step instead of a fixed 45 degrees, so they turn a quarter turn until a finer step is chosen and 45 degrees with A once; their titles say "by the Angle Step". The switch is also the command Arrow Keys Turn Parts, in the command palette, so it can be found and given a key without opening the preferences. [S66, S67; our own design]
- M shows move handles on the selection: three arrows along the model's axes; dragging one moves the selection along that axis only, in grid steps. [S14, S26]
- Decided in 0.8.0: the move handles also carry three small squares, one in each of the planes X and up, Z and up, and X and Z, coloured as the axis the plane stands across; dragging a square moves the selection in that plane only, each axis in its own grid step, as one undo step. A square seen edge on cannot be taken. While the handles are shown the pivot dial shows its three rings, as the pivot tool does, so one key gives moving along, moving in a plane and turning about all three axes. [our own design]
- Decided in 0.30.0 (issue 43), the size of the move handles and the turn dial is a setting, `handle_size`, 50 to 250 percent of the first size: arrows, squares, rings, line widths and the pivot dot grow and shrink together, at once and without drawing the view anew. Until the person chooses (null) it is 100 with a mouse and 150 on a touch screen. When they would reach past the view, all are drawn smaller together so they stay inside it, down to 64 pixels; a pivot that is itself out of view changes nothing. A mouse takes hold within 9 pixels, more when the handles are larger than 100 percent; a finger within at least 22. A finger that taps a part beside a ring or an arrow, without dragging, selects the part. [issue 43; our own design]
- The details panel shows the position and rotation of a single selected part as numbers; typing a value moves or turns it exactly. With several parts selected the fields show the selection's centre and typing moves them together. [S15; our own design]
- Decided in 0.35.0: every row of the details panel names its unit (LDU or degrees), and a line under the rows, or the row's tooltip when the panel is short, explains the row pointed at or typed in; at first it says that 20 LDU is one stud, 8 a plate and 24 a brick, and that up is minus. The pivot is the last row. [our own design]
- Built in 0.7.0: the turn is three angles in degrees, about X, then Y, then Z of LDraw's axes, each from -360 to 360. A typed turn is one `part.rotate` about the part's own origin (about the middle of several parts that share one turn), so it follows every rule of a turn and is refused into another part with the overlap check on; several different turns, or a mirrored matrix, cannot be typed. The colour is chosen from the library's colours in a list, one `part.recolour` of the selection. [S15; our own design]
- Nudges and typed values ignore connectors: the selection goes exactly where it is sent, and the overlap check still applies. [our own design]

### 5.4 Duplicating

- Ctrl+D (Cmd+D on macOS) duplicates the selection as a ghost under the pointer, which is dropped like any ghost; after a drop another copy waits until Esc. [S27; our own design]
- Decided in 0.3.0, until the window drags a selection (5.1): Ctrl+D copies the selection one grid step across along X (20, 10 or 1 LDU, by the grid step of 7.2), with the originals' colours and rotations, as one undoable change, and the copies become the selection, so the arrow keys or the details panel then put them where they belong. The engine already answers the ghost form for agents (`part.duplicate_at_ray`); the window moves to it with the drag. [our own design]
- Decided in 0.4.0, now that the window drags: Ctrl+D holds copies of the selection under the pointer, one ghost per part, placed by the same rules as a dragged selection (5.1); a click or Space drops them as one undoable change through `part.duplicate_at_ray`, another set of copies of the same parts then waits under the pointer, and Esc or a right click stops. The copies appear at the pointer's first move. Uses of submodels cannot be held this way (they have no connectors to seat by), so a selection of uses alone keeps the one grid step copy of 0.3.0. [our own design]
- Built in 0.14.0, Duplicate in Place (issue 17): Ctrl+Shift+D (Cmd+Shift+D), or the right-click menu over a part, copies the selection exactly where it stands, overlapping the originals even with the overlap check on. The copies become the selection, ready to be dragged, moved by the arrows or the details panel, or joined with the join tool (5.6a), which lines a chosen connector of the copy up with one on another part. It is `part.duplicate` with no `delta`, one undo step. [issue 17; our own design]
- Decided in 0.14.0 so that such a copy can be moved at all with the overlap check on: a move or turn of a part that already overlaps another is refused only for overlaps it makes deeper, by the check's own depth, or makes new. A copy can be walked off its original a grid step at a time, but not into a third part, and not back onto the original once clear. A dragged selection is placed by the drop rules (5.1) and is checked only where it lands. [our own design]
- The stamp tool (key C) does the same from a click: clicking a part, or dragging a box, picks up a copy as a ghost; with a selection already made, choosing the tool picks up a copy of it at once. [S27]
- Copy, cut and paste use the usual keys. Paste brings the copied parts in as a ghost under the pointer rather than on top of the originals. [S28; our own design]
- The clipboard holds the copied parts as LDraw lines, so parts can be pasted between FormBlocks windows and into any text editor, and LDraw lines copied from elsewhere can be pasted in. [S1; our own design]
- Duplicates keep the colours and relative positions of the originals; a duplicated use of a submodel is another use of the same submodel, not a new submodel. [S30; our own design]
- Decided in 0.24.0 (issue 31), copies keep their pivots: a part or a use with a kept pivot (5.2) gives each copy, duplicate and pasted copy the same pivot in its own axes. [issue 31; our own design]

### 5.4a Mirror copy (0.24.0)

- Mirror Copy (Ctrl+Shift+M is taken by the manual; it is in the right-click menu, the Edit group of the command palette and the context row, `part.mirror`) copies the selection mirrored left to right across a plane through the last selected part's pivot: across X by default, so a left wing becomes its right wing beside it, or across Z. The copies become the selection, one undo step ("Mirror Copy"). [issue 31; our own design]
- A part that has a mirror image in the library is swapped for it: two parts whose descriptions are the same but for Left and Right (or Right and Left) are each other's mirror image. Every other part is assumed to be its own mirror image across its own X axis and is copied turned, so a brick, a plate or a round part stays the same part. A part that has neither, one whose shape is handed but whose description names no side, is copied turned and listed in the answer as "not mirrored, no counterpart found", so the person can swap it by hand. No mirror data is taken from any other program or its files. [issue 31; our own design]
- Mirrored placements stay proper turns (no mirrored matrix), so every copy seats, snaps and exports as a part placed by hand would. [our own design]
- Decided in 0.6.0, the clipboard: copy writes one LDraw part line (type 1) per selected placement as a saved file writes it, and the engine also keeps the last text copied, so the command line and agents, which have no system clipboard, can paste without giving it. Paste reads only the part lines of any LDraw text, refuses a name that is neither in the library nor a submodel of the model, and holds the parts under the pointer as Ctrl+D holds copies (5.1, 5.4): the lowest of them seats by the snap and the rest keep their places relative to it, R, T and Y turn them, a click or Space drops them as one undo step ("Paste"), another set waits until Esc. Uses of submodels alone cannot be held, as for Ctrl+D, and are pasted where their lines put them, moved by an offset. [our own design]

### 5.5 Deleting

- Delete (Backspace on macOS) removes the selection. [S28]
- Removing every part of a step leaves the step in place, shown as empty, until the person deletes the step. [our own design]
- Deleting the last use of a submodel keeps the submodel in the model tree, marked unused; it is dropped only when the person deletes it there. [our own design]

### 5.6 Edge cases

- A selection can only be moved within the submodel being edited; a use of a submodel moves as one piece. [S30]
- Moving, turning, duplicating and deleting are each one undoable change, however many parts they touch. [our own design]
- A typed position outside plus or minus one million LDU is refused. [our own design]

### 5.6a Joining two connectors

- Built in 0.13.0 (issue 17, [S66]): L, or its button in the tool rail (the top bar until 0.30.0), starts the join tool. While it is on, pointing at a part rings its connectors in the viewport: free ones in the up axis colour, ones something already joins smaller and grey, and the one nearest the pointer larger in the selection colour. A click picks that connector as the one to move; the rings then show only the connectors of other parts that join its kind, and a click on one of them joins the two: the part moves, with the selection when the selection holds it, turned as little as joining needs, and is set down so the two connectors meet. One undo step ("Join"). Esc after the first click picks again; Esc with nothing picked, V or another tool ends it. A left drag in the tool draws a box selection and never moves a part. [S66; our own design]
- With a connector picked, pointing at a connector that fits shows the moved parts as see-through ghosts where the join would put them, in the warning colour, with the parts named in the status bar, when the overlap check would refuse it (`part.join_fit`, reads only). The join tool is also in the viewport's right-click menu over a part, beside the pivot tool. [S66; our own design]
- Most pairs join more than one way round: a stud in an anti-stud four ways, a hinge or pin either end round, a ball any of the 24 square ways. While the preview shows, Left and Right go to the next and previous way, and the click joins that one; the status bar says "Way 2 of 4". Ways that cut into nothing and stay above the ground come first, then the smallest turn, so the first way shown is the likely one. `part.join` and its preview take `way`. [S66; our own design]
- New parts joined: picking a part in the parts palette while the join tool is on does not hold a ghost; the picked part becomes the part to place. Pointing at a connector of a placed part shows the new part, see-through, joined there by its connector nearest the middle of its footprint (an anti-stud for most parts); Up and Down join it by another of its connectors that fits, Left and Right choose the way, and a click places it, in the step shown, selected, one undo step ("Place"). The tool stays on with the same part, as a held part waits for another drop. Pressing L while holding a part from the palette starts the tool with that part. `part.place_joined` and `part.place_joined_fit` do the same for the command line and agents. [S66; our own design]
- Show Connection Points (Shift+L, Search Commands, the right-click menu over empty space, or the row on the Building page of Preferences) rings the connectors of the part under the pointer whenever the select tool is pointing, not only in the join tool; it is the person's setting `show_connectors`, off at the first start. [S66; our own design]
- How the turn is chosen: the moving connector's axis is brought onto the other connector's axis, the way round that kind of pair joins, by the smallest turn; then, about that axis, the part is squared to the other part, by the quarter of a turn nearest to where it already stood, and the pair's own mate sets the last small move (a clip's place along a bar, say). A ball joins a socket with no turn at all, only moved so the centres meet. With the overlap check on, a join that would put the moved parts into others is refused with a message naming them, and nothing moves. A pair of kinds that do not join is refused. [our own design]
- `part.connector_at` answers the part a pointer ray meets with its connectors, where they are, whether each is free and which is nearest, and, given a kind, which of them join it; `part.join` makes the join from the command line and MCP tools by placement ids and connector indexes. [our own design]

### 5.6b Building in bulk (0.16.0)

- Build Tools (Shift+B, a tool rail button, Array, Stack and Chain in a part's right-click menu) is a panel at the top left of the viewport with five tabs: Array (row, grid, ring), Stack, Chain, Wall and Check. It is built once and kept; its tabs and fields are shown and hidden in place. The status line holds room for three lines so its sentences do not move the footer. [our own design]
- Every tool previews as ghosts through its engine `_fit` command, re-asked 140 milliseconds after the last change of a field or of the selection, with blocked copies in the warning colour. Build runs the command, one undo step, and the copies become the selection. [our own design]
- With the overlap check on, a copy is blocked by an existing part, or by an earlier copy of the same build, that it cuts into; parts joined to it (a copy seated on another's studs) do not block it. A build with a blocked copy is refused unless the person asks to leave the blocked copies out. At most 500 copies go in one build. [our own design]
- A chain repeats one relative pose: the first link is joined to the part as `part.place_joined` would join it, the optional bend turns it about the joint's axis through the joint, and every later link takes the same pose relative to the one before. The connector pair is the person's choice from `build.chain_pairs`, the farthest-apart pair when none is chosen. [our own design]
- A wall's courses are a stud-to-anti-stud rise apart. Running bond shifts the odd courses half a brick and leaves them a brick shorter, so the ends are ragged rather than filled with other parts. The start point is the bottom of the lowest course. [our own design]
- Check reports `model.connections`: joins between placements of the submodel being edited, the groups they make (largest first), and floating parts. A floating part is in a group none of whose parts stands on the ground, or, when nothing stands on the ground, in any group but the largest. A part stands on the ground when its box's bottom is within 0.6 LDU of y 0. [our own design]

### 5.6c Align Hinges (decided in 0.40.0, issue 52)

- Alt+L, or Align Hinges, closes a linkage: the person picks a connector at the loose end and the connector it should meet, and the joints between the two parts turn until they do. It is the join tool with other rules, so it previews, tells the ways and takes Left and Right as that does. [issue 52; our own design]
- What is held rigidly is one piece: every join except a hinge, a pin or axle that turns, a clip on a bar and a ball, and two such joints between the same parts on different lines. The shortest row of joints from one part to the other turns; whatever hangs on a piece goes with it, and no joint is taken apart. [our own design]
- The piece of the row with the most parts stays where it is, or the one built first. [our own design]
- It is refused, with nothing moved, when nothing between the two can turn, when the ends cannot reach (the answer says how near they come), when they would face the wrong way, when a turning piece already closes a loop, and, with the overlap check on, when a part would cut into another. A hinge's limits are not known and not kept. [our own design]
- Commands: `part.hinge_align` changes the model in one undo step; `part.hinge_align_fit` answers the same places for the preview. Up to six ways are answered, the one that moves least first. [our own design]

### 5.6d Flexible parts (decided in 0.40.0, issue 52)

- A flexible part is a recipe: a path and what is drawn along it. FormBlocks makes the shape from the recipe, and the person changes the recipe, never the shape. Ten kinds: hose, ribbed hose, flexible axle, string, rope and an outline of the person's own along a curve; rubber band, flat belt and chain round wheels; any part or submodel repeated along a curve. [issue 52; our own design]
- A curve goes through 2 to 64 points. Between two points it is a cubic with a handle at each end. A handle the person did not touch is worked out from the points on both sides, a third of the way to each. Tension shortens every handle, to a straight line at the most. A point can twist the shape about itself, and the shape turns no more than that along the way. A curve may be closed. [our own design]
- Length kept: the handles grow or shrink together until the curve is that long. With Hang the spans are catenaries that share the length by their distance. A length shorter than the way through the points is refused with the least that would do. [our own design]
- A loop is laid tight round 1 to 32 circles in one plane, in the order given. Each is passed on the inside or on the other side, so a crossed belt and an outside roller are the same thing. A wheel a tight loop does not touch is left out. Where a loop crosses itself, one run goes over the other by its own thickness. Slack lets one run hang, the top one unless the person says the bottom or all. [our own design]
- A wheel is taken from a round part: its middle, the axis it is round about, and half its width; for a gear, 1.25 LDU for each tooth of its name, since a chain lies between the teeth. [our own design]
- A chain's links are straight and all one pitch. The least number that goes round is found, a count that is too small is refused with that number, and what is left over becomes slack until the last joint meets the first. The pitch and the way a link lies come from two of its own connectors that mate with each other, else from its size; both can be set. [our own design]
- Links and repeated parts are ordinary placements in a submodel, so the parts list, steps and exports see them. Laying them again replaces what is in that submodel. A smooth shape is one placement of a part FormBlocks makes, named `fbflex-` and sixteen hexadecimal digits of its recipe's digest; it is in no palette or search, and its description is its kind and length in studs. [our own design]
- In the window: a panel (Alt+F) and, while one flexible part is the whole selection, its points, handles or wheels over the view. A drag shows the new middle line; the shape is made when it ends. A point let go over a connector within 16 LDU joins it, and an end takes its direction. A click on a curve's line adds a point. [our own design]
- It does not follow parts that are moved later, and the overlap check treats it as any part. [our own design]

| Id | Window | Kind |
| --- | --- | --- |
| `flex.make` (kind, colour, ids, points or wheels, the kind's sizes) | Flexible Parts, Make | changes the model |
| `flex.set` (id, whatever changes; ids for other wheels) | the panel's fields | changes the model |
| `flex.point`, `flex.point_add`, `flex.point_remove` (id, index) | points, handles and wheels in the view | changes the model |
| `flex.get`, `flex.plan`, `flex.point_fit` | previews | reads only |

### 5.7 Commands

| Id | Window | Kind |
| --- | --- | --- |
| `selection.move` (by or to, snap on or off) | drag, arrows, handles, details | changes the model [S24, S26; our own design] |
| `selection.rotate` (axis, angle, pivot) | R, T, Y, pivot tool, details | changes the model [S24, S25; our own design] |
| `selection.duplicate` (by, to or on) | Ctrl+D, stamp tool | changes the model [S27; our own design] |
| `selection.delete` | Delete | changes the model [S28] |
| `clipboard.copy`, `clipboard.cut`, `clipboard.paste` (to or on) | Ctrl+C, Ctrl+X, Ctrl+V | copy reads only; cut and paste change the model [S28; our own design] |
| `placement.set` (placement, position, rotation, colour) | details panel | changes the model [S15; our own design] |
| `part.join` (part, connector, to, to connector), since 0.13.0 | join tool, L | changes the model [S66; our own design] |
| `part.connector_at` (pointer ray, kind), since 0.13.0 | join tool, Show Connection Points | reads only [our own design] |
| `part.join_fit` (as `part.join`), since 0.13.0 | join tool's preview | reads only [our own design] |
| `part.place_joined` (part, colour, to, to connector, connector, way, rotation), since 0.13.0 | join tool with a part picked in the palette | changes the model [S66; our own design] |
| `part.place_joined_fit` (as `part.place_joined` without colour), since 0.13.0 | its preview | reads only [our own design] |
| `view.connectors` (on), `view.connectors_toggle`, since 0.13.0 | Show Connection Points, Shift+L, Preferences | settings [S66; our own design] |
| `view.panel_widths` (parts, right), `view.panel_widths_get`, since 0.14.0 | the grips on the side panels' inner edges, Reset Panel Widths | settings [issue 17; our own design] |
| `joint.ball_limits` (on), `part.ball_leans` (ids), since 0.15.0 | Preferences, Building, Ball socket limits; a refused turn's sentence in the status bar | settings; read [S69; issue 17] |
| `build.array`, `build.stack`, `build.chain`, `build.wall` and their `_fit` previews, `build.chain_pairs`, since 0.16.0 | Build Tools panel (Shift+B), its tabs, Array, Stack and Chain in the right-click menu | changes the model, one undo step; previews read [our own design] |
| `model.connections`, `part.free_connectors`, `select.floating`, since 0.16.0 | Build Tools, Check tab | read; selection [our own design] |
| `view.display` `smooth`, since 0.14.0 | Display panel, Surfaces row; Smooth Shading in the command palette | settings [issue 17; our own design] |
| `view.display` `colour2`, `brightness`, `edges`, `grid_colour`, `grid_strength`, `grid_major`, `ground`, `ground_colour`, `cube`, since 0.22.0 | Preferences, 3D space page; More settings in the Display panel; 3D Space Settings in the View menu | settings [our own design] |
| `part.glow` (parts, level 0 to 100), since 0.39.0; `colour` since 0.41.0 | Glow and Glow colour in Details, Glow On or Off in the Edit and right-click menus | changes the model (15.7c) [issue 47; our own design] |
| `material.list`, `material.put`, `material.clear`, since 0.41.0 | Material in Details, Materials... in the Edit and right-click menus | read; changes the model (15.7d) [issue 51; our own design] |
| `part.duplicate` with no `delta` | Ctrl+Shift+D, Duplicate in Place in the right-click menu (0.14.0) | changes the model [issue 17; our own design] |
| `grid.prev`, `angle.prev`, since 0.13.0 | Shift+G, Shift+A | settings [S66; our own design] |

- Agents usually move by naming targets rather than coordinates: `selection.move` and `selection.duplicate` take `on` (a placement whose free connectors to seat on) as well as plain offsets. [our own design]

## 6. Selection

### 6.1 Single, added and box selection

- A click on a part selects that part alone; a click on empty space or the ground clears the selection. [S31]
- Shift+click adds a part to the selection; Ctrl+click (Cmd+click on macOS) adds it if it is not selected and removes it if it is. [S31; our own design]
- Dragging from empty space draws a box. Dragged left to right, it selects the parts wholly inside; dragged right to left, it selects every part it touches. With Shift held, the box adds to the selection; with Ctrl held, decided in 0.4.0, it adds the parts it finds that are not selected, or, when all are, takes them away, as a Ctrl click does. Esc while the box is drawn drops it and selects nothing. [S31; our own design]
- Ctrl+A (Cmd+A) selects every visible part of the submodel being edited; Esc clears the selection. [S28; our own design]
- Ctrl+I (Cmd+I) inverts: every visible part that was not selected becomes selected and the rest are let go. [S31; our own design]

### 6.2 Selection by kind

- The select tool has five pick modes, chosen from a small menu on its button in the tool rail (press and hold, a right click, the mark in its corner, or on a touch screen a second tap; decided in 0.30.0) or cycled with Q: one part, same colour, same part, same part and colour, attached. [S31; our own design]
- Same colour selects every visible part in the colour of the clicked part. [S31]
- Same part selects every visible part with the same part file as the clicked part; a printed version of a part is a different part. [S31]
- Same part and colour selects the parts that match in both. [S31]
- Attached selects the clicked part and every part joined to it through seated connectors, as `CONNECTIONS.md` defines them, however far the chain goes. [S31; our own design]
- In any mode, Shift+click adds what the mode would select to the selection already made, so kinds can be combined. [S31]
- The Select menu offers the same kinds for the selection already made ("same colour as selected" and so on), which is how they are reached without the pointer. [our own design]
- After one use of a kind mode the tool stays in that mode until it is changed; its button shows which mode is on. [our own design]

### 6.3 What the person sees

- Selected parts are drawn with an outline in the theme's accent colour; a part under the pointer gets a fainter outline before it is clicked. [S31; our own design]
- The status bar says how many parts are selected and in how many colours. [S13; our own design]
- Decided in 0.35.0, the selection bar. In Build, while parts are selected, a bar at the top middle of the view says what is selected (the part and its colour, or how many parts and colours) and offers what is done most: Colour, Turn, Tip, Up, Down, Duplicate, Join, Hide, Group (Ungroup for a use of a submodel), Delete and More, which is the context menu. Each runs the command of the same key, named in its tooltip. The bar lies over the view in one place and its width does not depend on the selection, so its buttons never move under the pointer. With less room it gives up what is selected, then the words, then Tip, Up, Down and Duplicate. In a view up to 760 pixels wide it has the top row to itself and the view cube stands below it (15.1b). It is away while a part is held or dragged, while the Hide tool is on and while Play Build is open. Where the touch keys are shown it leaves out what they do. [our own design]
- Colour on the selection bar opens a small panel under it: the colours of the model, most used first, then the solid and the transparent ones, and All colours, which opens the colour palette. A colour recolours the selection and becomes the current colour, as in the palette. [our own design]
- Selected parts are highlighted in the model tree and the steps panel; selecting rows there selects the parts in the viewport. [S31, S33]

### 6.4 Rules and edge cases

- Hidden parts are never selected by a box, a kind or select all. [our own design]
- While a submodel is being edited, only its own placements can be selected; outside it, a use of a submodel is selected as one piece. [S32]
- Changing the selection is not an undo step; undoing a change brings back the selection that went with it. [our own design]
- A selection survives saving and is not written into LDraw files. [our own design]

### 6.5 Commands

| Id | Window | Kind |
| --- | --- | --- |
| `selection.get` | status bar, details panel | reads only [our own design] |
| `selection.set`, `selection.add`, `selection.remove` (placements) | clicks, tree and steps rows | selection only [S31; our own design] |
| `selection.all`, `selection.none`, `selection.invert` | Ctrl+A, Esc, Ctrl+I | selection only [S28, S31] |
| `selection.by_colour`, `selection.by_part`, `selection.by_part_colour` (colour or part, or a placement to copy them from) | pick modes, Select menu | selection only [S31] |
| `selection.attached` (placement) | attached mode | selection only [S31; our own design] |
| `selection.box` (rectangle, direction) | box drag | selection only; window only, since it needs the view [our own design] |

- Selection commands are neither undoable changes nor approval-gated for agents, since they change nothing in the model. [our own design]
- From the command line every command that acts on "the selection" also takes `--parts` with placement ids, so a script never needs to select first. [our own design]

## 7. Snapping and the grid

### 7.1 What the person sees

- A snap switch in the status bar (1.1), lit when snapping is on; S toggles it. [S29; our own design]
- A grid step control beside it with three steps, naming the step; G cycles them. [S34; our own design]
- Corrected in 0.13.0 (issue 17, [S66]): a click on the grid step control, or on the angle step beside it, opens a list of its steps, the one in use marked, to pick from; G and A still go to the next step, and Shift+G and Shift+A go back one. The controls' tips name the keys. [S66; our own design]
- The status bar also shows the pointer's position on the grid. [S14, S15]
- The ground: a plane at height zero with thin lines every stud and stronger lines every ten studs, fading with distance; it can be hidden from the View menu. [S28; our own design]
- Decided in 0.24.0 (issue 31): a Grid switch in the status bar, beside Floor, shows or hides the ground grid in one click, the same setting as the Display panel's ground grid; a hidden grid stays hidden while Play Build plays and in its videos and pictures. [issue 31; our own design]

### 7.2 The grid steps

| Step | Across (X and Z) | Up and down (Y) | Source |
| --- | --- | --- | --- |
| Stud | 20 LDU, one stud | 8 LDU, one plate | [S1, S34; our own design] |
| Plate | 10 LDU, half a stud | 8 LDU, one plate | [S1, S21, S34; our own design] |
| Fine | 1 LDU | 1 LDU | [S34] |
| Free (0.24.0) | none, 0 LDU | none, 0 LDU | [issue 31; our own design] |

- Decided in 0.24.0 (issue 31): Free rounds nothing. A part dragged or moved with the handles goes exactly where the pointer puts it, to a thousandth of an LDU, for positioning that no step allows; a nudge by an arrow key at the Free step moves one LDU, as Alt with an arrow does at any step. Snapping (7.3) still seats parts on connectors when it is on. In a file the step is written `FREE`. [issue 31; our own design]

- Up and down is one plate at both the Stud and the Plate step, because a brick is three plates high: bricks and plates stacked in any mix all land on an 8 LDU grid, and a 24 LDU step would leave a brick on a plate off the grid. [S1; our own design]
- The grid steps move parts only; turns are always a quarter turn or the fine angle (section 5.2), whatever the step. [our own design]
- How the step is applied to a part (which point of the part is rounded) is defined in `CONNECTIONS.md`, "The grid fallback". [our own design]
- Stud is the step at the first start, so a part set down without seating lands where it could have seated; the last step chosen is remembered. [our own design]

### 7.3 What snapping does

- With snapping on, a part being placed or moved seats where the most of its connectors mate with free compatible connectors within reach of the pointer. The mechanics (which connector pairs are candidates, the reach, how the seat is chosen among them, the test that refuses a seat with a stud standing under a wall, and rotation while dragging) are defined in `CONNECTIONS.md`, "Snapping while a part is dragged", and this section does not restate them. In 0.x the only kinds are studs and the anti-studs that take them. [S29; our own design]
- What the person sees: the ghost or the dragged selection jumps into its seat as the pointer comes within reach, small marks show the connectors that will join, and it stays in that seat while the pointer moves a little, rather than flickering between two equal seats. [S29; our own design]
- Snapping never turns a part. A part seats only in the rotation the person gave it; to seat crosswise the person turns it (R, section 5.2) and the snap runs again. [our own design]
- Corrected in 0.13.0 (issue 17, [S66]): snapping squares up a part that is a little off square. When a part finds no seat in the rotation it was given, and that rotation is within 12 degrees of standing upright, the snap tries again with the part stood upright, keeping its turn about the up axis; and, failing that, with it squared to the model's axes as well. The first of the two that seats is used, so a part tipped a few degrees by hand, or read from a file, seats on studs again, while a part turned 45 degrees about the up axis on purpose keeps that turn. A part further off square than that seats only as given. [S66; our own design]
- The ground acts as an endless plate: with snapping on, it offers a stud at every point of the stud lattice, so a part with anti-studs on its underside stands on the ground seated on that lattice, and parts set down side by side line up stud for stud. [S29; our own design]
- A part with no anti-studs underneath stands on the ground placed by the grid step, as `CONNECTIONS.md`, "The grid fallback", defines. [S34; our own design]
- With snapping off, nothing seats: parts follow the pointer over surfaces and the ground in grid steps only, and may be left floating or overlapping when the overlap check is also off. [S22, S34]
- Holding Ctrl (Cmd on macOS) while dragging turns snapping off for that drag only. [S29; our own design]

### 7.4 What the grid step controls

- How far a part moves for each grid step when snapping is off. [S34]
- How far each arrow key nudge moves, whether snapping is on or off. [S34]
- How a part with no anti-studs lines up on the ground. [S34]
- The grid step does not change where connectors meet: a seated part is exactly seated at any step. [S34]

### 7.5 Edge cases

- Parts read from a file that sit off the grid keep their exact positions; nudges move them by whole steps from where they are, without first pulling them onto the grid. [our own design]
- Hidden parts offer no connectors. [S29]
- When several seats are possible, the one that joins the most connectors wins; then the one nearest the pointer's position; then the one on the part under the pointer; then a fixed order of placements, so the same pointer position always gives the same seat. The exact rule is in `CONNECTIONS.md`, "Choosing the seat". [our own design]

### 7.6 Commands

| Id | Window | Kind |
| --- | --- | --- |
| `snap.set` (on or off) | snap switch, S | settings [S29] |
| `grid.step` (stud, plate or fine) | grid step control and its list, G, Shift+G | settings [S34; our own design] |
| `view.ground` (shown or hidden) | View menu | settings [S28] |
| `snap.toggle`, `grid.next`, `overlap.toggle`, `overlap.nested_toggle`, `angle.next` | S, G, O, the Nested switch, A and their status bar buttons | settings; decided in 0.6.0: a key or a switch asks the engine to flip or step its own setting, so quick presses are taken in order and two presses end where they began [our own design] |

- Snap and grid settings are stored with the model in its project file and in preferences as the default for new models. [our own design]
- Every command that moves or places parts accepts `--snap on|off` for that call alone. [our own design]

## 8. The overlap check

### 8.1 What the person sees

- An overlap switch in the status bar (1.1), lit when the check is on; O toggles it. [S28, S35; our own design]
- With the check on, parts that overlap another part are drawn as wireframe in the warning colour, so the clash can be seen through. [S35]
  Built in 0.5.0 as the nearest the instanced drawing allows: each part of a real overlap (8.2, never a nested or fitted pair) keeps its shape with its faces washed almost to the background and its edges in the warning colour, and is drawn so again whenever the model changes; turning the check off draws it as before. [our own design]
- The tooltip on the switch says plainly that the check is a guide, not a proof that a model can be built. [S35]
- Beside it, a "Nested" switch, also in Preferences as "Report nested pairs", chooses whether nested pairs (8.2) are reported too; off by default, the proposed default awaiting the owner's decision. Built in 0.5.0. [our own design]

### 8.2 Rules

- The check is off at the first start; the last state chosen is remembered. [our own design]
- With the check on, placing, dragging and duplicating never put a part where it would overlap; the part stays at the last free place (sections 4 and 5). [S22, S35]
- With the check off, parts may share space freely. [S35]
- Since 0.5.0 the check compares the parts' real shapes: each part's solid, studs included, is the inside of its triangles filled into cells of 1 LDU, and two parts overlap when their solids share a region thicker than 1 LDU across its thinnest direction.
  Parts that only touch, a stud in the hollow of the part above, and intersections 1 LDU thick or less, which is how near LDraw's own parts come to their neighbours, never count. The box and the slabs of `CONNECTIONS.md`, "The overlap check", stay as the quick first test and as the outline below. [our own design]
- Two parts whose outlines (the box and slabs of `CONNECTIONS.md`) meet but whose solids do not overlap, and which no seated connector joins, are a nested pair: one sits in the other's hollow by design with nothing the connection model knows holding it there, as a rim in its tyre. A pin or an axle seated in its hole is joined through connectors since 0.6.0, so it is a fitted pair (below), not a nested one.
  A nested pair is never an overlap: it never blocks placing, dragging, duplicating or turning, and it is reported apart, as its own kind, so nothing is hidden.
  One setting, "Report nested pairs" (`overlap_nested`), chooses between reporting only real overlaps and reporting nested pairs too; off, reporting only real overlaps, is the proposed default awaiting the owner's decision. [our own design]
- Two parts joined through seated connectors are a fitted pair: a stud in its anti-stud, a hinge half on its partner, and a clip on a bar anywhere along the bar's length (`CONNECTIONS.md`, a bar being a line and not a point), decided in 0.5.0. A fitted pair is never nested, whatever their outlines do, and is an overlap only when their solids still cut more than 1 LDU into each other, which a real joint never does. Since 0.6.0 a clip held with its own part toward the bar's part is not a seat at all, with the check on or off (`CONNECTIONS.md`, "The mate of a clip on a bar"), so the clip plate that 0.5.0 seated on a plate's handle with its own plate inside the other is no longer offered; a fitted pair whose solids still cut in some other way is refused with the check on and reported by it. Where either part has no solid (a part the library lacks), a fitted pair is never reported. [our own design]
- The check looks only at the parts being placed or moved against their neighbours, so its cost does not grow with the size of the model. [S35; our own design]
- Turning the check on looks once over the whole model and marks any overlaps already there; it does not move anything. [our own design]

### 8.3 Edge cases

- A solid is only as good as the part's triangles: a part whose surface is not closed, or one drawn with its inside parts overlapping (some electric and figure assemblies), can show an overlap that is there by design, and an overlap 1 LDU deep or less is never shown.
  Where a part is missing from the library, the outline of `CONNECTIONS.md` answers alone and every hit counts as an overlap. Turning the check off places a part anyway (the drag override of section 7.3 turns off snapping, not this check). [S35; our own design]
- Hidden parts take part in the check, because hiding is only a view. [our own design]
- If the check cannot keep up while a large selection is dragged, the drag carries on and the check runs when the selection is put down, marking any overlap. [S35; our own design]

### 8.4 Commands

| Id | Window | Kind |
| --- | --- | --- |
| `overlap.set` (on or off) | overlap switch, O | settings [S35] |
| `overlap.check` (parts, or the whole model; nested pairs listed or not) | Model menu, "Show Overlaps", which selects the parts of each pair listed and says the counts in the status bar (0.5.0) | reads only; lists overlapping pairs [our own design] |
| `overlap.nested` (on or off) | "Report nested pairs" in the status bar and in preferences | settings, built in 0.5.0 [our own design] |
| `overlap.marks` (on or off), `overlap.marks_toggle` | the Marks switch in the status bar, Overlap Marks in the View menu | settings, built in 0.20.0: whether overlapping parts are outlined while the check is on; the check and `overlap.check` are unchanged [our own design] |

- `overlap.check` gives agents a way to confirm a build: it answers each overlapping pair of placement ids with the depth of the overlap in LDU and the volume shared in cubic LDU, and how many nested pairs there are. It lists the nested pairs, marked as their own kind, when its `nested` argument is true or, without the argument, when the setting is on. [our own design]

## 9. Hiding and showing

### 9.1 What the person can do

- H hides the selected parts. [S28, S36]
- Shift+H shows every hidden part again. [S28, S36]
- Alt+H (Option+H on macOS) hides everything except the selection, to work on one area alone. [S15; our own design]
- The hide tool hides each part it is clicked on, or every part a dragged box touches, without selecting first. [S36]
- Built in 0.7.0: K starts the hide tool and K again, V or Esc ends it; it is also in Search Commands and in the viewport's context menu (18.5). While it is on, a left drag never moves a part: from a part or from empty space it draws a box, and every part the box touches is hidden, in whichever direction it was drawn. Shift or Ctrl with a click still selects, as with the brush. Starting the stamp, the brush, the sampler or the pivot tool ends it, and starting it ends them. While a ghost is held, a click drops the ghost as always. [S36; our own design]
- While the hide tool is on, a sign at the top centre of the viewport says so and how to stop, and the pointer is a crosshair over the view. [our own design]
- Each row of the model tree and the steps panel has an eye; clicking it hides or shows that part, that use of a submodel, or every part of that step. [S33, S36]
- "Show selected" in the model tree brings back the hidden rows selected there. [S21]

### 9.2 What the person sees

- While anything is hidden, a "Show all" button sits in the top right corner of the viewport with the number of hidden items. [S36]
- Decided in 0.7.0: the number counts every hidden item of the whole model, in every submodel, because "Show all" brings back every one of them; it is the same number `part.hidden` answers. [our own design]
- A use of a submodel counts as one item. [S36]
- Hidden rows in the model tree and steps panel are drawn dimmed with a crossed eye. [our own design]

### 9.3 Rules

- Hiding changes only what is drawn: hidden parts stay in the model, in the parts list and in the overlap check. [S36; our own design]
- Hidden parts cannot be selected in the viewport, offer no connectors, and are left out of saved pictures. [S29; our own design]
- Hiding and showing are undoable, like changes to the model. [S21]
- Which parts are hidden is saved in the project file and is not written into LDraw files. [our own design]
- Decided in 0.7.0, from the rules above: in the catalogue hiding and showing are changes, not view switches. Each is one undo step labelled with what it did ("Hide 3 parts"); undoing it brings back the selection that went with it; it marks the model as changed, since the project file keeps it; a hide or show that changes nothing makes no undo step. So an outside agent's hide or show waits for the person in the window like every change, and an agent in a dock tab does not wait, while the step shown and the selection, which are not undo steps, never wait. [S21; our own design]
- Hiding parts takes them out of the selection, since hidden parts cannot be selected. [our own design]
- Hiding a part while editing a submodel hides it in every use of that submodel. [S36]

### 9.3a Freezing

- U freezes the selected parts and Shift+U unfreezes every frozen part of the model; both are also in the Edit menu, the viewport's context menu and Search Commands. [issue 47; our own design]
- A frozen part stays in view in a colour of its own (`--view-frozen`), faces and edges, so what is frozen is plain at a glance. Its own colour is not changed. Pictures, renders, play and manuals show it as it is. [issue 47; our own design]
- A click, a box, the hover outline, the brush, the sampler and the hide tool go past a frozen part to what is behind it, and a drag that starts on one does what a drag on empty space does. [issue 47; our own design]
- Freezing takes parts out of the selection, and no way of selecting takes a frozen one: not Select All, not Same Colour, not a row of the model tree. `select.set` with a frozen id is refused in words. [our own design]
- Everything else counts a frozen part as before: held parts stand on it and join it, the overlap check sees it, and a command that names it by id still moves or recolours it. [our own design]
- While anything is frozen, an "Unfreeze All" button with the number of frozen items sits under the place of "Show all"; it counts the whole model, as `part.frozen` does. A right click over a frozen part offers "Unfreeze This Part" above the menu of what is behind it, and its row in the model tree carries a snowflake that unfreezes it. [our own design]
- Freezing and unfreezing are changes like hiding: one undo step each, kept in the project file, not written into `.ldr` or `.mpd`. A copy of a frozen part is not frozen. Built in 0.38.0. [our own design]

### 9.4 Edge cases

- Hiding every part leaves the viewport showing the ground and the "Show all" button; fit (section 15) then frames the hidden parts' place so the person is not lost. [our own design]
- Walking through steps (section 11) never shows a part the person has hidden. [our own design]

### 9.5 Commands

| Id | Window | Kind |
| --- | --- | --- |
| `hide.set` (parts, steps or submodel uses; hidden or shown) | H, hide tool, eyes | view change, undoable [S21, S36] |
| `hide.others` | Alt+H | view change, undoable [S15; our own design] |
| `hide.show_all` | Shift+H, "Show all" button | view change, undoable [S36] |
| `hide.list` | "Show all" button count | reads only, built in 0.7.0 as `part.hidden` [our own design] |
| `hide.tool` (on or off) | K, Search Commands, context menu | a tool of the window, no command of the engine: each part it hides is `hide.set` [our own design] |
| `part.freeze`, `part.unfreeze` | U, Shift+U, "Unfreeze All" button, context menu, model tree | view change, undoable [issue 47; our own design] |
| `part.frozen` | "Unfreeze All" button count | reads only [our own design] |

## 10. Submodels

### 10.1 Packing and unpacking

- Ctrl+G (Cmd+G) packs the selection into a new submodel: the person is asked for a name, and the selected parts are replaced by one use of the new submodel in exactly the same place. [S28, S30]
- The name offered is "Submodel" followed by the next free number; names must be unique in the model. [our own design]
- The new submodel's origin is the centre of the selection's footprint at its lowest point, moved to the grid, so a use of it can be stood on the ground and turned about its middle. [our own design]
- Inside the new submodel the parts keep the order of the steps they came from, one step for each; the use goes into the earliest of those steps in the parent. [our own design]
- Ctrl+Shift+G unpacks a selected use: its parts come back into the parent at the same places, in the step the use was in. The submodel stays in the model while other uses remain. [S28, S30; our own design]

### 10.2 Uses are linked

- Every use of a submodel shows the same contents: a change made inside the submodel shows in all of its uses at once. [S30]
- "Make independent" on a use copies the submodel under a new name for that use alone, so it can be changed without touching the others. [our own design]
- Duplicating a use (section 5.4) makes another linked use, not a copy. [S30]
- A use can be placed again by dragging the submodel's row from the model tree into the viewport, where it behaves like a part from the palette. [our own design]

### 10.3 Editing in place and viewing alone

- Double-clicking a use, pressing Enter with a use selected, or choosing "Edit" on its row in the model tree enters the submodel in place: its parts can be selected and changed, and the rest of the model stays drawn but faded and cannot be picked. [S21, S32; our own design]
- A path at the top left of the viewport shows where the person is, for example "Main model › Wall › Window"; clicking a name goes back to that level. [S32; our own design]
- Esc with nothing selected, or a double click on empty space, leaves to the level above. [S32]
- "Open alone" on a submodel's row shows that submodel by itself in the viewport, with its own steps in the steps panel, as if it were the main model. [S32, S33]
- Built in 0.9.0: while a submodel is edited in place, Show Submodel Alone (Shift+O) hides the faded rest of the model and fits the view to the submodel's uses; it ends when the person leaves the submodel. `picture.save` and `picture.steps` take `alone` to draw the same way, and `see`, a list of placement ids drawn see-through, as an instruction booklet shows a part behind or inside the new ones. [our own design]
- New parts, packing, steps and hiding all act on the submodel being edited. [S33; our own design]

### 10.4 Rules

- Submodels may hold submodels to any depth. [S2]
- A submodel can never contain a use of itself, however deep; such a pack or placement is refused with a message. [our own design]
- In an LDraw file each submodel is a `0 FILE` block whose name is the submodel's name with `.ldr` added; the main model is the first block. [S2, S12]
- Renaming a submodel renames every reference to it. [our own design]
- Parts inside a submodel drawn in colour 16 take the colour of each use. [S1]
- Decided in 0.24.0 (issue 31), recolouring a group: a colour chosen while uses of submodels are selected recolours the parts inside them, every part of the submodel to any depth, as one undo step, since a group made from coloured bricks has no part in colour 16 and the use's own colour changed nothing that showed. The use itself becomes colour 16. Because uses are linked (10.2), every use of that submodel changes with it; the status bar says how many other uses changed, and Make Independent first keeps the others as they were. `part.recolour` takes `inside` (true unless given false) for this. [issue 31; S1; our own design]
- Decided in 0.24.0 (issue 31), joining to groups: a use of a submodel offers the connectors of its parts to snapping and the join tool wherever it stands, however many submodels the model holds, and a part dragged next to a use seats on it as on a loose part. [issue 31; our own design]

### 10.5 Edge cases

- A file whose block has the same name as a library part shadows that part: the format sets no order between the two, and FormBlocks looks a reference up among the file's own blocks before the library (`LDRAW.md`, "Looking a file up"). On opening, FormBlocks keeps it as a submodel and says which part it hides. [S2; our own design]
- A submodel with no uses left is listed as unused in the model tree and is still saved, until the person deletes it. [our own design]
- Unpacking a use that was turned or recoloured carries the turn to each part and gives the use's colour to the parts that were in colour 16. [S1; our own design]

### 10.6 Commands

| Id | Window | Kind |
| --- | --- | --- |
| `submodel.pack` (parts, name) | Ctrl+G | changes the model [S30] |
| `submodel.unpack` (use) | Ctrl+Shift+G | changes the model [S30] |
| `submodel.independent` (use, new name) | "Make independent" | changes the model [our own design] |
| `submodel.new` (name), `submodel.rename`, `submodel.delete` | model tree | changes the model [our own design] |
| `submodel.enter` (submodel or use), `submodel.leave` | double click, Enter, Esc, path | view only [S32] |
| `submodel.list` | model tree | reads only [our own design] |

- `part.place` accepts a submodel name wherever it accepts a part number, so placing a use is the same command as placing a part. [our own design]
- From the command line and for agents, every command that changes parts takes `--submodel` to say which submodel it acts in, so nothing depends on which submodel the window has entered. [our own design]

## 11. Building steps and walking through them

### 11.1 What the person sees

- The Steps tab in the right column lists the steps of the submodel being edited, numbered from 1, each with an optional name. [S33]
- A step row opens to show the parts added in it, each with a small thumbnail, description and colour; a use of a submodel shows its name. [S21, S33]
- A search box over the list narrows the rows to parts whose description, number or colour matches. [S33]
- The step strip under the viewport (1.1) holds the step controls: first, previous, next and last, "Step 4 of 12", a chip for each step and the New Step button. [S14, S15; our own design]

### 11.2 Walking

- Showing step k draws every part of steps 1 to k and hides every later part. [S14]
- The parts added in step k are drawn normally and the parts of earlier steps a little faded, so what is new stands out; a preference turns the fading off. [S37; our own design]
- Comma and full stop show the previous and next step; Home and End the first and last, when the viewport has the keyboard. [S14, S15; our own design]
- Clicking a step row shows that step. [S33; our own design]
- The step shown is also where work goes: parts placed while step k is shown are added to step k (section 4.3). [our own design]
- Opening a model shows its last step, so the whole model is visible. [our own design]

### 11.3 Changing steps

- Ctrl+Enter (Cmd+Enter) adds a new empty step right after the step shown and shows it. [S28, S33]
- "Move to previous step" and "Move to next step" (Shift+comma, Shift+full stop) move the selected parts one step back or on. [S21; our own design]
- "Move to new step" puts the selected parts in a new step right after the step shown. [S21]
- Part rows can be dragged from one step row to another. [S14]
- Added in 0.6.0: a step row can be dragged onto another step row to give it that number, the steps between closing up, and Alt+Up and Alt+Down on a focused step or part row move it one step; the step shown stays the same step. This is `step.reorder` (step, to); "Move to new step" is `step.move_to_new` (parts), since `step.move_parts` starts a new step only at the end. [our own design]
- Decided in 0.24.0 (issue 31), the order of parts within a step: a part row dropped on another part row goes just before it, in that row's step, so the person can put a step's parts in the order they are built; dropped on a step row it goes to the end of that step, as before. Alt+Up and Alt+Down on a part row move it one row up or down within its step, and past the first or last row into the step before or after. This is `step.move_parts` with `before`, a placement id. Before, a part dropped anywhere went to the end of the step. [issue 31; our own design]
- Deleting a step moves its parts into the next step, or into the step before it when it is the last. [S33; our own design]
- A step's name is typed on its row; it is kept in the file as one line of FormBlocks' own at the start of the step, as `LDRAW.md`, "Step names", sets out. [S33; our own design]
- Each of these is one undoable change. [our own design]

### 11.4 Rules

- Every placement is in exactly one step; the order of placements within a step is the order they were added until the person changes it (11.3). Corrected in 0.24.0 (issue 31): that order is the building order. Play Build brings parts in step by step and, within a step, in this order, and a manual's callouts list them in it; before, Play Build used the order the parts were made in, so a part moved to an earlier step still arrived last. Walking (11.2) still shows a step's parts together. [S1; issue 31; our own design]
- Each submodel has its own steps; a use of a submodel is one row of one step of its parent. [S30, S33]
- In an LDraw file, steps are separated by `0 STEP` lines. [S1, S12]

### 11.5 Edge cases

- A file with no `0 STEP` lines opens as a single step. [S1]
- Empty steps are kept, shown as empty, and saved. [our own design]
- A part the person has hidden stays hidden whatever step is shown (section 9.4). [our own design]

- Decided in 0.40.0 (issue 51), the Steps tab under a finger: on a touch screen it has Move Up and Move Down for the highlighted step or part, which are Alt+Up and Alt+Down, and a plus and a minus that make every following tap on a part or step join or leave the selection until pressed again. [issue 51; our own design]

### 11.6 Commands

| Id | Window | Kind |
| --- | --- | --- |
| `step.list` (submodel) | Steps tab | reads only [S33] |
| `step.show` (number, or first, previous, next, last) | step controls, keys, rows | view only [S14, S15] |
| `step.add` (after) | Ctrl+Enter | changes the model [S33] |
| `step.delete` (number) | step row | changes the model [S33] |
| `step.move_parts` (parts, to step, or "new") | move commands, dragging rows | changes the model [S21] |
| `step.rename` (number, name) | step row | changes the model [S33; our own design] |

- Agents and scripts give the step explicitly: `part.place --step 3`, or `--step new` to start a new step with the placed part. [our own design]

## 12. The model tree

### 12.1 What the person sees

- The Model tab in the right column shows the open model as a tree: the main model at the top, and under it each placement, part or use of a submodel, in step order. [S33; our own design]
- A row shows a small thumbnail, the description, the part number or submodel name, a colour swatch and the step number. [S33; our own design]
- A use of a submodel opens to show the submodel's own contents, drawn dimmed to say they are changed by editing the submodel, not here. [S33]
- Below the tree, a "Submodels" list names every submodel in the model with how many times it is used; unused ones are marked. [our own design] Since 0.35.0 the list is there only when the model has submodels, and an empty model's tree says how to begin, with a button that goes to the parts search. [our own design]
- A filter box over the tree narrows it to rows whose description, number, name or colour matches. [S33]

### 12.2 What the person can do from a row

- Click to select; Shift and Ctrl (Cmd) clicks add and toggle, as in the viewport. [S31]
- The eye hides or shows the row's part or use. [S33, S36]
- On a use or a submodel: Edit (enter in place), Open alone, Rename, Make independent. [S32, S33; our own design]
- Delete removes the row's placement; on the Submodels list it removes a submodel that has no uses, and asks first when it still has uses. [S33; our own design]
- Dragging a submodel's row into the viewport places a new use of it. [our own design]

### 12.3 Rules

- The tree and the viewport always agree: selecting in one selects in the other, and a selected row is scrolled into view. [S31; our own design]
- The tree shows the submodel being edited at its top while one is entered, with the path of section 10.3 above it. [S32; our own design]
- Which rows are open is remembered for the model in its project file. [our own design]

### 12.4 Edge cases

- With thousands of rows, only the rows in sight are drawn; scrolling stays smooth. [our own design]
- A part missing from the library is listed with a warning mark and "not in this library". [our own design]

### 12.5 Commands

| Id | Window | Kind |
| --- | --- | --- |
| `model.tree` (submodel, depth) | Model tab | reads only; answers placements with id, part, colour, position, rotation, step and hidden state [our own design] |
| `placement.get` (placement) | details panel | reads only [our own design] |

- Every action on a row is one of the commands already listed (selection, hide, submodel, delete); the tree adds no commands of its own. [our own design]

## 13. Model information and the parts list

### 13.1 Model information

- The parts list is a tab, Parts, in the right column beside Model and Steps; it is not a panel over the viewport. [S38; our own design]
- Decided in 0.5.0, model information is a fourth tab, Info, after Parts in the right column's tab section. The tab section is the part of the column that grows (1.2), so the panel has room for every value without taking rows from the palette or the details panel; a section of its own would take height from the lists all the time for facts read now and then, and a dialog would hide the view and have to be opened again to see a count change. The About FormBlocks dialog stays about the app, not the model. [our own design]
- Model information shows the model's name (its main model's `Name:`), its description (the title line an LDraw file starts with) and its author, which the person can edit in place where the file carries them, which is every kind of file FormBlocks writes; and, read only, the file it was opened from and its format, the library update it was last saved with and the one in use. Enter or leaving a field changes it as one undo step, Esc puts the field back: the name through `submodel.rename`, which keeps every use right, the description and author through `model.set_info`. [S12; our own design]
- It also gives counts: placements as written, parts in all through every use, different parts, colours, submodels, steps of the main model, parts missing from the library, and overlapping pairs as `overlap.check` counts them. [S21, S38; our own design]
- It names each part the library lacks by its number, with how many the model needs. [our own design]
- It gives the model's size across, deep and high in studs, studs and bricks, and in millimetres (an LDU is 0.4 mm). [S1, S21]
- Every value is counted by the engine (`model.info`); the window only shows them. Each value has its place from the first frame, and a change to the model rewrites the values that changed where they stand. [our own design]
- The model's licence line can be left empty or set to a Creative Commons licence; it is written into the file's header. [S10, S12; our own design]

### 13.2 The parts list

- The Parts list tab is a table: part number, description, colour (swatch, name and number) and count. [S38, S39; our own design]
- The table can be sorted by any column and grouped by part or by colour. [our own design]
- Counts take submodels apart: a submodel used three times counts each of its parts three times, so the list is what would be needed to build the whole model. [our own design]
- The list can be limited to the submodel being edited, or to the parts up to the step shown. [our own design]
- Printed parts are listed apart from the plain part they are printed on. [S31]
- Parts missing from the library are listed first, marked, with the number the file gives them. [our own design]
- Hidden parts are counted like any other. [our own design]

### 13.3 Saving the parts list

- "Save parts list" writes the table as a CSV file: a header row, then one row per part and colour with part number, description, colour number, colour name and count. [S21, S39, S40]
- The file is UTF-8 with commas between fields, and a field holding a comma or a quote is quoted. A tab separated file can be chosen instead. [S40; our own design]
- Decided in 0.7.0: the file and the copied text are in the table's order, which the engine decides once for both: the column sorted by and its direction, colours by name, rows that tie by part number in natural order and then colour number, parts missing from the library first. [our own design]
- In 0.x the list is saved with LDraw part and colour numbers only; a list in another catalogue's numbers waits until an openly licensed mapping is found. [our own design]

### 13.4 Edge cases

- An empty model shows zero counts and an empty table with a note, and its parts list file has the header row only. [our own design]
- Alias parts are counted under the number the model uses, not merged with the part they stand for. [S9; our own design]

### 13.5 Commands

| Id | Window | Kind |
| --- | --- | --- |
| `model.info` (`table` false leaves out the parts list) | Info tab | reads only [S21, S38] |
| `model.set_info` (title, which is the description, author, licence; the name is `submodel.rename`) | Info tab | changes the model [S12; our own design] |
| `parts.list` (scope: `model`, `submodel`, `step` for up to the step shown, or `this_step` for the step shown alone; group by; `sort`: `number`, `description`, `colour` or `count`, and `reverse`; `submodels`: `expand` or `row`; `text`) | Parts tab | reads only [S38, S39] |
| `parts.list_save` (path, comma or tab) | "Save parts list" | writes a file [S21, S40] |

- `./formblocks cli parts list model.ldr --csv out.csv` reads a model file and writes its parts list without opening a window. [S21; our own design]
- `submodels` is `expand` (the default: a submodel's parts counted once for each use) or `row` (each use of a submodel is one row of its own). `text` true makes the answer also hold the list as tab separated text with a header row. `parts.list_save` takes the same `scope`, `group` and `submodels`. [our own design]

## 14. Files

### 14.1 The kinds of file

- The project file is `.fblk`: the model written exactly as an LDraw multi-part document, plus FormBlocks' own state (camera, step shown, hidden parts, snap and grid, current colour, open tree rows, library update used) in META lines of FormBlocks' own that other LDraw programs treat as commands they do not know. The exact lines, and what happens to them in another program, are in `LDRAW.md`, "FormBlocks' own lines". [S1, S2; our own design]
- Step names are part of the model, not of FormBlocks' state: they are written in `.fblk` files and in exported LDraw files alike (`LDRAW.md`, "Step names"). [our own design]
- LDraw files are `.ldr` and `.mpd` for models, and `.dat` for parts. [S1]
- A `.ldr` file may hold the multi-part structure too, so FormBlocks reads `.ldr` and `.mpd` the same way. [S40]

### 14.2 New, open, save

- Ctrl+N (Cmd+N) starts a new model named "Untitled" with one empty step. [S28; our own design]
- Ctrl+O opens a `.fblk`, `.ldr`, `.mpd` or `.dat` file. A `.dat` file opens as a new model holding one placement of that part, by reference, so a saved model never contains a library part's own lines. [S1, S28, S54; our own design]
- Ctrl+S saves to the file the model came from when it is a `.fblk`; a model opened from an LDraw file, or never saved, is saved as a new `.fblk` and the person is asked where. [S28; our own design]
- Decided in 0.39.1, a file changed by something else: when the file on disk is no longer the one that was opened or last saved, Ctrl+S writes nothing, says so and goes on to Save As, so the work of another tab or program is not lost. A file that is already open in a tab is not opened again; its tab is shown. [our own design]
- Decided in 0.39.1, files beside a model: an `.ldr` or `.mpd` that uses other `.ldr` or `.mpd` files in its folder, or in a folder below it, brings them in as submodels, and theirs in turn, never through `..`, a full path or a link that leads out of the folder. The report names them. The limits of 64 MB and 25,000 part lines count all of them together. [LDRAW.md, Looking a file up; our own design]
- Ctrl+Shift+S saves as a new `.fblk` under a new name. [S28]
- Decided in 0.39.1, a name that is taken: where a path is typed into FormBlocks' own box, for a model, an export, a list, a picture or a workspace, a file already there is replaced only after the person says so. The system's own window asks by itself. [our own design]
- Saving writes a new file beside the old one and then puts it in the old one's place, so a crash during a save never leaves a half-written file. [S41; our own design]
- Closing the window, opening another model or starting a new one with unsaved changes asks: save, discard or cancel. [our own design]

### 14.3 LDraw export and import

- "Export LDraw" (Ctrl+E) writes the model as `.ldr` when it has no submodels and as `.mpd` when it has, unless the person picks the other; FormBlocks' own state is left out. [S2, S40; our own design]
- Exported files are UTF-8 without a byte order mark, with CR LF line ends, a title line, a name line, an author line and, when set, a licence line. [S1, S12]
- Opening an LDraw file brings in every part reference with its colour, position, rotation and step, every submodel, and every step. [S1, S2]
- "Insert LDraw model" brings another LDraw file into the open model as a new submodel and places one use of it as a ghost. [our own design]
- Lines FormBlocks does not use (comments, meta commands it does not know, and loose lines, triangles and quads in a model) are kept with the step they were in and written back in the same place. [S1; our own design]
- A model opened and saved without changes keeps the same number of placements, and each keeps its part, colour, position and rotation exactly. [our own design]

- Decided in 0.40.0 (issue 51), a model in an archive: Open and Insert take a `.io` or `.zip` and read the LDraw model text in it, the file an LDraw program would call the model, and nothing else. An archive that is locked, damaged or holds no such text is refused in one sentence. It is never written: the model has no file of its own until it is saved. [issue 51; our own design]
- Decided in 0.40.0 (issue 51), sizes for other programs: `model.export` takes `size`, `scene` (one file unit for one LDU) or `real` (metres in `.glb` and `.obj`, millimetres in `.stl`). Left out, it is scene for `.glb` and `.obj` and real for `.stl`, so prints keep their size. Shared corners are written once, with the normals the view draws; `.obj` has smoothing groups and, with `quads`, one quad for two triangles of a flat face. [issue 51; our own design]

### 14.4 Recent files

- File, Open recent lists the last ten files opened or saved, newest first; the start card shows the same list. [S15; our own design]
- A recent file that no longer exists is shown greyed; choosing it offers to remove it from the list. [our own design]

### 14.5 Safety copies and recovery

- While there are unsaved changes, a safety copy of the model is written every two minutes to FormBlocks' own data folder, never over the person's file. [S21; our own design]
- After a clean save or close, the model's safety copy is removed. [our own design]
- When FormBlocks starts after it was stopped with unsaved changes, it offers each safety copy it finds, with the model's name and the time of the copy: open it, or throw it away. [S41; our own design]
- An opened safety copy is a model with unsaved changes and no file, so the person chooses where it is saved. [S41; our own design]
- Safety copies that were neither opened nor thrown away are removed after fourteen days. [our own design]
- The interval can be changed or safety copies turned off in preferences. [S21; our own design]

### 14.6 Edge cases

- A reference to a part the library does not have is kept, drawn as a box in the warning colour with the part's name on it, and saved unchanged. [our own design]
- A file that is not UTF-8 is read with code page 1252, as the format allows, and saved as UTF-8; the person is told once. [S1]
- A line that cannot be read (too few numbers, an unknown line type) is kept as it is and listed in a report the person can open; the rest of the file opens. [S1; our own design]
- A file that cannot be written (a locked or read-only place) is not changed; the person is told and offered Save as. [our own design]
- A file larger than 64 MB is refused before it is read, with a sentence that says so; the open model stays as it was. [our own design, decided in 0.7.0]
- A file holding more than 25,000 part lines (type 1 lines, every submodel counted) is not refused: before it is read the window says how many it holds, that opening it may take minutes and much of the computer's memory and that the view may be slow, and offers Open anyway or Cancel; Cancel leaves the open model as it was. `model.open` without `large` true answers with that sentence, so an agent asks again with `large` true. Such a file opened in 0.6.0 and still opens. [our own design, decided in 0.7.0]
- An empty file, or one holding only blank lines, opens as an empty model named after the file; saved or exported, it is given a title line, its name without the extension, as every model is. [our own design, decided in 0.7.0]
- A submodel that uses itself, directly or through other submodels, opens: the use that closes the loop is kept and saved unchanged, drawn as a marked box, and listed in the open report with what to do. [our own design, decided in 0.7.0]
- Every refusal to open or save is one sentence that names the file and says what to do next, and leaves the open model and the file on disk as they were. [our own design, decided in 0.7.0]
- A model opened from a `.fblk` built with an older library update opens normally; parts the newer library has changed are drawn in their new shape. [S6; our own design]

### 14.7 Commands

| Id | Window | Kind |
| --- | --- | --- |
| `file.new` | Ctrl+N | changes files and the open model [our own design] |
| `file.open` (path) | Ctrl+O, drop, recent | changes the open model [S1, S2] |
| `file.save` (path) | Ctrl+S, Ctrl+Shift+S | writes a file [our own design] |
| `file.export_ldraw` (path, ldr or mpd) | Ctrl+E | writes a file [S2, S40] |
| `file.insert_ldraw` (path) | File menu | changes the model [our own design] |
| `file.recent` | Open recent, start card | reads only [S15] |
| `file.recovery` (list, open or discard) | start-up offer | reads, or changes files [S41; our own design] |
| `file.close` (save, discard) | closing | changes the open model [our own design] |

- `./formblocks model.ldr` starts the window with that model open; `./formblocks cli file convert in.mpd out.fblk` and back convert without a window. [our own design]
- MCP tools that write a file outside the folder of the open model ask the person first, every time. [our own design]

## 15. The camera

### 15.1 Orbit, pan, zoom

- Dragging with the right button orbits the camera around its focus point; Alt+left drag (Option on macOS) from empty space does the same for a one-button mouse or a trackpad (Alt+left drag on a part copies it, 5.1). [S14, S42]
- Dragging with the middle button pans; Shift+right drag and Shift+Alt+left drag also pan. [S14, S42]
- The wheel zooms towards the point under the pointer; Ctrl+= and Ctrl+minus (Cmd on macOS) zoom in and out at the centre. [S28, S42; our own design]
- On a trackpad, a two-finger drag orbits, a two-finger drag with Shift pans, and a pinch zooms. [our own design]
- Corrected in 0.37.0 (issue 47): the wheel of a mouse zooms at every display scale, with a wheel that turns freely and with one the system speeds up; it never turns the view. A roll or a stroke keeps the kind it began with. Some mice send exactly what a trackpad sends, so Preferences, Touch and handles, has `wheel`: `auto`, two fingers on a trackpad turn the view, or `zoom`, both zoom. [issue 47; our own design]
- Corrected in 0.37.0 (issue 47): two fingers keep the view until both are lifted, wherever they go, the system's bars and the panels included. The next first touch always starts afresh, so a finger whose lifting was never told cannot keep the view zooming. [issue 47; our own design]
- A middle click without dragging moves the focus point to the spot under the pointer, so the next orbit turns around it. [S42; our own design]
- A right click without dragging opens the context menu for what is under the pointer; a right drag never does. [our own design]

### 15.1a The touch keys and the stick (decided in 0.30.0, issue 43)

- On a touch screen nine round keys stand over the view in two groups. The turning keys are a cross for one thumb: Tip Away, Turn Left, Turn Right and Tip Towards. The other thumb has Nudge Up, Nudge Down, Duplicate in Place, Delete and Step Back, and below them the stick. Each runs the command of the same name once. [issue 43; our own design]
- They never lie over each other, the view cube, the Display, layout and view menu buttons, the step strip or the tool rail. Changed in 0.35.0: the moving keys stand beside the stick, or in one row above both groups in a view narrower than 480 pixels, so they stay low and off the model; in a view lower than 300 pixels the turning keys are one row. In a view both narrower than 560 and lower than 380 pixels the keys are left out and the stick stays. [our own design]
- A key that can do nothing is dimmed in its place and ignores a tap. Changed in 0.35.0: a group in which no key can do anything is away, so the view is free while nothing is selected or held; Step Back counts as able while there is something to step back from. While the Play Build bar is open the keys are away and the stick stands above the bar. [our own design]
- The stick turns the camera as long as it is pushed, by the time that passes and not by the frames drawn, so every screen turns alike: 360 pixels of orbit a second pushed all the way, times `stick_speed` (25 to 300 percent). The first tenth of its reach does nothing and small pushes turn slowly. With the focus on it the arrow keys push it. [our own design]
- Preferences, Touch and handles, has `touch_keys` (`auto`, on touch screens; `on`; `off`), `touch_side` (`right` or `left`: the hand with the turning keys), `touch_size` (`small`, `medium`, `large`), `stick_speed`, `stick_mouse` (show the stick with a mouse too) and `handle_size` (5.3). The engine keeps them all in the settings file, so Android does not lose them. [our own design]

### 15.1b The buttons over the view (decided in 0.35.0)

- Their first places follow the width of the 3D view, not of the window. Up to 760 pixels the selection bar has the top row to itself in Build and the view cube stands below it at the right; wider, the cube has the corner and the bar the middle. Up to 560 pixels the display and view buttons stand under the cube, and the layouts are in the view menu only; wider, all of them are one row at the bottom right. On a phone held upright the buttons that open the side panels stand next to each other at the top left. [the owner's request; our own design]
- Decided in 0.36.0: with four views, or two beside each other, the cubes stand below the selection bar at any width. In a window up to 520 pixels high the timeline takes at most a third of the height, and the status bar shows in Build only. While the buttons are arranged, a key pressed outside the side panels never reaches the model. [our own design]
- Arrange View Buttons moves them: the selection bar, the view cube, the two panel buttons, the stick, the moving keys, the turning keys, the display and view buttons, and the turn read-out. It is in the view menu, in the workspace menu, in What Shows on the View, in Preferences, Touch and handles, and in Search Commands, where it can be given a key. While it is on, the model is dimmed, every button that can show is shown with a frame around it, and a bar at the bottom of the window has the size of the stick and keys, the opacity (30 to 100 percent) of the buttons other than the selection bar, what is hidden, Reset and Done. [the owner's request; our own design]
- A frame is dragged, or moved with the arrow keys by 10 pixels, with Shift by 1. Within 8 pixels it takes the edges, the middle, and the sides and middles of the others, and a line shows which. Two never lie on each other: over another one, the nearest free place is shown and taken on letting go. The eye on a frame, or Delete, hides it, which is the switch of What Shows on the View. Esc during a drag puts it back, and otherwise ends the arranging and keeps what was done. [our own design]
- The first move keeps the places of all that are shown, so nothing else shifts. A place is kept as a corner, side or middle of the view and the distance from it, so it holds when the view changes size; where two would then meet, the later one gives way for as long as it lasts. Computers, tablets and phones have places of their own, tablets and phones also for upright and sideways. The places are the same in Build, Scene and Animate. With more than one view, the cube has the kept place in each. Changing the hand that has the turning keys mirrors the kept places of the stick and the keys. [our own design]
- It is kept in `view_buttons`: `places`, for `desktop`, `tablet_wide`, `tablet_tall`, `phone_wide` and `phone_tall`, each with `bar`, `cube`, `left`, `right`, `stick`, `move`, `turn`, `views` and `angle` as `{at, x, y}` (`at` is `t`, `m` or `b` with `l`, `c` or `r`), and `opacity`. The engine checks it, and it is applied before the first frame. [our own design]
- The Display panel opens beside its button, above it where there is room. [our own design]

### 15.2 Fit and preset views

- F fits the camera to every visible part; Shift+F fits it to the selection. [S42; our own design]
- Alt+1 to Alt+6 show the model from the front, back, left, right, top and bottom; Alt+0 returns to the corner view, looking down at the front left corner. [S37, S42; our own design]
- P switches between perspective and orthographic projection; the status bar says which is on. [S37, S42]
- A small view menu over the 3D view (15.1b) offers the same views, fit, and the projection switch. [S42; our own design]
- Moving to a preset view or fitting slides the camera over a fifth of a second; with reduced motion set in the system or in preferences, it jumps. [our own design]
- Decided in 0.35.0: a model opened without a saved camera is shown whole from the corner view, with a small margin, already in its first picture. A model with a saved camera opens with that camera. [our own design]

### 15.3 Rules

- The front view looks from the negative Z side towards positive Z, with -Y up on the screen; the other views follow from it. [S1; our own design]
- The camera never changes the model and is not an undo step. [our own design]
- The camera's place, focus point and projection are saved in the project file and restored when it opens; an LDraw file opens in the corner view fitted to the model. [our own design]
- Near and far clipping follow the model's size, so neither a single brick nor a model of thousands of parts is cut off. [our own design]

### 15.4 Edge cases

- Fitting an empty model, or one whose parts are all hidden, frames the area around the origin as if a 32 by 32 stud plate stood there. [our own design]
- The camera may orbit below the ground; the ground is then drawn faintly from beneath so the model stays in view. [our own design]
- Zooming stops before the camera passes through the focus point. [our own design]

### 15.5 Saved views

- "Save this view" in the view menu keeps the camera as it is (place, focus point, up direction, field of view and projection) under a name, "View 1", "View 2" and so on until the person renames it; the command line and agents may give the name. [S37; our own design]
- The view menu lists the saved views in their order; choosing one slides the camera to it, as a preset view does. "Rename a saved view" and "Delete a saved view" in the same menu open the command's form, which asks for the name; the order is changed with `views.move` from the command palette, the command line or an agent. [our own design]
- A name is 1 to 80 characters, kept as typed and trimmed, with runs of spaces made one and characters that print nothing left out; two saved views never share a name, compared without regard to capitals. A model holds at most 100 saved views. [our own design]
- Saved views belong to the model: they are written in the project file and come back when it opens (`LDRAW.md`, "The project file `.fblk`"). Since 0.11.0 an `.ldr` or `.mpd` file holds them too (15.6e); the camera as it stands is still left out of those. [our own design]
- Saving, renaming, deleting or moving a saved view changes the project, so it is one undo step named for what it did (for example "Save view View 2") and marks the model unsaved; an outside agent's such change asks the person first, like any change. Going to a saved view only moves the camera: it is a view change, never an undo step, and never asks. Undo and redo of a saved view's change leave the camera where it is. [our own design]
- `picture.save` and `picture.steps` take `saved` (a saved view's name) to draw from that view instead of the camera as the person left it or a preset view; `view` and `saved` are not given together. [our own design]
- Decided in 0.33.0, a saved view is a camera of the model. It gains a lens, a roll, an aperture, a focus distance and a picture shape; one without them is written and drawn as before. The lens is the field of view said in millimetres on film 36 mm wide and 24 mm high (`fov` = 2 atan(12 / lens), 10 to 138 mm), whatever the picture's shape. The roll is how far the picture is turned on the screen, clockwise when positive, -180 to 180 degrees; it is held in the up direction, so every reader of the pose shows it, and read back from it to a tenth of a degree. Looking straight up or down, 0 has the back of the model at the top. [our own design]
- Decided in 0.33.0, blur is for Render Image: `aperture` is an f-number from 0.7 to 128, 0 for everything sharp; `focus_distance` is in LDU from the camera, 0 for the point it looks at; `opening`, which is only answered, is the lens opening's width in LDU (lens / aperture / 0.4). `aspect` is `free`, `16:9`, `9:16`, `1:1`, `4:3` or `page` (210 to 297). [our own design]
- Decided in 0.33.0, `cameras.list`, `cameras.add` (the view as it is now, changed by what is given), `cameras.set` (only what is given changes; the view itself stays), `cameras.aim` (at a part, the selection's middle or a place, keeping the roll) and `cameras.duplicate` work on the same list as `views.*`, whose answers carry the new fields. Overwriting a saved view with `views.save` keeps its aperture, focus distance and shape. [our own design]
- Decided in 0.33.0, `picture.save`, `picture.steps` and `picture.render` take `camera`, the same as `saved`. When the camera has a shape and no size is given, the picture takes that shape: 1080 pixels on its short side times `scale`, or the short side of the Render Image size for `picture.render`; with one side given the other follows. [our own design]

### 15.6 The view menu

- The view menu is one small button at the bottom right of the viewport, clear of the path, the "Show all" button and the angle box, which stand at the top and the bottom centre. It is in its place from the first frame and opening it moves nothing. [our own design]
- It lists, in this order: the corner view and the six preset views with their keys; fit all and fit the selection; perspective or orthographic, the one on marked; the saved views, "Save this view" and the two forms of 15.5; and the view switches that exist (snapping, the overlap check, fading earlier steps), each marked on or off from the engine's own state at the moment the menu opens. [S42; our own design]
- It opens with a click, or with Enter or Space on its button; the arrow keys, Home and End move between its items, Enter chooses, and Esc or Tab closes it and gives the focus back to the button. [our own design]

### 15.6a The view cube and the layouts (decided in 0.8.0)

- A view cube stands at the top right of every view: a small cube turned as the camera is turned, its faces named Front, Back, Left, Right, Top and Bottom. Each face is cut into nine cells: the middle cell looks straight at that face, an edge cell looks along the edge between two faces, and a corner cell looks at the corner where three faces meet. Clicking a cell slides that view's camera there, fitted to the model, as a preset view does. The cube is a pointer tool only; the keys of 15.2 do the same from the keyboard. The "Show all" button stands left of it. [our own design]
- The viewport shows one view, four views, or two views one above the other or side by side: Single View (Alt+7), Quad View (Alt+8), Split Horizontal (Alt+9) and Split Vertical, from four buttons beside the view menu and from the view menu. The first view is the one the person works in, with the camera the engine knows (15.7); the others are drawn flat (orthographic) from Top, Front and Right in a quad, and from Top in a split, and fit the model whenever it changes until the person works in them. [our own design]
- Exactly one view takes the pointer at a time, outlined in the accent colour. Clicking another view makes it the one worked in: it takes the pointer, the keys, the ghost, the dial and the move handles, and its camera becomes the camera the engine knows; the view left keeps its camera and is drawn as it was. Changing the layout first makes the first view the one worked in again, so the new layout starts from the first view's camera; the other views start from their presets. [our own design]
- The layout is the person's, kept in the window between starts, not in the model or the project file, and it changes nothing an agent sees: `camera.*` always answer for the view worked in. [our own design]

### 15.6b Display (decided in 0.9.0)

- A Display button at the bottom right of the viewport, above the view menu button, and D, open a panel that sets how the viewport draws: the style (Edges, the shaded look with edge lines; Shaded, without them; Flat, even light with edge lines as printed instructions look; Wireframe, the edge lines alone, each in its part's colour; See-through, every part partly transparent), the background (the theme's, white, a solid colour, or a gradient from a colour down to near black), the selection highlight (Tint, the part washed in the accent colour; Outline, its edge lines alone in the accent colour; Off, no mark, and no hover mark either), the lighting (Studio, Bright, Dramatic) and whether the ground grid and the axis lines are drawn. W, X and E switch Wireframe, See-through and the edge lines without the panel. [our own design]
- The display is the person's setting (`display` in the settings file), not the model's: it is the same for every model and is kept between starts. `view.display`, `view.display_get` and `view.display_reset` read and change it, as view commands, so an outside agent is never asked. [our own design]
- Built in 0.14.0, smooth shading (issue 17), on by default: the panel's Surfaces row switches it, and `view.display` takes `smooth`. A part's facets are shaded as one surface where they meet at a shared edge that carries no edge line and bends by less than 60 degrees: studs, round bricks, cones, arches and curved slopes look round. A corner the part marks with an edge line, or any bend sharper than 60 degrees, stays sharp. The window works the normals out once per part from the part's own triangles and edge lines, and switching swaps them in place without rebuilding anything. Off, every facet is shaded flat, as before 0.14.0. The part pictures in the palette follow the setting. [issue 17; our own design]
- Built in 0.22.0, the 3D space page. Preferences has a 3D space page holding every display choice and these: the gradient's bottom colour (auto, a darker shade of the top, or a colour); the light strength, 50 to 200 percent of the preset; the edge lines' colour, each part's own or black, grey or white for all; the grid's colour (the theme's or a colour), its strength (10 to 100 percent) and the studs between its stronger lines (4, 8, 10, 16, 32 or 48); a solid ground of a chosen colour under the grid, fading with distance and drawn behind the model so a part below the ground stays in view; the view cube on or off; and the open model's projection and field of view (10 to 100 degrees), which are the model's camera, not a setting. Sliders show the change in the view while dragged and write the setting when let go. The Display panel gains a close button and a More settings button that opens this page. [our own design]
- Built in 0.22.0, the window's look. Preferences, Appearance adds the interface font (Inter, the system's, or a rounded system font), the corners of buttons, panels and dialogs (square, soft or round) and reduce motion (no transitions or animations, the camera jumps; the system's reduce-motion setting is followed as well). They are kept in the window's storage beside the theme and set on the root element before the first paint. [our own design]
- Built in 0.23.0, density. Preferences, Appearance adds Density: Compact, Regular or Roomy. It sets the heights of controls, of the top bar, tab row, status bar, step strip and the right column's tab bar, and of list rows; the colour and details sections keep their heights and their row sizes, which their least and greatest heights are made of. The virtual lists, the right column and the tool rail (the top bar's tool row until 0.30.0) follow a change at once, keeping the same top row in a list in view. Kept and applied before the first paint like the font. [our own design]
- Corrected in 0.22.0, one look for a chosen option: the parts palette's list tabs and the colour palette's Recent, In this model and Starred now mark the chosen one as every other choice row does (the accent tint and line of the Display panel, Build Tools and the step strip), and every floating panel closes with the same close icon. [our own design]
- With the edge lines off, an Outline highlight would show nothing, so the window tints the selection instead until edges come back. Pictures follow the style, the lighting and the highlight; their background stays their own `background`. [our own design]

- Decided in 0.40.0 (issue 51), the lines' thickness: `edge_width`, 100 to 800 percent of the thin line, in the Display panel and on the 3D space page. Saved pictures follow it; a building manual's lines have their own thickness in points (19.5d). The orthographic camera stands back far enough for the ground at the lower edge of the view, so nothing in front is cut off. [issue 51; our own design]

### 15.6c Step cameras (decided in 0.9.0)

- A step may have a camera of its own: Set Step Camera (Shift+C) keeps the camera as it is for the step shown, and `step.camera_set` does the same or takes a position and focus. Showing that step, by the step strip, the Steps tab, a key or `step.goto`, moves the camera there; a step without one leaves the camera where it is. `step.camera_clear` takes it away. Both are changes to the model, one undo step each. [our own design]
- The camera is written as `0 !FORMBLOCKS STEPCAMERA` with the projection, the field of view and nine numbers (position, focus, up, in LDraw axes), right after the step's name line, in `.fblk`, `.ldr` and `.mpd` files alike; another program skips the line. `step.list` and `model.tree` answer each step's `camera` or null. [our own design]
- `picture.save` and `picture.steps` take `view: "step"` to draw each step from its own camera (the camera as it is for a step without one). [our own design]

### 15.6d Building with an agent: plan, parts bin, see-through joins (decided in 0.10.0)

- A model may carry a building plan: title, goal, builder, footprint in studs, height in bricks, colour codes, sections, sub-assemblies, a step outline, notes and whether the person agreed. `plan.get` reads it, `plan.set` changes only the fields given (any field but `notes` sets `agreed` back to false unless `agreed` is given), `plan.clear` removes it; the Info tab shows it under Plan. It is project state, written as one `0 !FORMBLOCKS PLAN` line of JSON in `.fblk` only. [our own design]
- A model may carry a parts bin: part and colour with a count, gathered before building. `bin.add`, `bin.remove`, `bin.fill` (exactly what the model uses), `bin.clear` change it; `bin.list` answers each row with `placed` and `left`, the rows that are `short`, the parts used `outside` the bin and the `names`. The parts palette's This build tab lists the bin's parts. Written as `0 !FORMBLOCKS BIN colour count part` lines in `.fblk` only. [our own design]
- `step.covering` answers the earlier placements joined to a step's new parts that stand on the line from the step's camera (or the corner view) to a new part's middle, for `picture.save` `see`. [our own design]
- Showing a submodel alone shows one use of it, the first, and pictures with `alone` are framed to it. [our own design]
- The optional shadow library of connection data is `spec/CONNECTIONS.md`, "The optional shadow library". `shadow.status` reads it; only the person fetches, chooses or removes it. [our own design]

### 15.6e Export, lights and Send to FormShot (decided in 0.11.0)

- `model.export` writes the whole model, hidden parts left out, as `.glb` (glTF 2.0 binary: the main model's placements as nodes, a use of a submodel as a node with its own children, one mesh per part and colour shared by every placement of it, one material per LDraw colour and sidedness with its value, transparency as blend and its finish as metal and roughness, the saved views and step cameras as glTF cameras, the model's lights through `KHR_lights_punctual`; metres, +Y up, 1 LDU = 0.4 mm), `.obj` with a `.mtl` of the same name (metres, +Y up), or `.stl` (binary, millimetres, +Z up, as slicers expect). Parts the library lacks are left out and named in the answer. The window's Export Model (Ctrl+E) asks for the path. [our own design]
- A model may carry lights: name, kind (`point`, `spot`, `sun`), position and target in LDraw units, intensity in glTF's units (candela, or lux for the sun), colour and a spot's cone. `lights.list`, `lights.add`, `lights.set`, `lights.remove`; each change is one undo step. Written as `0 !FORMBLOCKS LIGHT kind intensity #RRGGBB x y z tx ty tz angle name`. [our own design]
- Saved views (`0 !FORMBLOCKS VIEW`) and lights are written into `.ldr` and `.mpd` files as well as `.fblk`, so another renderer reading the LDraw file finds them. So are the step cameras (15.6c), the scene settings (15.7a), the manual layouts (19.5b), and the animations and camera paths (19.8). The plan, the bin, hidden marks and the rest of the project state stay in `.fblk` only. [our own design]
- Decided in 0.33.0, a light also has `enabled`, `shadow`, `softness` (0 hard to 1 softest, 0.5 at first) and `range` (LDU, 0 for no end). Softness is the size of the light: a point or spot is a ball whose radius is 0.15 times softness times its distance to its target, the sun a disc as wide as that seen from the target, and a spot's full-strength core is 1 - softness of its cone (at most 0.98). [our own design]
- Decided in 0.33.0, one measure of brightness. `power`, 0 to 100, is what a slider shows and any command may give: the light falling on the target is pi x (power / 50)^2 lux, so 50 lights a white surface fully at any distance. The file keeps `intensity`: that number for the sun, and times the squared distance to the target in metres (1 LDU is 0.0004 m, never nearer than 20 LDU) for a point or spot, in candela. Moving a light keeps its intensity, so nearer is brighter; changing its kind keeps its power. [our own design]
- Decided in 0.33.0, `lights.add` needs no name and no place: the light then stands above and in front of the model at 2.6 times its radius, aimed at its middle, power 50, a spot's cone just covering the model, and the scene's shadows go to medium if nobody set them. `lights.duplicate`, `lights.aim` (a part, the selection's middle or a place) and `lights.setup` join the others. A setup is `three-point`, `soft-studio`, `sunset`, `top-light`, `night`, `stage`, `window-light` or `built-in` (the studio light alone); it replaces the lights and suits the scene settings to itself, keeping a white or studio background the person chose, or with `replace` false only adds its lights. Places are in the axes of the main model, also for a part inside a submodel. A model holds at most 32 lights. [our own design]
- Decided in 0.33.0, glTF export carries only the lights that are on, with their range and the spot's core, and their colour in linear values as `KHR_lights_punctual` asks; a camera's roll is in its node's rotation and its shape in `aspectRatio`. [our own design]
- `formshot.send` writes the model as a GLB into the Form family's GoF hand-off folder (`FORMSCULPT_GOF`, else `Formsculpt/GoF` in the home folder) as `formblocks-{title}.glb`, adds or replaces its entry in `gof.json` (target `formshot`, app `formblocks`, units `m`, its revision and counts) keeping every other app's entries, and starts FormShot with the file (the `formshot_path` setting, `FORMSHOT_APP`, `formshot` on the path, or the installed app). A `gof.json` that cannot be read is never overwritten. With `sync` true the model is sent again 1.5 seconds after the last of a run of changes, without starting FormShot, until `sync` false or the engine stops. `formshot.status` reads the folder, whether FormShot was found and the sync state. The window's Send to FormShot is Ctrl+Shift+E. [our own design]

### 15.7 Commands

| Id | Window | Kind |
| --- | --- | --- |
| `camera.get` | none | reads only; answers position, focus, up, field of view and projection [S37; our own design] |
| `camera.set` (position, focus, up, field of view) | none | view only [S37] |
| `camera.orbit`, `camera.pan`, `camera.zoom` (amounts) | mouse, trackpad, keys | view only [S42] |
| `camera.fit` (all or selection) | F, Shift+F | view only [S42; our own design] |
| `camera.view` (front, back, left, right, top, bottom, corner) | Alt+digits, view menu | view only [S37, S42] |
| `camera.projection` (perspective or orthographic) | P | view only [S37, S42] |

- Camera commands from the command line or MCP act on the running window when there is one, and otherwise on the camera stored with the model, which is the one used for saved pictures (section 19). [our own design]
- Built in 0.7.0: the engine holds the open model's camera as numbers and the window follows it. `camera.get` (read) answers `projection`, `fov` in degrees, `position`, `focus`, `up` and `distance` in LDraw's axes and LDU, whether the camera is `stored` (set by the window, a command or the project file) or only the corner view the engine worked out, and the same pose in the window's scene axes under `scene`. `camera.set` takes `position` and `focus` (both, 4 to 200000 LDU apart), `up` (any direction not along the line of sight; -Y when left out, or the camera's own up when it looks straight up or down), `fov` (10 to 100 degrees) and `projection`, each kept as it was when left out, and `axes`: `ldraw` (the default) or `scene`, the window's axes, as for a pointer ray (0.2).
  `camera.view` (`corner`, `front`, `back`, `left`, `right`, `top` or `bottom`) and `camera.fit` (`all` or `selection`) frame the parts drawn in the step shown; `camera.orbit` (`yaw` about the up axis and `pitch` up or down, in degrees), `camera.zoom` (`factor`: 2 halves the distance to the focus point, 0.5 doubles it) and `camera.pan` (`right` and `up` in LDU on the screen) move it by an amount; `camera.projection` switches it. [our own design]
- Every camera command is of kind `view`: an outside agent's camera move changes only what is shown, so by the rule of 0.3 it never asks, like a selection or a step shown, and is never an undo step. A camera change does not move the model's revision or mark it unsaved, as for a setting; it is kept with the open model, written into the project file at the next save, and announced to the window, which slides to it. The window reports a camera the person moved once it has stood still for a moment, not on every frame, and does not follow its own report back. [our own design]
- Built in 0.7.0: `views.list` (read), `views.goto` (view), `views.save` (`name`, optional; `replace` to overwrite a saved view of that name), `views.rename` (`name`, `to`), `views.delete` (`name`) and `views.move` (`name`, `to`, a place from 1) are the commands of the saved views of 15.5; the last four are of kind `change`. [our own design]
- Decided in 0.33.0: `camera.get` also answers `lens` and `roll`; `camera.set` takes `lens` instead of `fov` and `roll` instead of `up`. With neither a place, an up direction nor a roll given, the camera keeps its up direction. [our own design]

### 15.7a Scene settings (decided in 0.33.0)

- A model keeps how it is lit: `studio` (the built-in studio light on), `ambient` (0 to 200 percent), `exposure` (-3 to 3, each 1 doubling or halving the light), `shadows` (`off`, `low`, `medium`, `high`), `background` for pictures (`display`, `studio`, `sky`, `dark`, `white`) and `lights` (the model's own lights are in use). At first: true, 100, 0, off, display, which draws exactly as before 0.33.0. [our own design]
- A model with lights made before 0.33.0 opens with `lights` false, because nothing drew them then, so it looks unchanged; changing one of its lights, adding one or `scene.set` with `lights` true puts them to use. They are exported either way. [our own design]
- `scene.get` and `scene.state` read; `scene.state` answers the lights, the cameras and the settings in one go. `scene.set` changes only what is given, one undo step. The live message `scene` tells the window that any of the three changed, by a command, undo, redo, or another model coming to the front. [our own design]

- Decided in 0.40.0 (issue 51), a beam in the air: a spot has `beam`, 0 to 1, shown as Beam in the air, 0 to 100 percent. The 3D view draws the cone with no shadows in it; Render Image follows the light through the air, so parts throw shadows, for the first eight such lights. [issue 51; our own design]

### 15.7b Drawing the lights and looking through a camera (decided in 0.33.0)

- The model's lights light the 3D view, the Realistic Viewport, pictures, videos and Render Image, at one brightness (15.6e). A light change is drawn at once and only once; nothing is drawn while nothing changes. The Flat style and manual pictures keep their even light and ignore the scene. [our own design]
- `exposure` multiplies all light, never the background. `ambient` scales the light that comes from everywhere, 100 being the studio's own; `studio` false puts out the studio's two lamps. [our own design]
- Shadows in the view: a light casts one when its `shadow` is on and `shadows` is not `off`. At most 4 lights cast at once, a point light counting as 2; 2 where a finger is the pointer. Those later in the list light without a shadow, and the window can say which. `low`, `medium` and `high` are maps of 1024, 2048 and 4096 pixels (3072 with more than two casting). Softness blurs the shadow evenly in the view; Render Image spreads it with distance, and there every light may cast. See-through parts cast none in the view and tint the light in Render Image. [our own design]
- Under the model an unseen floor shows the shadows on the background and, on a dark background, the pools of light. In pictures it follows `ground`. [our own design]
- `background`: `display` is the person's own; `studio`, `sky`, `dark` and `white` are drawn in the view and in pictures and renders whose `background` is `scene`. The sky turns to dusk as the first sun is lower and warmer. [our own design]
- Render Image blurs what is nearer or farther than `focus_distance` (the distance to the focus point when 0) by the camera's `opening`; an orthographic camera is all sharp. The view does not show the blur. [our own design]
- A frame over the view shows the edge of the picture a camera with a shape takes, dims what is outside, and may show thirds and centre lines. The view shows more than the lens while it is there; the camera and its numbers stay the same, and what is in the frame is what `picture.save` with that `camera` writes. [our own design]
- `play.frame` and `play.frames` take `camera`, a camera's name, to draw through it instead of `view`, in its shape when no size is given. [our own design]

### 15.7c Glowing parts (decided in 0.39.0)

- A part glows when its colour has a `LUMINANCE` (`LDRAW.md`, Colours) or when the person gives it a glow of its own, 0 to 100, with the Glow slider in Details, Glow On or Off, or `part.glow`. A part shines with the stronger of the two. The colour's `LUMINANCE` of 0 to 255 counts as its square root, because the library's own glow colours have 15. [issue 47; our own design]
- It glows in its own colour. Parts of several colours chosen together glow each in its own, so no glow colour is asked for. A printed part glows in every colour of its print. [issue 47; our own design]
- Decided in 0.41.0 (issue 51): a glow may have a colour of its own, `glow_colour`, `#RRGGBB`, set with Glow colour in Details or `part.glow` with `colour`; `own`, As the Part, takes it away, and so does stopping the glow. The stronger glow brings its colour along when a use of a submodel reaches the parts inside. [issue 51; our own design]
- Decided in 0.41.0 (issue 51): four scene settings (15.7a) count for all glowing parts together. `glow` multiplies every glow, 100 being the brightness of before; `halo` and `halo_size` the halo's strength and reach; `glow_light`, 0 at first, lets the four brightest parts light their neighbours in the view, without shadows. Render Image multiplies by `glow` and lights with every glowing part whatever `glow_light` says. Manual pictures keep the plain strengths. A halo fades over what stands near it and is not cut off by it. [issue 51; our own design]
- The glow of a use of a submodel reaches every part inside, as its hiding does; unpacking the use hands it on to the parts. Copies, mirrors, arrays, stacks and chains glow as their originals do. [our own design]
- In the 3D view a glowing part keeps its brightness when the lights are low or out, and from a glow of 20 a soft halo of its colour stands behind it. The view does not light its neighbours with it; Render Image does, and the ground as well. [our own design]
- An x-ray view shows the glow; a wireframe has no faces and shows none. Pictures, manuals and play show it as the view does. [our own design]
- It is part of the model, not of the way of looking at it: one undo step, kept in the project file and written into `.ldr` and `.mpd` as `NEXT GLOW` (`LDRAW.md`), so other programs open the file and show the part without it. The parts list does not tell glowing parts from others. [our own design]
- `.glb` carries it as the material's `emissiveFactor` and `.obj` as `Ke`. [our own design]

### 15.7d Materials (decided in 0.41.0)

- A placement may be made of a surface material: `material` with `id`, `size` (LDU to one tile, 2 to 20000, 80 at first), `tint` (percent of the part's own colour in it, 0 at first) and `depth` (percent of its relief, 0 to 300, 100 at first). Ids are `form/<name>` for the family's 2,978 presets, `yours/<name>` for the person's own and `patina/<name>` for the ones the drawing program brings. The model holds this reference only, never a picture. [issue 51; our own design]
- Material in Details, Materials... in the Edit and right-click menus, and `material.list`, `material.put` and `material.clear` find it, put it on and take it off, one undo step each. `material.put` changes only what is given on a part that has one. An id that is not on this computer is refused when put on, and kept when a file with it is opened: the part is then drawn in a grey of its own until the preset is there. [our own design]
- It lies on the part in the part's own axes, seen from three sides and blended where they meet, since LDraw parts have no texture coordinates. It moves and turns with the part, and each placement starts at another spot. Faces with a colour of their own, such as prints, keep it; the faces in the part's main colour take it and are never see-through while they do. [our own design]
- A use of a submodel hands its material to the parts inside that have none, and to them when it is unpacked. Copies, mirrors and Build Tools hand it on. The part keeps its colour, and the parts list goes by it. [our own design]
- Two ways of drawing. Every preset has a picture with FormBlocks, whose flat half repeats without a seam; it is drawn at once, brightened by a factor measured from the picture. When FormMaterials is on the computer the maps (colour, relief, roughness, metal, hollows, own light) are drawn at 1024 pixels in the background and take the picture's place. FormMaterials is downloaded only when the person presses Download; no agent can do it or remove it, and the mobile apps have the pictures alone. [our own design]
- The view, the Realistic Viewport, pictures, videos and Render Image show materials alike. Manual pictures show the parts' own colours. `.glb` carries the colour and relief maps where they are drawn, with texture coordinates laid the same way, and the average colour where not; `.obj` the average colour. [our own design]
- Decided in 0.42.0: the preset's own picture is made four times as large in each direction by the engine, with a small network that comes with FormBlocks (`app/data/sharpen`), and a relief is read off it. It shows at once as it is, and both take its place together when they are ready, once per material and computer; they are kept in the data folder. This needs no graphics card and no download, and works on phones. Roughness and depth come from the preset's recipe. Maps FormMaterials drew still go first. `.glb` carries the enlarged picture and its relief when no drawn maps are there. [our own design]
- Decided in 0.42.0: step pictures, the cover and the finished model of a building manual show materials; the parts box and the parts list show the part's own colour. `layout.picture.materials`, Materials on Parts, switches it, on at first. This takes the place of "Manual pictures show the parts' own colours" above. [our own design]

### 15.7e Environments and floors (decided in 0.41.0)

- `environment` names one of 16 photographed places that come with FormBlocks (`scene.environments`), `environment_turn` turns it, 0 to 360 degrees, and `environment_light` is its brightness, 0 to 400 percent. It takes the place of the studio's lamps and of `ambient`; `exposure`, the model's own lights and shadows work as before. Applying a ready-made setup takes it off. `background` `environment` shows the place itself, and falls back to `display` when none is chosen. [issue 51; our own design]
- Every environment is brought towards the brightness of the studio light when it is read, so a change of place changes the light and not the exposure; a night stays darker than a noon. Its brightest place, when it stands out, is drawn as a light of its own: in the Realistic Viewport it casts the shadows, and Render Image follows it as a sun when it is one small place and else finds the bright places by how bright they are. The plain view takes the light from above, from below and that sun. The Flat style ignores it. [our own design]
- `floor` is `none`, `plain`, `checker` or a material's id, with `floor_colour`, `floor_second`, `floor_gloss` (0 to 100 percent) and `floor_size` (LDU to one square or tile). It lies under the lowest part, its pattern fixed to the world so that it does not slide while the model grows, and fades out between 5 and 14 times the model's radius. From below it is not seen. It takes the place of the unseen floor of 15.7b. Pictures have it when their background is the scene's, Render Image when the ground is on as well; white and transparent ones keep the unseen floor. Render Image mirrors in it; the view does not mirror the model. [issue 51; our own design]
- Decided in 0.42.0: the view, the Realistic Viewport, Save Picture and videos mirror the model in a floor that is shiny enough, from about 50 percent of `floor_gloss` on, and in a material as smooth as that. The mirror is blurred by the roughness. A floor gives back 4 percent of the light when matt and 34 percent when polished, seen from straight above, and more at a low angle, the same in the view and in Render Image, so the mirror is seen from the usual corner view too. [our own design]
- Decided in 0.42.0: the environments are 8,192 by 4,096 pixels where they are seen, 4,096 by 2,048 where a finger is the pointer. Their light is computed from a small copy. [our own design]

### 15.8 The Scene workspace (decided in 0.33.0)

- The Scene workspace has, at the left, Ready-made lighting (a drawn card for each setup of 15.6e, the one in use marked) and, as two tabs, Lights and Cameras; at the right Settings; at the bottom a small picture through each camera, Add camera, Save Picture and Render Image. [our own design]
- Settings shows the chosen light, the chosen camera, or, with neither chosen, the scene: its settings (15.7a) and the choices of Display (15.6b) that matter here. D and the Display button lead there in this workspace. Sliders show their change in the view while dragged and send one command, one undo step, when let go. [our own design]
- Lights and cameras stand in the 3D view as round marks of one size on the screen, a light's in its own colour, dimmed when off, with a thin shape that shows where each points. A light outside the view waits at its edge, on the side where it is. Press a mark to choose it, drag it to move it, or use the three arrows of the chosen one. The round target of the chosen one is dragged onto what it should point at. Esc during a drag puts it back; Delete removes the chosen one when no part is selected; a click on nothing chooses the scene again. Parts are picked as elsewhere. [our own design]
- The marks are never in a picture, a video, Play Build or a thumbnail. They show in the Scene workspace, and in Build when the person turns that on; this choice is the window's, not the model's. [our own design]
- Where it stands: a round pad seen from above, with the front at the bottom and a small arrow where the person looks from. The dot's side is the side the light or camera stands on, the middle is straight above, the rim level with what it points at. Height and distance have sliders, and Exact place takes numbers in LDU. [our own design]
- Look Through shows the view through a camera, with a bar that names it. The view is held: turning, panning and zooming do nothing but point at the switch "Camera follows the view"; with that on, the camera takes each new view, one undo step each. Changes of the lens, roll, place and shape show at once. Done, Esc or leaving the workspace goes back to the view from before; going to another view by a key, the cube or an agent ends it there. While looking through a camera, Save Picture and Render Image take its view, shape and blur. [our own design]
- The lens is given in millimetres and as Wide (24), Normal (50) and Close-up (85). Background blur is a strength from 0 to 100 percent, which is an f-number of 32 at the least and 1 at the most; "Sharp on selected part" sets the focus distance to the middle of the selection. [our own design]
- Cameras and saved views are one list. The view menu (15.6) calls them cameras: Add camera from this view, Rename a camera, Delete a camera. [our own design]

## 16. Undo and redo

### 16.1 What the person can do

- Ctrl+Z (Cmd+Z) undoes the last change; Ctrl+Shift+Z or Ctrl+Y redoes it. [S28]
- The Edit menu names what will be undone and redone, for example "Undo move 3 parts". [our own design]
- "History" in the Edit menu lists the changes made since the model was opened, newest first; choosing one undoes back to just after it. [our own design]

### 16.2 Rules

- Every command marked "changes the model" in this specification is one undo step, however many parts it touches; so are hiding and showing. [S21; our own design]
- Selection, camera moves, settings and walking through steps are not undo steps. [our own design]
- Undoing a change brings back the selection that went with it and shows the step and submodel where it was made, so the person sees what came back. [S21; our own design]
- A new change after an undo clears the redo list. [our own design]
- The history holds the last thousand changes; older ones drop off the end. [our own design]
- Saving does not clear the history. When undo or redo brings the model back to its saved state, the unsaved mark goes away. [our own design]
- Opening a model or starting a new one starts a new history. [our own design]
- Changes made by the command line or an agent to the model open in the window go into the same history, labelled with where they came from, and can be undone by the person like any other. [our own design]

### 16.3 Edge cases

- Ctrl+Z during a drag or while a ghost is held cancels the drag or the pick; it does not undo an earlier change. [our own design]
- A change that failed was never made, so it leaves nothing to undo. [our own design]

### 16.4 Commands

| Id | Window | Kind |
| --- | --- | --- |
| `edit.undo`, `edit.redo` | Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y | changes the model [S28] |
| `edit.history` | Edit, History | reads only [our own design] |

- Every change command answers an undo label, so an agent can tell the person exactly what to undo. [our own design]

## 17. Preferences

### 17.1 How they are reached

- Ctrl+comma (Cmd+comma on macOS) opens the preferences panel; it is also in the app menu on macOS and the Edit menu elsewhere. [our own design]
- The panel has a search box and six pages: General, Building, Appearance, Camera, Keys, Library and agents. [our own design]
- A change takes effect at once; there is no OK button. Each page has "Reset this page". [our own design]

### 17.2 The pages

| Page | Setting | First value | Source |
| --- | --- | --- | --- |
| General | Another copy waits under the pointer after a drop | on | [S22] |
| General | Snap, grid step and overlap check for new models | on, Stud, off | [S29, S34, S35; our own design] |
| General | Safety copy interval | every 2 minutes; can be off | [S21; our own design] |
| Building | Angle step, which took the place of the fine rotation angle in 0.5.0 (5.2); also the status bar button beside the grid step | 90 degrees; 45, 22.5, 15, 5 or 1 | [S21, S24, S25; our own design] |
| Building | Show connection points on hover (`show_connectors`), since 0.13.0 (5.6a); also Shift+L, Search Commands and `view.connectors` | off | [S66; our own design] |
| Building | Strict seating: refuse a seat that would leave a stud standing under a wall (`CONNECTIONS.md`, "Choosing the seat") | on | [our own design] |
| Building | Fade earlier steps while walking | on | [S37; our own design] |
| General | How far Nudge Up and Nudge Down go (`lift_step`), since 0.30.0 (5.3) | the grid step; 8, 10 or 24 LDU | [issue 43; our own design] |
| Touch and handles | Touch keys, their side and size, stick speed, stick with a mouse, handle size, since 0.30.0 (15.1a, 5.3) | on touch screens, right, medium, 100%, off, 100% or 150% on touch | [issue 43; our own design] |
| Workspace | Workspaces and panels of one's own, the panels of the open workspace, Lock Panels, the tool rail, what shows on the view, since 0.35.0 (1.1c); Reset this page puts back all but the person's own workspaces and panels | as in 1.1b and 1.1c | [our own design] |
| Appearance | Theme | dark; light, or follow the system | [S21; our own design] |
| Appearance | Edge lines on parts | on | [S1; our own design] |
| Appearance | Ground shown | on | [S28] |
| Appearance | Reduced motion | follow the system | [our own design] |
| Appearance | Thumbnail size | middle of three | [S16] |
| 3D space | Field of view for perspective | 30 degrees | [our own design] |
| none yet | Wheel direction; the window has no such setting, and rolling the wheel forwards zooms in towards the pointer | fixed | [our own design] |
| Keys | A key for every command | the map of section 18 | [S21, S24, S42] |
| Library and agents | Library folder, update name, attribution; "Check for an update" and "Use another folder" | the folder found or fetched | [S6, S7, S11; our own design] |
| Library and agents | MCP tools on or off, and whether agents' changes ask first | on; each change or file command from an outside agent asks, with deny, allow once and always allow for that agent, until the person chooses always allow or allows or blocks every outside agent (0.3; decided in 0.3.0 for what was built, replacing "ask once per session") | [our own design] |

### 17.3 Rules

- Preferences belong to the person on this computer and are kept in FormBlocks' own settings file, never in a model. [our own design]
- Decided in 0.30.0: on a phone or tablet the window's own settings (theme, accent, density, language, view layout, panel sizes) come back at every start and hold before the first frame, whatever address the engine has that day. They are kept in `window-store.json` in the data folder, saved a quarter of a second after a change and at once when the app leaves the screen, and never hold a key. [issue 43; our own design]
- Changing a key warns when the key is already used and offers to swap or cancel. [S21]
- The library is never fetched or checked for updates over the network unless the person asks, on the library card or with "Check for an update"; this is FormBlocks' only network use. [S6, S7; our own design]

### 17.4 Edge cases

- A settings file that cannot be read is set aside under a new name and the first values are used; the person is told once. [our own design]
- A library folder that has gone missing brings back the library card of section 1.3 at the next start. [our own design]

### 17.5 Commands

| Id | Window | Kind |
| --- | --- | --- |
| `prefs.get` (name, or all) | preferences panel | reads only [our own design] |
| `prefs.set` (name, value) | preferences panel | settings [our own design] |
| `prefs.reset` (page, or all) | "Reset this page" | settings [our own design] |
| `keys.list`, `keys.set` (command, keys, swap), `keys.reset` (command, or all) | Keys page | reads only; settings [S21, S24] |
| `library.status`, `library.locate` (folder), `library.fetch` (consent), `library.check_update` | Library page, library card | reads only; changes files and uses the network after consent [S6, S7, S8] |

- `library.fetch` refuses to run without an explicit consent argument naming the address and the licence it will accept; agents cannot give that consent, only the person in the window or at the command line can. [S8, S11; our own design]
- The keys commands, decided in 0.7.0: the window tells the engine each command's first keys when it starts, and the engine keeps that list in its data folder, so `keys.list` answers with no window open from the last list a window gave. `keys.set` gives a window command the keys listed (an empty list is no key) and is refused, with a sentence naming the other command, when a key belongs to another command, unless `swap` is true, which gives the other command this one's present key in its place, as the Keys page's Swap does; the keys the Mac keeps, Tab, Shift+Tab, Shift+F10, the Menu key, Ctrl+J and the reload and developer keys are refused as on the page.
  `keys.reset` puts one command's first keys back, refused when another command now has one of them, or every command's with no command named. They change only the person's settings, never the model or a file, and are no undo step. Changed in 0.11.0: `keys.set` and `keys.reset` are of kind `setting`, so an outside agent's call waits for the person, unlike `snap.set`, `grid.step` and `angle.step` (0.3); the window applies a change at once and the Keys page shows it. [our own design]

## 18. Keyboard and mouse conventions

### 18.1 Rules

- Ctrl in this specification is Cmd on macOS, and Alt is Option. [S28]
- Single-letter keys act only when the keyboard is not in a text field; in a text field they type. [our own design]
- Letters are matched by the character the key types, so the map works on other keyboard layouts; digits use the digit row. [our own design]
- Esc steps back one level at a time: it cancels a drag or a held ghost, then clears the selection, then leaves the submodel being edited, then returns to the select tool. [S22, S27, S32; our own design]
- Every menu item and every button of the top bar, the status bar and the step strip shows its key in its tooltip or beside its label. [S15]
- Every key can be changed on the Keys page of preferences (section 17). [S21, S24, S42]
- Mouse buttons 4 and 5 show the previous and next step. [S21]

### 18.2 The default key map

| Key | Action | Source |
| --- | --- | --- |
| Ctrl+N, Ctrl+O, Ctrl+S, Ctrl+Shift+S | new, open, save, save as | [S28] |
| Ctrl+E | export LDraw | [our own design] |
| Ctrl+Shift+P | save a picture of the view | [our own design] |
| Ctrl+Z; Ctrl+Shift+Z or Ctrl+Y | undo; redo | [S28] |
| Ctrl+X, Ctrl+C, Ctrl+V | cut, copy, paste as a ghost | [S28] |
| Ctrl+D | duplicate as a ghost | [our own design] |
| Ctrl+Shift+D | duplicate in place, overlapping the originals (0.14.0) | [issue 17; our own design] |
| Shift+B | Build Tools panel (0.16.0) | [our own design] |
| Delete (Backspace on macOS) | delete the selection | [S28] |
| Ctrl+comma | preferences | [our own design] |
| Ctrl+F | search parts | [S19] |
| Ctrl+backslash | hide or bring back the side panels | [S28; our own design] |
| V | select tool | [S28] |
| Q | cycle the select tool's pick modes | [S31; our own design] |
| C | stamp tool | [S27] |
| J | Turn Tool | [our own design] |
| N | Pivot Tool, built in 0.37.0 (5.2) | [issue 47; our own design] |
| L | join tool, built in 0.13.0 (5.6a) | [S66; our own design] |
| Shift+L | Show Connection Points on or off, built in 0.13.0 (5.6a) | [S66; our own design] |
| B | brush | [our own design] |
| I | sampler | [our own design] |
| K | hide tool, decided in 0.7.0 (9.1) | [S36; our own design] |
| Context menu key, Shift+F10 | the viewport's context menu, built in 0.7.0 (18.5) | [our own design] |
| M | show or hide move handles | [our own design] |
| Ctrl+A, Esc, Ctrl+I | select all, select none, invert | [S28, S31; our own design] |
| R, T, Y (Shift reverses, Alt turns by the angle step, 5.2) | turn, tip, roll | [S24; our own design] |
| A | next angle step: 90, 45, 22.5, 15, 5, 1 degrees (decided in 0.5.0) | [our own design] |
| Shift+A | the angle step before, built in 0.13.0 | [S66; our own design] |
| Arrow keys; Shift+Up, Shift+Down (Alt for one LDU) | nudge across; nudge up and down | [S14, S26; our own design] |
| Ctrl with an arrow; Ctrl+Shift with an arrow | turn or tip a quarter turn; turn or tip by the angle step, 45 degrees until 0.13.0 (decided in 0.8.0, 5.3; swapped with the nudges by "Arrow keys turn parts") | [S66; our own design] |
| Space | drop the held ghost | [S22] |
| S | snap on or off | [S29; our own design] |
| G | next grid step | [S34; our own design] |
| Shift+G | the grid step before, built in 0.13.0 | [S66; our own design] |
| O | overlap check on or off | [S35; our own design] |
| H, Shift+H, Alt+H | hide selection, show all, hide all but the selection | [S28, S36; our own design] |
| Ctrl+G, Ctrl+Shift+G | pack into a submodel, unpack | [S28, S30] |
| Enter | enter the selected submodel | [S32; our own design] |
| Comma, full stop, Home, End | previous, next, first, last step | [S14, S15; our own design] |
| Shift+comma, Shift+full stop | move the selection to the previous or next step | [S21; our own design] |
| Ctrl+Enter | new step after the one shown | [S28, S33; our own design] |
| F, Shift+F | fit all, fit selection | [S42; our own design] |
| Alt+1 to Alt+6, Alt+0 | front, back, left, right, top, bottom; corner view | [S42; our own design] |
| P | perspective or orthographic | [S42; our own design] |
| Ctrl+=, Ctrl+minus | zoom in, zoom out | [S28] |

### 18.3 The default mouse map

| Gesture | Action | Source |
| --- | --- | --- |
| Left click on a part, on empty space | select it; clear the selection | [S31] |
| Shift+left click, Ctrl+left click | add to the selection; toggle in the selection | [S31; our own design] |
| Left drag from empty space | box selection, direction decides wholly inside or touching | [S31; our own design] |
| Left drag on a part | move the selection | [S24] |
| Alt+left drag on a part | copy the selection, decided in 0.4.0 (5.1) | [our own design] |
| Left drag on a ring of the pivot dial; with Shift | turn the selection in angle steps; in whole degrees, decided in 0.5.0 (5.2) | [S25; our own design] |
| Left or middle drag on the dot in the middle of the pivot dial; with Shift | move the pivot in steps; by single LDU, built in 0.13.0 (5.2) | [S66; our own design] |
| Left or middle drag on an arrow at the pivot dot, pivot tool on; with Shift; G while dragging | move the pivot along that axis in grid steps; by single LDU; the next grid step, re-snapped at once (5.2, issue 33) | [issue 33; our own design] |
| Middle click on a part with the pivot tool on | set the pivot there, built in 0.13.0 (5.2) | [S66; our own design] |
| Double click on a use of a submodel; on empty space | enter it; leave to the level above | [S32] |
| Right drag; Alt+left drag from empty space | orbit | [S14, S42] |
| Middle drag; Shift+right drag; Shift+Alt+left drag | pan | [S14, S42] |
| Wheel | zoom towards the pointer | [S42; our own design] |
| Middle click | set the focus point under the pointer | [S42; our own design] |
| Right click | context menu for what is under the pointer | [our own design] |
| Two-finger drag, Shift+two-finger drag, pinch | orbit, pan, zoom on a trackpad | [our own design] |

### 18.4 Commands

- Keys and gestures are not commands themselves: each one calls a command listed in the sections above, which is how the command line and MCP tools reach the same actions without a keyboard. `keys.list` answers the current map. [our own design]

### 18.5 The context menu in the viewport

- Built in 0.7.0. A right click on a part selects it first when it is not already selected, then opens the context menu for the selection; a right click on a part of a larger selection keeps the selection. The menu holds copy, cut, paste here, duplicate, delete, hide, hide others, select attached, select same part and colour, take its colour, and Details, which opens the Details panel; for one use of a submodel it adds Edit Submodel. Each action names its key where it has one. [our own design]
- A right click on empty space opens the menu for the view: paste here, Show all (with the number hidden, unavailable when nothing is), select all, fit, the corner view and the six preset views, the hide tool, and leaving the submodel being edited when one is. It keeps the selection. [our own design]
- The context menu key and Shift+F10 open the same menu with the keyboard while the viewport or nothing has the focus: for the selection, beside its centre on the screen, or for the view at the viewport's centre. The arrow keys, Home and End move between its items, Enter chooses, and Esc or Tab closes it and gives the focus back. [our own design]
- It closes on Esc, on a click or a right press anywhere outside it, on the wheel, on a move of the camera and when the window changes size. It is drawn above every panel and always fits inside the window, moved in from any edge it would cross; opening and closing it moves nothing else. [our own design]
- It never opens from a right drag, which orbits or pans, nor while a ghost or held copies wait, when a right click lets them go (4.3, 5.4). Hidden parts are passed through, so a right click over one answers for what is behind it. [our own design]
- Every action is a command already listed in this specification, so the menu adds no command of the engine; the window's own command to open it is `view.contextMenu`, Context Menu in Search Commands (the context menu key, Shift+F10), and the hide tool's is `edit.hideTool` (K). [our own design]

## 19. Saving a picture of the view

### 19.1 What the person can do

- "Save picture" in the File menu (Ctrl+Shift+P) opens a small panel and outlines in the viewport the frame the picture will have. [S21, S39; our own design]
- The panel offers: size in pixels (the viewport's own size, or 1920 by 1080, 1080 by 1080, 3840 by 2160, or typed), background (the theme's, white, or transparent), whether the ground is drawn, and which step (the one shown, or the whole model). [S37; our own design]
- "Save" asks where to put the PNG file; "Copy" puts the picture on the clipboard instead. [S39; our own design]

### 19.2 What the picture shows

- The picture is what the viewport shows, from the same camera and projection, with the same colours and edge lines. [S37, S39]
- Selection outlines, the ghost, move handles, the pivot dial, the path and the "Show all" button are never in the picture. [our own design]
- Hidden parts are not in the picture. [our own design]
- When the picture's shape differs from the viewport's, the camera keeps its height of view and the picture shows more or less at the sides. [our own design]
- When a step is chosen, the picture follows section 11.2: later parts left out, earlier ones faded if fading is on. [S37]

### 19.3 Rules and edge cases

- PNG is the only format in 0.x. [S39; our own design]
- Each side may be from 16 to 8192 pixels; a size outside that is refused before anything is drawn. [our own design]
- Saving a picture changes nothing in the model and is not an undo step. [our own design]
- A picture of an empty model is the ground alone, or an empty transparent image, as chosen. [our own design]

### 19.4 Commands

| Id | Window | Kind |
| --- | --- | --- |
| `picture.save` (path, width, height, scale, background, ground, step, view, fade) | Save picture, Save | writes a file [S37, S39] |
| `picture.steps` (folder, name, and the same size and look) | Save picture, Each Step | writes a file for each step [our own design] |
| none: the window alone | Save picture, Copy | clipboard [our own design] |

- A picture is drawn by the open window: the engine has no renderer of its own. `./formblocks cli run picture.save path=out.png width=1600 height=1200 view=corner step=5 background=transparent` asks the running window to draw the open model and writes the PNG. With no window open it is refused with a message saying so, and nothing is written; the command line does not open a hidden window. [our own design]
- Built in 0.4.0: `picture.save` takes `path`, `step` (`shown`, `all` or a number), `width` and `height` (both or neither), `scale` (1, 2 or 4 times the view), `background`, `ground`, `view` (`current` or a named view fitted to the model) and `fade`; `picture.steps` writes one picture per step as `name-01.png`, `name-02.png` and so on into an existing folder. Copy to the clipboard is a button of the window only, not a command. [our own design]
- An agent can call `picture.save` to look at its own work, which is how an agent checks a build visually. [our own design]

### 19.5 Building manuals (0.17.0)

- Make Building Manual (Mod+Shift+M, the File group of the command palette) lays the steps of the submodel being edited out as printable instructions, the instruction pages of 20.1 for one submodel. Since 0.34.0 it opens the Manual workspace, which took the place of the dialog. [our own design]
- The Manual workspace shows the manual as it will be printed, with nothing to choose first. Decided in 0.34.0. [our own design]
  - The middle holds one page. Pages turn with the buttons under it, Page Up and Page Down, the arrow keys, Home and End; the page fits its room or is zoomed by the buttons, Ctrl and the wheel, or + and -, and 0 fits it again.
  - The picture, the parts box, the step number, a sub-assembly, a detail, a note, the page number and the title are picked with a click, a tap or Tab. They are dragged to move and sized by their corners, or moved with the arrow keys and sized with + and -; Delete takes a detail, a note or a parts box away, and Escape puts a drag back. What moves follows the pointer at once; the page is laid out again when it is let go. A drag holds to the nine places of the step, with a line to show it, unless Ctrl or Alt is held; let go elsewhere, it stays there.
  - The row over the page names what is picked and holds what can be done with it: every step or this step, view, zoom, shape, words, line, arrow, reset, remove. Add Detail and Add Note wait for a click on the model.
  - The left column has two panels, Pages (small pages, drawn where they are looked at) and Steps (19.5b). The right column has one: saving on top, then Style, Picture, Parts box, Step number, New parts, Details and notes, Page, Cover and last page, Colours and type. A group that differs from the style says so and has a Reset.
  - The styles are shown as real small pages of the open model. Choosing another puts its own values back but keeps the view. Save as My Style keeps what was changed as a style of one's own.
  - Saving: PDF, Web page, Open in FormDesign. Each asks for a folder and makes one in it named after the manual; Open in FormDesign asks only the first time. Without FormDesign the PDF button opens the system's print window with the same pages. On a phone or tablet only Web page is offered. More choices holds the build video and every style at once. A bar shows how far the drawing is, with Stop.
- A manual is a cover with the finished model, one picture per step with the earlier steps faded and the step's parts in a callout (count, name, colour, and in the HTML each part drawn in its colour), and a parts list. The pictures are drawn by the window at the style's picture shape, 1800 pixels wide, once for every style that shares a shape and background; parts are drawn 256 pixels square. The engine lays the pages out in points and writes `manual.html`, positioned absolutely with `@page` set to the page size, to show and print in a browser. [our own design]
- The first 13 styles: Classic Booklet, Blueprint, Minimal, Playful, Technical Sheet, Night, Editorial, Retro Print, Widescreen, Pocket, Overview Sheet, High Contrast and Ink Saver; the 14th, Instruction, is 19.5a. They differ in page size (Letter, A4, A6, square, landscape, 16:9), steps a page (1, 2 or 4), where the callout sits, how the step number is drawn, colours, type faces, rules, grids and the cover. [our own design]
- With FormDesign found the engine also writes `manual.fdes`, an editable FormDesign document, and `manual.pdf`. FormDesign is looked for in this order: the `formdesign_path` setting (an app, a folder or a program), the `FORMBLOCKS_FORMDESIGN` variable, the program of the FormDesign that is open, the installed app (macOS Applications folders, Windows install folders and uninstall entries, Linux packages, an AppImage through its menu entry, Flatpak), FormDesign's source folder, then the PATH. The window says whether it was found, where and its version, with Find beside it, and what to do when it was not. Without it only the HTML is written and the answer says why; asking for FormDesign then is refused. Decided in 0.34.0. [S71]
- The document is laid out by the layout core FormDesign carries, not by its template filling, so every picture is the step it belongs to and the pages match the HTML. Text is real text in named paragraph styles based on Manual Text and Manual Heading; the palette is swatches; the layers are Background, Pictures, Parts, Details and Text; what repeats on every page, with the page number, is on a parent page; a parts box, a sub-assembly and a boxed note are each one group; pictures are named, described and placed in frames. An item of a kind FormBlocks cannot send is left out and named in the answer. Decided in 0.34.0. [S71]
- A `manual.fdes` or `manual.pdf` that is not exactly the file FormBlocks last wrote there is never written over: the new ones are `manual-2.fdes` and `manual-2.pdf`, and so on, and the answer says so. Decided in 0.34.0. [our own design]
- Open in FormDesign: with FormDesign open the manual opens in it after the person agrees in FormDesign's own window (on macOS the system hands it the file); with it closed the app starts with the file. Decided in 0.34.0. [S71]
- `manual.install_templates` writes all the built-in styles and the person's own, filled with a short sample, as FormDesign templates, so they appear in its template gallery to start a manual by hand. Every template passes FormDesign's template check with no text too long for its frame. [S71]

| Id | Window | Kind |
| --- | --- | --- |
| `manual.styles` | the Manual workspace, Style | reads only [our own design] |
| `manual.make` (folder, style or all, title, view, formats, part_pictures, animation since 0.19.0) | the Manual workspace, PDF, Web page and Open in FormDesign, Build video | writes files; needs the window [our own design; S71] |
| `manual.install_templates` | none | writes FormDesign templates [S71] |
| `manual.formdesign_status` (0.34.0) | Preferences, Building and the Manual workspace, Find | reads only [S71] |
| `manual.open_in_formdesign` (file; 0.34.0) | the Manual workspace, Open in FormDesign | starts or asks FormDesign; an outside agent is asked about every time [S71] |

### 19.5a Manual pictures and custom styles (0.24.0, issue 30)

- Orthographic pictures: every step picture, the cover and the finished model are drawn with parallel projection, so a stud far from the camera is the same size as one near it and a part looks as it does in its callout. A style may ask for perspective, and `manual.make` takes `projection` (orthographic or perspective) to override it for one manual. [issue 30; our own design]
- New parts outlined: the parts a step adds are drawn with an outline around their outer edge in the style's highlight colour (red, `#e3000b`, unless the style says another), drawn over the picture, so they are found at a glance. Earlier steps are drawn in their own colours, not faded, in the styles that outline; a style may still fade them as well (`fade`). The outline is a style's `outline` (on in every style but Ink Saver) and `manual.make` takes `outline` to switch it. [issue 30; our own design]
- Insertion and exploded views: when a step's new parts go in from the side or from below, which the engine reads from the joins they make with earlier parts (a pin in a hole, a stud into a side anti-stud, a ball into a socket), the picture shows them pulled back along that direction by about one and a half times their size with an arrow in the highlight colour from where they are drawn to where they go. Parts that go straight down onto studs are drawn in place, as before: an arrow there tells nothing. The view of such a step is turned, when needed, so that the direction of insertion is not straight at the camera: a step whose parts go in along the line of view is drawn from the corner on the other side. A style's `explode` and `manual.make`'s `explode` switch it. [issue 30; our own design]
- Sub-assembly callouts: when a step's new parts join each other, other than by studs going straight down, they are built first in a callout box drawn beside the step picture in the style's panel colour: the new parts alone, pulled apart along the joins between them with arrows, then joined in the step picture with the insertion arrow. A step of one new part, or of parts that only stack, has none. [issue 30; our own design]
- Compact parts callouts: the step's parts are shown as small pictures of each part in its colour with its count under it ("2x"), in a box sized to what it holds, at the top left beside the step number. The box grows across first and then down, and the pictures shrink when a step has many parts, so the callout never takes more than about a quarter of the step's area and the step picture keeps the rest. Styles that name parts in words (Technical Sheet, Minimal, Editorial, Ink Saver) keep their lists; a style's `callout_look` is `pictures` or `list`. [issue 30; our own design]
- The finished model: after the last step, a page shows the completed model in its own colours, not faded, nothing outlined, from the front corner, large, and from the back corner and from above, smaller, beside it. A style's `final_views` and `manual.make`'s `final_views` switch it. [issue 30; our own design]
- Flat pictures: a style's `look` is `shaded` (the viewport's light) or `flat` (even light with edge lines, the Display panel's Flat, 15.6b), which reads like printed instructions; Instruction and Classic Booklet are flat. [issue 30; our own design]
- A 14th style, Instruction: white landscape pages, a large black step number, a light blue parts box with a black frame and the parts as pictures with their counts, new parts outlined in red, insertion arrows in red, sub-assembly callouts on a cream panel with a black frame, orthographic flat pictures and the finished model in colour from three sides. It is the default for new manuals. The 13 earlier styles keep their looks and gain the picture changes above. [issue 30; our own design]
- Custom styles: the person can make styles of their own. The groups at the right of the Manual workspace (Customise in the dialog until 0.34.0) start from any style and set its name, page size and shape, steps a page, colours (paper, ink, accent, panel, highlight), the step number's look, the callout's look and place, orthographic or perspective, flat or shaded, outline, fade, explode and the finished model page; Save as My Style keeps it (`manual.style_save`), and it is listed with the built-in styles and written into FormDesign's templates by `manual.install_templates`. Delete Style removes one (`manual.style_delete`). Custom styles are kept in the data folder, `manual_styles`, one file each, and never in a model. [issue 30; our own design]
- From FormDesign: the colours, type faces and page size of a FormDesign Brand or template can start a custom style (`manual.style_from_formdesign`, the From FormDesign list under Style, shown when there is one to choose): FormDesign's eight colour roles (paper, ink, accent, accent2, muted, tint, dark, light) are the same eight roles a manual style uses, and its display and text faces become the style's. The Brands and templates are read from FormDesign's own data folder (`FORMDESIGN_DATA_DIR`, else FormDesign in the home folder), read only; while FormDesign is open its built-in templates are listed too. A template that names a theme instead of colours gives that theme's colours and type, and its page size is read in FormDesign's units and paper names (0.34.0). With FormDesign found, a manual in a custom style is laid out by FormDesign as any other (19.5). [issue 30; S71; our own design]

| Id | Window | Kind |
| --- | --- | --- |
| `manual.make` (adds projection, outline, explode, final_views) | Make Building Manual | writes files; needs the window [issue 30] |
| `manual.style_save` (id, name, based_on, values) | Style, Save as My Style | writes a style to the data folder [issue 30] |
| `manual.style_delete` (id) | Style, Delete Style | removes a custom style [issue 30] |
| `manual.style_from_formdesign` (brand or template, name) | Style, From FormDesign | writes a style to the data folder [issue 30; S71] |
| `manual.formdesign_sources` | the From FormDesign list | reads only [issue 30; S71] |

### 19.5b The manual layout (decided for issue 33)

- A manual is laid out automatically or by hand, per submodel. Automatic is 19.5 and 19.5a unchanged: the model's own steps, with insertion arrows and sub-assemblies found from the joins. Manual is a layout of the manual's own, kept in the model: it starts as a copy of the model's steps, and changing it never changes the model's steps. The Steps panel of the Manual workspace (the dialog's Layout section until 0.34.0) shows the mode, the steps with their parts and, once parts are chosen, the tools below; a step's name shows its page; every change there is one undoable change and switches the layout to manual. [issue 33; our own design]
- Moving parts: a part is dragged from one step to another, or chosen and moved to a step by number or into a new step after its own; a step left empty is removed. A step is moved up or down. Start Again copies the model's steps once more and clears the pulled out parts and page choices. A part added to the model later goes into the manual step that matches its own step. [issue 33; our own design]
- Exploded parts: chosen parts or a use of a submodel are pulled out along an axis (up, down, plus or minus X or Z, in LDraw axes) by a distance in LDU, or by about one and a half times their size when none is given, and drawn there with an arrow and a dashed guide line in the highlight colour from where they are drawn to where they go in. A manual step with such marks shows only them; a manual step without them keeps the automatic arrows when the style has them. [issue 33; our own design]
- Submodel pages: a submodel used in the one being laid out can have pages of its own, a callout. Its steps (its own manual layout when it has one, else its model steps) come first, each page marked with its title, and the step where it goes into the main assembly shows it finished beside the step picture, outlined as a new part. That step is chosen by number, which moves its first use there. [issue 33; our own design]
- Page choices per step: a page break before it, how many steps share a page from it on (1 to 6, or the style's own), and whether its parts box is shown. A run of submodel pages always starts and ends a page. [issue 33; our own design]
- Pictures of a manual layout are framed on the whole model, as automatic ones are, show the parts of every earlier manual step in their colours and outline the step's new parts; earlier steps are not faded. [issue 33; our own design]
- The layout is kept as one `0 !FORMBLOCKS MANUAL` line per submodel (`LDRAW.md`), in `.fblk`, `.ldr` and `.mpd`, so it survives Save As LDraw; other programs ignore the line. [issue 33; our own design]

| Id | Window | Kind |
| --- | --- | --- |
| `manual.layout` (submodel) | the Steps panel | reads only [issue 33] |
| `manual.layout_mode` (mode) | Automatic, Manual | changes the manual layout [issue 33] |
| `manual.layout_reset` | Start Again | changes the manual layout [issue 33] |
| `manual.layout_move` (ids, to, new) | dragging part chips, Move, New Step | changes the manual layout [issue 33] |
| `manual.layout_reorder` (step, to) | a step's up and down buttons | changes the manual layout [issue 33] |
| `manual.layout_explode` (ids, axis or vector, distance, off) | Pull Out, In Place | changes the manual layout [issue 33] |
| `manual.layout_callout` (name, on, at) | Submodel pages | changes the manual layout [issue 33] |
| `manual.layout_page` (step, break, per_page, parts_list) | a step's New page, Parts box and Steps a page | changes the manual layout [issue 33] |

### 19.5c Fitted pages, details, notes and the preview (Decided in 0.34.0)

Where this section and 19.5 to 19.5b differ, this section holds. [our own design]

- Fitting: every picture is framed on what is drawn in it, exploded parts and arrows included, as seen from the chosen view, and fills 88 percent of its room unless the style says 50 to 100. The scale of the steps is `smart` (the default: larger while the build is small, changed only when it can grow by about a fifth, at most by half from one step to the next), `model` (one scale for all) or `step` (each as large as fits). The model never lies under the parts box, the step number, a sub-assembly, a detail or a note; it moves aside or is drawn smaller.
- Page layout: a style's `layout` places and sizes the picture, the parts box, the step number, the sub-assembly box, the detail callouts, the notes, the page number (a number, a progress bar or none) and the title, with their padding and gaps, in points or percent; `manual.layout_options` lists each with its choices and limits. A framed page keeps at least 10 points inside its frame. The parts box grows across, then down, then shrinks its pictures; its parts share one scale unless the largest is over about three times the smallest, when the difference is softened; counts are at least 9 points on Letter. Texts are measured, wrapped, or shortened with three dots, never cut off. A custom style may set all of it, and one saved before 0.34.0 opens with the layout of the style it came from.
- Views: front, back, left and right are drawn 12 degrees from above and turned 12 degrees, so studs and depth show; `flat` gives the straight view. `angle` (turn, tilt) replaces the view's own angle. The finished model page shows the chosen view large and two others.
- The outline and arrows get a pale or dark halo when their colour is close to a colour of the parts drawn; its width and the halo are the style's. Parts hidden behind others are still outlined.
- Fading: a style that fades does so in a manual layout too.
- A step's own view, angle and zoom are kept in the manual layout. A zoom above the largest that fits closes in on the new parts.
- Detail callouts: a round or square picture of chosen parts or of a spot, 1.5 to 6 times as large as the step's picture, with a ring on the picture, a line and a label if wanted, at a chosen side or corner or in the nearest free place. A style with `auto_details` adds one when a new part would be under about 30 points long on the page.
- Notes: up to 120 letters in a small box, with an arrow to parts or a spot. A step holds at most 8 details and 8 notes.
- Anywhere: the picture, the parts box, the step number, the sub-assembly, a detail and a note can also stand at any point, written as two numbers from 0 to 1, across and down: of the room left free for a box, of the whole room for the middle of the picture. What is set by hand stays exactly there, over the model too; the model still moves aside for a parts box, a step number or a sub-assembly unless the picture is set by hand as well.
- One step can place and size its picture, parts box, step number and sub-assembly for itself, over the style (`manual.step_layout`). The page number and the title are the style's.
- The look: the model keeps the style chosen for its manual, the values changed on top of it and the title (`manual.look_set`), one undoable change each, without switching the layout to manual. The preview and `manual.make` use it when no style is given. A style of one's own that is missing on another computer gives the first style with the same changes.
- Submodel pages are drawn without entering the submodel, so making a manual never changes what is being edited.
- The preview answers the same laid out pages as `manual.make` writes. Its pictures are drawn after the answer, kept in the data folder's `manual_cache` (at most about 400 MB, the oldest go first) by what they show, and read at `/api/manual/picture/<id>` with the window's key. A new preview stops the one before.
- `manual.html` has a list of its pages beside them, needs no script and no network, and prints one page to a sheet.

| Id | Window | Kind |
| --- | --- | --- |
| `manual.preview`, `manual.preview_cancel`, `manual.pick`, `manual.layout_options` | the Manual workspace | read only |
| `manual.detail_add`, `manual.detail_set`, `manual.detail_remove` | a step's details | changes the manual layout |
| `manual.note_add`, `manual.note_set`, `manual.note_remove` | a step's notes | changes the manual layout |
| `manual.step_view` (step, view, angle, flat, zoom, clear) | a step's view | changes the manual layout |
| `manual.step_layout` (step, layout, clear) | moving or sizing on the page, This step | changes the manual layout |
| `manual.look` | the Manual workspace | read only |
| `manual.look_set` (style, values, title, reset) | the Manual workspace's right panel; moving or sizing on the page, Every step | changes the manual's look in the model |
| `manual.make` (adds angle, flat), `manual.style_save` (adds view, angle, flat, auto_details, margin, corner, layout) | Make Building Manual, Customise | writes files |

### 19.5d Parts and arrows by hand on a page (Decided in 0.40.0, issue 51)

- On a step's picture, and on the pictures of a submodel's own page, single parts can be moved, outlined in a colour, left out, or shown alone. The model does not change; a manual made again keeps it. A part dragged nearly along one of the model's axes holds to that axis, unless Alt is held, and gets an arrow to its place unless that is switched off. [issue 51; our own design]
- Arrows of the person's own stand in the picture's space and turn with its view. The automatic arrows of a step can be taken over: they become the person's own arrows, to move or remove each, and can be given back. [issue 51; our own design]
- Each step turns and tilts by itself (`manual.step_view`), and one page holds 1 to 6 steps by its own number (`manual.page_steps`), whatever the other pages hold. The pictures' edge lines are 0 to 4 points thick. [issue 51; our own design]
- What a deleted part had goes with it. Undo takes back each change as one step. [our own design]
- Commands: `manual.part_move`, `manual.part_places`, `manual.part_mark`, `manual.part_hide`, `manual.arrow_add`, `manual.arrow_set`, `manual.arrow_remove`, `manual.arrows_own` and `manual.page_steps`. [our own design]

### 19.6 Play Build (0.18.0)

- Play Build (Shift+P, the View group of the command palette) animates the build of the submodel being edited without changing it. Parts arrive in building order: by step, then in the order they were placed. A bar above the step strip holds the kind, play and pause, start again, a scrubber, the time, speed (0.25 to 4 times), loop, Record and close; it is built once, and its text changes in place within reserved widths. Esc, the close button, `play.stop` or any change to the model ends it and the view returns as it was. [our own design]
- 15 kinds: rain down, step by step, exploded view, macro assembly (the camera close to each arriving part), manual flipbook, layer sweep, spiral in, grow, scatter and gather, wireframe to solid, orbit cinematic (one turn of the camera), colour sort, rewind, conveyor slide and pop in. Each kind's length follows the number of parts, from about 4 to about 40 seconds at 1 times, or is the seconds chosen as Length in the bar, 1 to 120. [our own design] Length decided in 0.31.0.
- The first picture stays 0.3 seconds before anything moves and the last one stays for the hold: 0 to 5 seconds, 2 when nothing is chosen, set in the bar and kept with its other choices. Both are real seconds at any speed. Looped play, Record, `play.frames` and `play.frame` honour the hold, and the bar's time and slider cover the whole run with it. Decided in 0.31.0 (issue 45). [our own design]
- A part that comes or goes is see-through, its faces and its edges, over any background, in the view, the Realistic Viewport and pictures. Its own inside never shows, parts behind it do, and see-through LDraw colours keep their look. Nothing is ever mixed toward a background colour. Decided in 0.31.0. [our own design]
- Decided in 0.31.0, how some kinds go. Step by step: a step's parts settle one after another, then a clear pause. Exploded view: the finished model opens out while the camera pulls back to hold all of it, then closes from the bottom, each part coming in above its place and down onto it. Flipbook: a quick dissolve between pages, the step's parts outlined, earlier steps see-through, everything back to full at the end. Layer sweep: layers by where a part's bottom stands, not its origin. Wireframe to solid: hidden lines are not drawn. Colour sort: bottom first inside each colour, with faint outlines of the parts still to come. Rewind: the finished model waits, a part is lifted only once nothing stands on it, and the last part stays. Pop in: from the part's own middle, passing its size by under 6 percent. Scatter keeps every part in the picture too. [our own design]
- Selection colours, turn rings, dots, handles, hover and join marks are not drawn while an animation is open, in the view, a recording or `play.frame`; they return when it closes. Decided in 0.31.0. [our own design]
- The animation is drawn by the window from the same parts the view draws; nothing is copied. A frame is a pose, a tint and how solid it is for every part, a function of time, so any moment can be drawn again exactly. [our own design]
- Record writes a WebM video of one run from the window's canvas, or an MP4 where the window can record nothing else and on an iPhone or iPad (decided in 0.36.0), through the save dialog in the desktop app or as a download in a browser. `play.frames` draws every frame through the window at the size asked and, with ffmpeg on the PATH, joins them into an H.264 MP4, so a video is smooth whatever the computer. [our own design]

| Id | Window | Kind |
| --- | --- | --- |
| `play.kinds` | the bar's kind list | reads only [our own design] |
| `play.start` (kind, speed, loop, hold, length), `play.stop` | Play Build bar, Shift+P, Esc | the window only; the model is not changed [our own design] |
| `play.frame` (path, kind, at, width, height, background, ground, view, hold) | none | writes a PNG; `at` counts the whole run with its hold; needs the window [our own design] |
| `play.frames` (folder, kind, speed, fps, video, keep_frames, size and look, hold, length) | Record writes WebM instead | writes PNG frames and an MP4 with ffmpeg; needs the window [our own design] |

### 19.7 One place to finish a build (0.19.0)

- Decided in 0.35.0, Share. A button of that name in the top bar opens one menu with everything a finished model can become, a plain sentence under each: Save Picture, Render Image and Record Video; Make Building Manual and Save Parts List; Export Model, Send to FormShot and Keep FormShot in Sync. Record Video (`file.video`, a window command) opens the Play Build bar in Build with its record button focused. The single file icons for these left the top bar; the File menu and the keys are as they were. Beside the menus the top bar has New, Open and Save with their words, then Undo and Redo. [our own design]
- Play Build and Make Building Manual are on the step strip (and in the top bar's tool row until 0.30.0), beside the step tools they build on; Play Build's button is lit while its bar is open. [our own design]
- The start card lists what to do once there are parts: join parts, Build Tools, Play Build and Manual, each with its keys, each running its command. [our own design]
- `manual.make` takes `animation`, a Play Build kind: the manual's folder also gets a 1280 by 720 video of the build in `video`, shown above the first page of `manual.html` and left out when printing. In the window this is Build video under More choices, for the web page. [our own design]
- Lists that scroll keep room for their scroll bar, so rows do not move when one appears. [our own design]

### 19.8 Chained animations, own types, presets and camera paths (Decided in 0.32.0)

- An animation is a named list of clips and a list of camera moves, saved in the model (at most 50, with up to 60 clips and 60 moves each). Clips play one after another. A clip has a type (one of the 15 kinds of 19.6, `still`, or `custom:` and an own type's id), a scope (all parts, a range of steps, colours, or chosen parts), a length (or the type's own), speed 0.25 to 4, direction, a delay before and a hold after, and how it joins the clip before: cut, fade, or overlap by some seconds. [our own design]
- A part shows the state of the clip playing when it is in that clip's scope; else the end of the last earlier clip that had it; else the start of the first later clip that has it; else it stands there. [our own design]
- Decided in 0.32.0, how a chain plays. A clip takes its parts over when its delay ends; until then they stay as they were. Overlap and fade bring the clip forward by their seconds, and a part that both clips have glides from the one to the other, or fades out and in again when it is a fade. A clip's length changes how close together its parts come rather than how fast each moves, as Length does in the Play Build bar. An animation lasts until its last clip and its last camera move are over; then it holds, parts and camera still, for its end hold, 0 to 60 real seconds at any speed. It has no start hold. In a chain Rewind takes every part away. When the animation has no camera moves, or while the camera is free, a kind that moves the camera (orbit, macro, exploded, scatter) does so during its clip; a camera move wins over it. While nothing moves the camera the person may, and the next move starts from there. [our own design]
- An own type can be watched on its own, again and again, on the open model, at most 8 seconds a round, or on a small stack of plain boxes when the model is empty. Parts never sink below the ground unless they come from there, and a part's scatter and random order are the same each time. When parts come one by one from the sides, the middle, by colour or at random, a plate that lies under a good part of the model comes first. [our own design]
- A camera move has a start, a length, an easing, a blend from the move before, and a source: a camera path, a saved view, an orbit, following the newest part, or free. An orbit starts from where the camera is. Its height is degrees above the model's middle, and its distance is a share: 1 shows the whole model, 0.5 is twice as near. Following uses the same share, 1 being the closeness of the macro kind. So both suit any model. [our own design]
- A camera path is 2 to 200 points (at most 50 paths in a model), each a place, a target, a field of view and a time; smooth or straight, open or closed, timed or at a steady speed. The way back of a closed path takes the average time between its points. A path is made from points, from saved views in order, or as a ring round the model, and can be reversed. [our own design]
- Animations and paths are part of the model: each change is one undo step and they are kept in `.fblk`, `.ldr` and `.mpd` (`LDRAW.md`). Deleted parts leave a clip's scope in the same undo step; a clip left without parts keeps its time and moves nothing. A step range moves with its steps when steps are added, split, joined, reordered or deleted, and one that reached the last step still does when steps are added after it. A renamed saved view is followed; a deleted path leaves its camera moves free. [our own design]
- An own animation type is a recipe: order, grouping, pace, where parts come from, spin, size, see-through, easing and edges. Every one of the 15 kinds has the recipe nearest to it to copy and change, and 11 more types are built in. Own types are files in the data folder's `animation_types`. An animation keeps a copy of the own types it uses, so it plays on a computer without them. [our own design]
- A preset is an animation for any model, with step ranges as shares from 0 to 1. Nine are built in; the person's own are files in `animation_presets`. Saving one turns clips for chosen parts into the steps those parts are in, and takes its types, paths and saved views along, with places measured by the model's size. Using one makes a new animation with a free name and adds what is missing. A clip whose share holds no step of a short model only keeps its time. [our own design]
- A preset is shared as one `.json` file marked with its format and version, checked field by field when it is read, at most 1 MB. Unknown fields are dropped, nothing in it is run, and no path in it is followed. [our own design]

| Id | Parameters | Kind |
| --- | --- | --- |
| `anim.list`, `anim.get` | `anim.get`: animation | reads only |
| `anim.save` | name, clips (type names), animation (a whole one), loop, replace | changes the model |
| `anim.rename`, `anim.remove` | animation; to | changes the model |
| `anim.types`, `anim.presets` | none | reads only |
| `anim.type_save` | name, recipe, description, copy_of, type | a setting |
| `anim.type_delete` | type | a setting |
| `anim.preset_save` | animation, name, description, replace | a setting |
| `anim.preset_apply` | preset, name | changes the model |
| `anim.preset_delete` | preset | a setting |
| `anim.preset_export` | preset, path (the text when left out) | writes a file |
| `anim.preset_import` | path or text | a setting |
| `path.list` | none | reads only |
| `path.save` | name, path (a whole one), from_views, seconds, smooth, closed, steady, replace | changes the model |
| `path.orbit` | name, turns, height, height_to, distance, count, seconds, fov, replace | changes the model |
| `path.reverse`, `path.remove` | path | changes the model |

`play.start`, `play.frame` and `play.frames` take `animation`, a saved animation's name or id, instead of `kind`; `manual.make`'s `animation` takes either. [our own design]

### 19.8a Movement (Decided in 0.40.0, issue 52)

- An animation may hold movements beside its clips and camera moves: a set of parts, the point they turn about, and keys, each with a time, a shift in LDU, a turn about an axis in degrees, and how it gets there from the key before: linear, in, out, in-out, hold, bounce, spring or back. A turn may go past a full turn. A movement is played on top of whatever the clips do to the same parts. [issue 52; our own design]
- Recording: `anim.record_start` remembers where every part stands. The person moves parts with any tool, and `anim.record_key` keeps each part that moved since the last key as a key at a time; parts that moved alike are one movement. `anim.record_stop` puts the model back. Undo works while recording. [issue 52; our own design]
- One gear does not turn another, and no joint is kept while a movement plays: each part does what its keys say. [our own design]
- A ready-made animation keeps no movements, because they belong to a model's parts. A deleted part leaves its movements, and a movement without parts goes. [our own design]
- Commands: `anim.record_state`, `anim.record_start`, `anim.record_key`, `anim.record_stop`, `anim.move_key` (a key without recording) and `anim.move_remove`. [our own design]

### 19.9 The Animate workspace (Decided in 0.32.0)

- With no animation in the model, a card over the 3D view offers three presets and Build It for Me, which makes an animation to suit the model: from four steps on, the first half rains down and the rest pops in; otherwise one type; then a turn round the finished model. A model without parts gets a button to Build instead. New Animation shows the same card. [our own design]
- The Library panel lists every type and preset with a sentence each, searchable; a type's picture moves while it is pointed at. Tapping a type puts it at the end of the chain and plays from there; dragging it to the timeline puts it where it is dropped (on touch after a short hold). Tapping a preset makes a new animation from it. A type can be previewed, copied and changed, and one's own changed or deleted. [our own design]
- The timeline shows the clips in a row, the camera moves under them and the end hold as its own block. Clips are dragged to another place, their right edge for their length; camera moves are dragged to another time and stretched at both ends, stay clear of each other, and snap to the ends of clips and moves and to the playhead. A camera move that begins or ends where a clip does keeps to that clip when clips change, unless moves would then meet. On touch the first tap chooses a block and the next drag moves it. Zoom, or fit to the width. [our own design]
- Without dragging: the buttons under the timeline move, split, duplicate and delete the chosen block. On a block the Left and Right arrows choose the next one, with Alt they move it, with Shift they change its length by 0.1 s; Ctrl+D duplicates, S splits, Delete removes. Space plays and pauses, and Shift+P does in this workspace. An animation keeps at least one clip. [our own design]
- Split makes two clips of one: the earlier steps, colours or parts in the first and the others in the second, cut at the playhead when it is inside the clip, else in the middle. [our own design]
- The Settings panel shows what is chosen: a clip (type, which parts, time, how it starts), a camera move (what it does and its values, time, pace, glide), or with nothing chosen the animation (name, total length, end hold, loop, Save as Preset). Changing the total length stretches every clip and move alike. [our own design]
- The type form changes an own type or a copy, in the groups Order, Where from, Motion and Look, with the result looping on the model. Distances are in studs. Surprise Me fills it at random. Nothing is kept until Save. A copy made from a clip takes that clip's place when saved. [our own design]
- Changes show at once and are kept in the model a moment later; what one drag or one control changes is one undo step. An edit of the model's parts stops the playback. [our own design]
- Save Video records the view as WebM, or draws every frame at a chosen size as an MP4 or as pictures through `play.frames`. [our own design]
- The Play Build bar's Open in Animate makes a new animation of the kind chosen there. With a saved animation in the bar it opens that one. `play.start` with an animation plays in Animate when that workspace is open, else in the bar. [our own design]

### 19.10 Camera paths in the 3D view (Decided in 0.32.0)

- The Camera Paths panel of the Animate workspace makes, lists and changes the model's camera paths. Add Point Here (Shift+K) adds the view as it is now as the next point; the first point begins a path, which is saved from its second point on. Record My Moves follows the view for up to 60 seconds and keeps the fewest points, at most 40, that give the same move. Ready-made paths suit any model: a ring, through the saved views, a fly over, a low sweep, a spiral up and a zoom in. [our own design]
- An open path is drawn over the 3D view: the line the camera flies, a numbered mark with its lens at each point, and a small camera at the time shown. The marks keep one size on the screen. The path is in no picture, render, thumbnail or recorded video, and it is hidden while an animation plays unless Show the path while playing is on. [our own design]
- A point is chosen by a click or tap and moved by dragging its mark, or along one axis or plane by its arrows; what it looks at is moved the same way. A click on the line adds a point there; with a finger the first tap shows the place and the second adds it. Delete removes the chosen point; a path keeps at least two. Each drag is one undo step. While a path is open, a plain drag turns the view, Shift and a drag moves it, and no part can be dragged. Esc goes one step back: the look through, the flight, the point, then the path. [our own design]
- A path has a length in seconds, is smooth or straight, open or closed, steady or timed, and looks at the model or where each point looks. A point has a lens angle, a time from the point before on a timed path, and looks at the model, at the selected parts or at a place of its own. [our own design]
- Look Through Path puts the view on the path; moving the view by hand ends that, and Use This View moves the chosen point there. A small window shows what the camera sees; phones have none. [our own design]
- The camera keeps the world's up. Where a path passes right over what it looks at, the turn that this needs is spread over the steep part. A point repeated later on a timed path is a pause. [our own design]

## 20. Later, described but not in this plan

These are outside FormBlocks 0.x. Each is described here so a later plan can pick it up from the same public sources; none of it is built in this pass. Each would be new commands in the same catalogue, reaching the window, the command line and the MCP tools together. [our own design]

### 20.1 Instruction pages

- A builder of printable instructions lays the model's steps out as pages: each step drawn from a chosen camera, with the parts it adds pictured and counted beside it, submodels built on their own pages before the step that uses them, a parts list at the end, and page numbers; pages are saved as PDF or as a set of pictures. The steps of section 11 and the pictures of section 19 are what it would build on. [S13, S33, S37, S46] Built for one submodel at a time in 0.17.0 (19.5); submodel pages within a manual are built in 0.26.0 with the manual layout (19.5b, issue 33), one level deep.

### 20.2 Photoreal rendering

- A renderer that traces light to make a realistic picture: soft shadows on a ground, reflective and transparent materials from the colour finishes, a choice of lighting, a quality setting that trades time for noise, sizes and formats, and a queue of pictures that render in turn. It would run as a separate, cancellable job that never blocks building. [S3, S43, S46] Built in 0.26.0 for issue 33, to this description: a Realistic Viewport setting (off by default; ambient occlusion, a generated studio environment, a soft key-light shadow on a shadow-catching ground, surfaces from the colour finishes, low, medium or high quality) and Render Image, a progressive path tracer on the GPU with bounce light and soft sun shadows, at the size and samples chosen, PNG only, queued and cancellable while building goes on. Commands: `view.realistic_toggle`, `picture.render`, and `realistic`, `realistic_quality`, `render_width`, `render_height` and `render_samples` in `view.display`. Other formats remain later work.

### 20.3 Stability analysis

- A check of whether a model would hold together and stand: parts with too little clutch marked from mild to serious, groups of parts that would fall marked under them, and a summary. It needs a measure of how firmly each connection holds, which the connection model of `CONNECTIONS.md` would have to grow. [S44]

### 20.4 A part designer

- A tool to make a part that is not in the library, or a printed version of one: shapes built from primitives or imported, decorations placed on faces, saved as an LDraw part file in the person's own parts folder, and kept apart from the official library. [S1, S18, S46]

### 20.5 Further connection kinds

- Connections beyond stud to anti-stud: pins and the holes that take them, axles that slide and turn in holes in fixed steps, clips on bars, hinges with a turning axis, ball joints, and the turning point of a turntable. Each would be a connector kind registered with the connection model and found from part geometry first, as `CONNECTIONS.md` does for studs, with the pivot tool of section 5.2 turning parts about the joints they make. [S25, S29, S46] Clips, bars and hinges were built in 0.5.0, pins and axles in 0.6.0, and joint-8 ball joints and the turning point of the library's turntables in 0.13.0 (`CONNECTIONS.md`, "Ball joints" and "Turntables").

### 20.6 Flexible parts

- Hoses, strings, chains and other parts that bend: the person places the two ends and the part is drawn along a curve between them, with a way to shape the curve, and the result saved so that other LDraw programs show the same bent shape. [S45, S46]

## 21. The command catalogue at a glance

### 21.1 How the command line and MCP tools reach a command

- `./formblocks cli run <area>.<verb> [name=value ...]` runs one command and prints its answer as JSON, one object, indented; `--compact` prints it on one line. The parameters are `name=value` words, each value read as JSON when it is JSON (`colour=4`, `position=[0,-24,0]`, `snap=false`) and as text otherwise, or one JSON object. A relative `path` is read from the folder the person ran the command in. `./formblocks cli commands [FILTER]` prints the catalogue. JSON is the default because agents and scripts read the command line too; the few subcommands that print lists for people (`parts search`) take `--lines` for one line per item. [our own design]
- Beside `run`, the command line has subcommands of its own for what is not a catalogue command or needs no running model: `doc`, `undo`, `redo`, `mcp`, `parts search`, `parts show` and `parts list` (13.5), `part-mesh`, `library status`, `library use`, `library fetch --i-consent`, `library check-update` and `colours`. [our own design]
- When a FormBlocks engine is running, the command acts on the model open in it, and the window shows the result at once; with none it runs in the command line's own process on the same data folder, so the same open model and its undo history carry across runs. Acting on a file without opening it (`--file <path>`, written back with `--save`) is not built in 0.2.0. [our own design]
- The command line exits 0 when the command did what was asked, 1 when it failed or was refused (and changed nothing), for example for want of consent, and 2 for a usage mistake, with a sentence on standard error. [our own design]
- Each command is also an MCP tool named `cmd_<area>_<verb>` (`part.place` is `cmd_part_place`) with the same arguments; the tool's description says its kind: reads only, changes the view, changes the model (one undo step), opens or writes files, or changes a setting the person keeps. Beside them the server offers seven fixed tools, each named `formblocks_` and a word: `formblocks_status` (call it first), `formblocks_list_commands`, `formblocks_get_doc`, `formblocks_folders` (where an outside agent may read and write files, 0.3; since 0.11.0), `formblocks_execute` (any command by its id), `formblocks_undo` and `formblocks_redo`. [our own design]
- Placements have short ids (for example `p12`) that stay the same for the life of the open model, including across undo and redo, so an agent can refer to the parts it placed. [our own design]
- Agents get the same answers a person sees: every change answers what changed, the new ids, the connectors joined and the undo label. [our own design]

### 21.2 The areas

The ids the engine's catalogue holds are the authority; this table is as of 0.36.0. The command tables of the sections above were written before the catalogue and use the plan's ids; where the two differ, the catalogue's id is the one every surface uses, and the section's id is given beside it here. [our own design]

| Area | Commands in the catalogue (kind) | The sections' ids they answer | Section |
| --- | --- | --- | --- |
| `model` | `new` (file), `open` (file), `save` (file), `save_as` (file), `insert` (change), `recent` (read), `report` (read), `tree` (read), `info` (read), `set_info` (change), `connections` (read, 0.16.0: groups that hold together, floating parts), `examples` (read, 0.21.0), `export` (file, 0.11.0) | `file.new`, `file.open`, `file.save`, `file.export_ldraw` (`save_as` with an `.ldr` or `.mpd` path), `file.insert_ldraw`, `file.recent`, the open report of 14.6, `model.tree`, `model.info`, `model.set_info` (title, author, licence; the name is `submodel.rename`) | 12, 13, 14 [our own design] |
| `part` | `place` (change), `place_at_ray` (change), `fit` (read), `pick` (read), `connectors` (read), `pivot` (read, 0.5.0: what the pivot dial turns about; `at` since 0.13.0), `connector_at` (read, 0.13.0), `join` (change, 0.13.0), `join_fit` (read, 0.13.0), `place_joined` (change, 0.13.0), `place_joined_fit` (read, 0.13.0), `move`, `move_at_ray`, `set_transform`, `rotate`, `recolour`, `duplicate`, `duplicate_at_ray`, `delete`, `hide`, `hide_others`, `show`, `mirror`, `pivot_set`, `pivot_reset` (change; the last three 0.24.0), `hidden` (read, 0.7.0), `free_connectors`, `ball_leans` (read) | `part.place`, the drop of 4.3 from the pointer's ray in the window's scene axes, `part.fit`, picking the placement under the pointer, `selection.move`, putting a dragged selection down from the pointer's ray (5.1), `placement.set`, `selection.rotate`, `selection.recolour` and `placement.colour`, `selection.duplicate` (by an offset, or as a ghost dropped from the pointer's ray, 5.4), `selection.delete`, `hide.set`, `hide.others`, `hide.show_all` (`show` with no ids), `hide.list` | 3, 4, 5, 6, 9 [our own design] |
| `select` | `get` (read), `set`, `add`, `remove`, `all`, `clear`, `invert`, `by_colour`, `by_part`, `by_part_colour`, `attached`, `floating` (view) | `selection.get`, `selection.set`, `selection.add`, `selection.remove`, `selection.all`, `selection.none`, `selection.invert`, `selection.by_colour`, `selection.by_part` | 6 [our own design] |
| `step` | `list` (read), `goto` (view), `break_after`, `delete`, `move_parts`, `move_to_new`, `reorder`, `rename`, `camera_set`, `camera_clear` (change), `covering` (read, 0.10.0) | `step.list`, `step.show`, `step.add`, `step.delete`, `step.move_parts`, `step.rename` | 11 [our own design] |
| `submodel` | `list` (read), `enter`, `leave` (view), `create`, `dissolve`, `independent`, `rename`, `delete` (change) | `submodel.list`, `submodel.enter`, `submodel.leave`, `submodel.pack`, `submodel.unpack`, `submodel.independent`, `submodel.rename`, `submodel.delete` | 10 [our own design] |
| `overlap` | `check` (read), `set`, `toggle`, `nested`, `nested_toggle`, `marks`, `marks_toggle` (view) | `overlap.check`, `overlap.set`, `overlap.nested` | 8 [our own design] |
| `snap`, `grid` | `snap.set`, `snap.toggle`, `grid.step`, `grid.next`, `grid.prev` (view) | `snap.set`, `grid.step`; the kind "settings" of 7.6 is registered as view: no undo step, no model change | 7 [our own design] |
| `angle`, `floor`, `joint`, `transform` | `angle.step`, `angle.next`, `angle.prev`, `floor.set`, `floor.toggle`, `joint.ball_limits`, `transform.space`, `transform.toggle` (view) | the angle step, the floor, the ball socket limits and the transform space of 5.2 and 17.2, registered as view like `grid.step` | 5, 17 [our own design] |
| `parts` | `search`, `show`, `list` (read), `list_save`, `favourites_export` (file), `favourites_import` (setting) | `parts.search`, `parts.info`, `parts.list`, `parts.list_save` | 2, 13 [our own design] |
| `colours` | `list`, `used` (read), `current`, `favourite` (view) | `colours.list`, `colours.used`, `colours.current`; the kind "settings" of 3.4 is registered as view, as for the switches | 3 [our own design] |
| `library` | `status` (read) | `library.status` | 17 [our own design] |
| `shadow` | `status` (read) | the shadow library of `CONNECTIONS.md` | 15.6d [our own design] |
| `clipboard` | `copy` (read), `cut`, `paste` (change) | `clipboard.copy`, `clipboard.cut`, `clipboard.paste` | 5 [our own design] |
| `build` | `array`, `stack`, `chain`, `wall` (change), `array_fit`, `stack_fit`, `chain_fit`, `chain_pairs`, `wall_fit` (read) | building in bulk, 5.6b, the same names | 5 [our own design] |
| `plan`, `bin` | `plan.get`, `bin.list` (read), `plan.set`, `plan.clear`, `bin.add`, `bin.remove`, `bin.fill`, `bin.clear` (change) | the plan and the parts bin of 15.6d, the same names | 15.6d [our own design] |
| `tabs` | `list` (read), `new`, `switch`, `close`, `next`, `prev` (file) | the tabs of 1.5, the same names | 1 [our own design] |
| `keys` | `list` (read), `set`, `reset` (setting) | the keys commands of 17.5, the same names | 17 [our own design] |
| `workspace` | `show` (read, 0.31.0), `export` (file, 0.35.0), `import` (setting, 0.35.0) | the workspaces of 1.1a and the saved ones of 1.1c, the same names | 1 [our own design] |
| `view` | `display`, `display_reset`, `realistic_toggle`, `connectors`, `connectors_toggle`, `panel_widths` (view), `display_get`, `panel_widths_get` (read) | Display (15.6b), connection points (5.6a), the panels' widths (1.2) | 1, 5, 15 [our own design] |
| `picture` | `save`, `steps` (file, 0.4.0), `render` (file, 0.26.0) | `picture.save`, `picture.steps`, Render Image of 20.2 | 19, 20.2 [our own design] |
| `camera` | `get` (read), `set`, `view`, `fit`, `orbit`, `zoom`, `pan`, `projection` (view), built in 0.7.0 | the `camera.*` ids of 15.7, the same names | 15 [our own design] |
| `views` | `list` (read), `goto` (view), `save`, `rename`, `delete`, `move` (change), built in 0.7.0 | the saved views of 15.5 | 15 [our own design] |
| `cameras` | `list` (read), `add`, `set`, `aim`, `duplicate` (change), built in 0.33.0 | the saved views seen as cameras (15.5), the same names | 15 [our own design] |
| `lights` | `list` (read), `add`, `set`, `remove` (change, 0.11.0), `aim`, `duplicate`, `setup` (change, 0.33.0) | the lights of 15.6e, the same names | 15.6e [our own design] |
| `scene` | `get`, `state` (read), `set` (change), built in 0.33.0; `environments` (read), 0.41.0 | the scene settings of 15.7a, 15.7c and 15.7e, the same names | 15.7a [our own design] |
| `material` | `list` (read), `put`, `clear` (change), built in 0.41.0 | the materials of 15.7d, the same names | 15.7d [our own design] |
| `formshot` | `status` (read), `send` (file), built in 0.11.0 | Send to FormShot (15.6e) | 15.6e [our own design] |
| `play` | `kinds`, `start`, `stop` (read), `frame`, `frames` (file), built in 0.18.0 | Play Build (19.6), the same names; `start` is refused when no window is open | 19.6 [our own design] |
| `anim` | `list`, `get`, `types`, `presets` (read), `save`, `rename`, `remove`, `preset_apply` (change), `type_save`, `type_delete`, `preset_save`, `preset_delete`, `preset_import` (setting), `preset_export` (file), built in 0.32.0 | saved animations, own types and presets (19.8), the same names | 19.8 [our own design] |
| `path` | `list` (read), `save`, `orbit`, `reverse`, `remove` (change), built in 0.32.0 | camera paths (19.8), the same names | 19.8 [our own design] |
| `manual` | `styles`, `layout`, `layout_options`, `look`, `preview`, `preview_cancel`, `pick`, `formdesign_sources`, `formdesign_status` (read); `layout_mode`, `layout_reset`, `layout_move`, `layout_reorder`, `layout_explode`, `layout_callout`, `layout_page`, `look_set`, `step_view`, `step_layout`, `detail_add`, `detail_set`, `detail_remove`, `note_add`, `note_set`, `note_remove` (change); `make`, `style_save`, `style_delete`, `style_from_formdesign`, `install_templates`, `open_in_formdesign` (file) | building manuals (19.5 to 19.5c), the same names | 19.5 [our own design] |

Undo, redo and the history are not catalogue commands: they are the MCP tools `formblocks_undo` and `formblocks_redo`, the command line's `undo` and `redo`, and the engine's history route (`edit.undo`, `edit.redo`, `edit.history` of 16.4). Fetching the library, using another library folder and checking for an update are the engine's library routes and the command line's `library fetch`, `library use` and `library check-update`, never catalogue commands, so no agent tool can start a fetch (17.5). [our own design]

Not yet in the catalogue, under the names they will take when built, in the catalogue's style: `select.box`; `submodel.new`; `model.recovery`, `model.close`, `model.convert`; `parts.categories`, `parts.thumbnail`, `parts.favourite`, `parts.recent`, `parts.hide`, `parts.category_order`; `app.state`; `view.panel`, `view.clear`, `view.layout_reset`, `view.ground`; `prefs.get`, `prefs.set`, `prefs.reset`; `picture.copy`, which stays a button of the window (19). [our own design]

- A command added later is added to this section in the same change, with its kind. An id, once released, is not renamed: agents and saved scripts call it. [our own design]

## 22. Files on phones and tablets

Decided in 0.30.0.

- On Android, iPhone and iPad no dialog shows, suggests or asks for a file path. The dialogs of sections 13, 14 and 19, Render Image, Make Building Manual, Record and the favourites file have no File or Folder row; their main button asks for the place. [our own design]
- The first export asks where exports go: a place chosen each time in the system's own window, or always the person's own folder, `Documents/FormBlocks/Exports` on Android and the Exports folder of FormBlocks in Files on iPhone and iPad. The answer is remembered and changed in Preferences, General. A kind of file is chosen in the same dialog when an export has more than one. [our own design]
- Always the own folder needs Android's All files access, asked for at that moment. Refused, FormBlocks says so, asks for a place instead and goes on doing so. Nothing else needs that access. [our own design]
- A file never replaces another in the Exports folder: the next free name is `name (2)`, `name (3)` and so on. A folder of files, such as a manual, one picture per step or an OBJ with its material file, is made as a new folder with the model's or the manual's name. [our own design]
- A model is always saved where the person chooses. Save on a model opened from or saved to a place of theirs writes there again, also after the app was closed. When the app may not write there, the notice says the model is saved inside FormBlocks only and names Save As. [our own design]
- The notice names the file and the folder it is in, after the system has it. When the system could not write it, the notice says that instead; with a folder it says how many of the files got there. [our own design]
- The command palette leaves out the engine's commands that need a typed path, since the window has its own for each. [our own design]
- What needs another program (terminals, agent programs in the dock, Chat with Claude Code, FormShot, FormDesign) says it is not available in FormBlocks for the system it runs on. [our own design]
- Decided in 0.37.0 (issue 47), Android's own bars: Preferences, Appearance, has a switch for the status bar and one for the navigation bar, and Full Screen (`view.fullScreen`, the View menu and Search Commands, on Android only) hides both or brings both back. The window grows into the room. A swipe from the edge shows a hidden bar for a moment, over the window. The app keeps the choice and applies it before the first frame. [issue 47; our own design]

## 23. iPhone and iPad

Decided in 0.36.0. [our own design]

- FormBlocks runs on an iPhone or iPad with iOS or iPadOS 17 or newer as an app that a person builds in Xcode with their own Apple Account, free or paid (`docs/ios/BUILD.md`). It is not signed or handed out by the project. The window and the engine are the ones of the desktop.
- Files saved in FormBlocks' own folder are in the Files app, under On My iPhone or On My iPad, FormBlocks. Saving elsewhere asks for a name and then a folder, asks before replacing a file, and a later save of the same model reaches the same file, also after a restart.
- A model opened from FormBlocks' own folder is changed where it is; one from any other place is copied into the folder Opened first, and the original is never changed.
- The window has the `phone` form on an iPhone. On an iPad it has the `desktop` form from 1024 points wide with a mouse or trackpad, the `tablet` form from 600 points, and else the `phone` form.
- When iOS closed the engine's port while the app was in the background, coming back opens it again and the window catches up; a start that fails shows its reason in a sentence and a Try Again button.
- The window's own settings (theme, density, panel sizes) are kept by the engine and put back before the first paint, also after a restart.
- The screen stays on while a build or a camera move is recorded, frames or pictures are saved, a picture is rendered, and a manual is made; it may go dark again 8 seconds after.
- Not available, because iOS lets no app start another program: terminal tabs and agent programs, laying out a manual with FormDesign, sending to FormShot, and movie formats that need FFmpeg. On every phone and tablet Save Video therefore offers the video of the view and pictures only, a manual's web page has no video, and `play.frames` answers in a sentence that it wrote pictures.
