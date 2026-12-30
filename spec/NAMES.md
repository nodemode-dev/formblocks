# Names

The names FormBlocks uses for its own features, tools and panels. None is taken from another product. Where a plain generic word exists it is used as it is. Code, commands, interface text and documents use these names and no others.

## The app and its parts

- **FormBlocks**: the app, an open brick building program.
- **engine**: the part of FormBlocks that owns the model, the library and every command; the window only shows and asks.
- **command**: one action in the command catalogue, the same for the window, the command line and the MCP tools.
- **command catalogue**: the one list of commands, grouped by area (`part`, `selection`, `step` and so on).
- **command line**: `./formblocks cli`, which runs one command without the window.
- **MCP tools**: the commands offered to agents, one tool per command, named `cmd_<area>_<verb>`, beside seven fixed tools named `formblocks_` and a word (`spec/SPEC.md` 21.1).
- **library**: the LDraw parts library on the person's computer, found or fetched with consent.
- **library update**: the name of the library release in use, such as `2026-10`.
- **library card**: the card in the viewport that finds or fetches the library, showing where from, how large and under which licence.
- **start card**: the card in the viewport when no model is open, with new, open and recent files.

## Units and things in a model

- **LDU**: the LDraw unit of length, about 0.4 mm.
- **stud**: the round knob on top of a part; also the 20 LDU pitch between studs.
- **anti-stud**: a place on the underside of a part that takes a stud.
- **connector**: a stud, an anti-stud or a later kind of joint, as `CONNECTIONS.md` defines.
- **brick**: a part 24 LDU high, or that height as a measure.
- **plate**: a part 8 LDU high, or that height as a measure.
- **part**: one shape from the library, named by its file number.
- **printed part**: a part with a decoration, listed apart from the plain part.
- **model**: what a person builds and saves: a main model and its submodels.
- **main model**: the top of a model's tree.
- **submodel**: a named group of placements that can be used many times like a part.
- **use**: one placement of a submodel inside another; all uses of a submodel are linked.
- **placement**: one part or use of a submodel with a colour, a position, a rotation and a step.
- **placement id**: the short id of a placement, such as `p12`, stable while the model is open.
- **step**: one building step of a submodel; every placement is in one step.

## Window regions

- **viewport**: the 3D view in the centre of the window.
- **ground**: the plane at height zero in the viewport, with stud lines; it acts as an endless plate.
- **top bar**: the row across the top with the menu, the model's file name, the file tools and the edit and window tools; FormBlocks has no separate toolbar row.
- **step strip**: the row under the viewport with the step controls, a chip per step and the New Step button.
- **status bar**: the line along the bottom with the selection, hints, the step, the pointer's position and progress.
- **parts palette**: the panel on the left for finding and picking parts.
- **Categories, Favourites, Recent, Hidden**: the four lists of the parts palette.
- **colour palette**: the panel at the top right with the current colour and all colours.
- **current colour**: the colour the next placed part gets.
- **Model tab**: the model tree in the right column.
- **model tree**: the tree of the model's placements and submodels in step order.
- **Submodels list**: the list under the model tree naming every submodel and its number of uses.
- **Steps tab**: the list of the steps of the submodel being edited.
- **step controls**: first, previous, next and last step, on the step strip.
- **details panel**: the panel at the bottom right showing and editing the selection's position, rotation and colour.
- **path**: the line at the top left of the viewport showing which submodel is being edited.
- **view menu**: the small menu at the bottom right of the viewport with views, fit, projection, saved views and the view switches.
- **context menu**: the menu a right click without a drag, the context menu key or Shift+F10 opens in the viewport, with the actions for the part under the pointer, the selection or the view; not to be confused with the view menu.
- **dock**: the family's panel under the status bar for terminals and agents.

## Building

- **pick**: choosing a part in the palette so that it can be placed.
- **ghost**: the half transparent part that follows the pointer before it is dropped.
- **drop**: putting the ghost down as a new placement.
- **seat**: to join a part to another through compatible connectors; a joined part is seated.
- **snap**: the switch that lets parts seat; with it off they follow the grid only.
- **grid step**: the size of a move when not seating: **Stud**, **Plate** or **Fine**.
- **nudge**: a move of one grid step by a key.
- **turn, tip, roll**: rotation about the up axis, about the screen's left to right axis, and about the axis into the screen.
- **angle step**: the step a turn on the pivot dial moves in and Alt with R, T or Y turns by: 90, 45, 22.5, 15, 5 or 1 degrees, shown in the status bar beside the grid step; it took the place of the fine angle in 0.5.0. Since 0.13.0 Ctrl+Shift with an arrow also turns by it, and a click on it in the status bar opens the list of steps.
- **pivot**: the point and axis a turn goes about: the centre of the selection's box, over the studs it stands on when it stands on any (since 0.13.0), the axis of the hinge a part is joined by, the centre of the ball it hangs on, or a point the person clicked or dragged the pivot dot to.
- **move handles**: the three axis arrows shown on a selection for moving along one axis.
- **overlap check**: the coarse check, with its switch, that keeps parts from being put inside each other.
- **select tool**: the default tool for choosing parts.
- **pick modes**: the select tool's modes: one part, same colour, same part, same part and colour, attached.
- **box selection**: choosing parts by dragging a rectangle.
- **invert**: selecting what was not selected and letting go of what was.
- **stamp tool**: the tool that picks up a copy of parts as a ghost, to be dropped again and again.
- **duplicate**: a copy of the selection as a ghost, from a key.
- **drag**: moving placed parts with the pointer; the part pressed on is grabbed and the selection moves with it, shown as ghosts until the button is let go.
- **pull**: the six pixels a press on a part must travel before it becomes a drag; less is a click.
- **copy drag**: a drag with Alt held at the press, which drops copies and leaves the originals.
- **held copies**: the ghosts of copies of the selection that Duplicate holds under the pointer until they are dropped or Esc.
- **rest**: what a ghost or a dragged part does when the place under the pointer would cut into another part: it stands on the lowest top under its whole footprint where it fits.
- **body slabs**: the stack of boxes, 4 LDU thick, that stands in for a part's body in the overlap check, following its outline up its height.
- **Turn Tool**: the tool that turns parts about a chosen point with a dial or a typed angle; called the pivot tool before 0.35.0, and still so in older paragraphs here and in `SPEC.md`.
- **pivot dial**: the ring about the up axis shown around a selection for turning it with the pointer; with the pivot tool, three rings, one for each axis; for a hinged part, one ring about the hinge.
- **pivot dot**: the dot in the middle of the pivot dial, dragged with the left or middle button to move the pivot; added in 0.13.0.
- **Pivot Tool**: the tool that moves the pivot and nothing else, by a click on a part, the dot or its arrows; added in 0.37.0.
- **kept pivot**: a pivot the person moved, kept with the last selected part in the model, its file and its copies; added in 0.24.0. **Reset Pivot** forgets it.
- **transform space**: whether the rings and move handles follow the model's axes, **Absolute**, or the last selected part's own axes, **Relative**; the status bar's switch and L; added in 0.24.0.
- **Floor**: the status bar's switch for whether the ground stops parts that are moved or turned; added in 0.24.0.
- **Grid** (switch): the status bar's switch that shows or hides the ground grid; added in 0.24.0.
- **Free**: the grid step that rounds nothing; added in 0.24.0.
- **Mirror Copy**: copying the selection mirrored left to right, swapping each part for its Left or Right counterpart; added in 0.24.0.
- **Instruction**: the 14th manual style, landscape pages with outlined new parts, insertion arrows and picture callouts; added in 0.24.0.
- **custom style**: a manual style the person saved from Customise in the manual dialog, or started from a FormDesign Brand or template; added in 0.24.0.
- **insertion arrow**, **sub-assembly callout**, **finished model page**: the parts of a manual picture and page added in 0.24.0 for parts that go in from the side, parts joined to each other before they go in, and the completed model shown from three sides.
- **join tool**: the tool that joins a connector of one part to a connector of another by two clicks, turning and moving the first part to meet the second; added in 0.13.0.
- **connector rings**: the small rings the join tool draws on the connectors of the part under the pointer: free, taken, nearest and picked; with **Show Connection Points** on, drawn on hover with the select tool too.
- **way**: one of the ways a pair of connectors can join, a quarter turn about a stud or either end round for a hinge; the join tool's Left and Right go through them.
- **turntable**: two parts, a base and a top, that turn about the vertical axis through their middle; a joint like a hinge.
- **ball joint**: a ball and the socket that holds it, the `ball` and `ball_socket` connector kinds; a part on one turns about the ball's centre.
- **square up**: what snapping does to a part a few degrees off square that will not seat as held: it stands it upright, and squares it to the model's axes if needed, before seating it.
- **glow**: a part shining in its own colour, or since 0.41.0 in a glow colour given to it, 0 to 100; added in 0.39.0. The halo is the soft light drawn behind it.
- **material**: what a part or the floor is made of, such as oak or copper, in place of plain plastic; added in 0.41.0. The material a colour of the library has, such as chrome or rubber, is its **finish**.
- **preset**: one ready-made material. **Shelf**: the presets of one kind. **Maps**: the pictures FormMaterials draws of a preset, for its colour, relief and shine.
- **environment**: a photographed place whose light falls on the model from all round; added in 0.41.0.
- **floor**: what the model stands on in the scene, as you see it; added in 0.41.0. The **ground** is the grid's plane and the shadow on it.
- **brush**: the tool that recolours each part it touches with the current colour.
- **sampler**: the tool that makes a clicked part's colour the current colour.
- **hide tool**: the tool that hides each part it touches.
- **Show all**: the button and command that bring every hidden part back.
- **hide others**: hiding every part except the selection.
- **freeze**, **frozen**, **unfreeze**: keeping a part in view where clicks and boxes go past it, and letting it be chosen again; added in 0.38.0.
- **pack**: making a submodel from the selection.
- **unpack**: putting a use's parts back into its parent.
- **make independent**: copying a submodel under a new name for one use.
- **edit in place**: working inside a submodel while the rest of the model stays faded.
- **open alone**: showing one submodel by itself, as if it were the main model.
- **walk**: showing the model step by step, later parts hidden and earlier ones faded.

## Model information and files

- **Model information**: the facts about the model as a whole: its name, description, author, licence line, file, counts and size, shown in the Info tab.
- **Info tab**: the fourth tab of the right column, after Parts, with the model information; named Info rather than About so it is not taken for the About FormBlocks dialog, which is about the app.
- **Parts tab**: the third tab of the right column, with the parts list.
- **parts list**: the table of every part and colour the model needs, with counts.
- **section**: one of the parts a side column is divided into, such as the colour palette, the tabs and the details panel, each with a header it can be folded to.
- **fold**: to close a section of the right column to its header; **open** it again with the header.
- **divider**: the line between two sections of the right column that is dragged to change their heights.
- **project file**: a `.fblk` file: the model as an LDraw multi-part document plus FormBlocks' own view state.
- **Export LDraw**: writing the model as a plain `.ldr` or `.mpd` file.
- **Insert LDraw model**: bringing another LDraw file in as a new submodel.
- **recent files**: the last ten files opened or saved.
- **safety copy**: the copy of an unsaved model written every two minutes to FormBlocks' own data folder.
- **recovery offer**: the question at start-up about safety copies left by an earlier session.
- **history**: the list of changes that can be undone.

## Camera and pictures

- **focus point**: the point the camera orbits about.
- **orbit, pan, zoom**: turning the camera about the focus point, sliding it sideways, moving it nearer or farther.
- **fit**: moving the camera so that every visible part, or the selection, fills the view.
- **corner view**: the starting view, looking down at the model's front left corner.
- **front, back, left, right, top, bottom**: the six preset views.
- **perspective, orthographic**: the two projections.
- **saved view**, also **camera**: a camera kept under a name in the model and its file, chosen again from the view menu; "View 1", "View 2" and so on until renamed. The `cameras` commands and the Scene workspace call the same thing a camera.
- **Save this view**: the view menu's item that keeps the camera as a saved view.
- **Save picture**: saving the viewport's view as a PNG file or to the clipboard.

## Workspaces, scene, animation and manual

- **workspace**: one of the window's arrangements for a kind of work: **Build**, **Scene**, **Animate** and **Manual**, or one a person made; added in 0.30.0.
- **animation**: named moves and camera of a model, kept in its file, played in the window and saved as a video.
- **clip**: one move of chosen parts or of the camera inside an animation, with a start and a length.
- **preset**: a ready animation that makes its clips from the model.
- **camera path**: a named line of keys the camera travels along.
- **detail**: an extra close picture on a manual's step page; **note**: a line of text the person adds to a page.

## Preferences

- **preferences**: the person's settings, in nine pages: General, Building, Workspace, 3D space, Touch and handles, Appearance, Keys, Library and agents, Providers.
- **key map**: the keys and mouse gestures that call commands; every key can be changed.
