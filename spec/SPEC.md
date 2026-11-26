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
- Panels that show a height also show it in plates and bricks, because "-48" is harder to read than "6 plates up". [our own design]
- Rotations are kept as the 3 by 3 matrix an LDraw file carries; panels show them as three angles in degrees about X, Y and Z. [S1; our own design]

### 0.3 One command catalogue

- Every action in this specification is a command in one catalogue owned by the engine. The window's menus, buttons, keys and mouse gestures, the command line `./formblocks cli`, and the MCP tools all call the same commands with the same arguments. [our own design]
- A command has an id written as `area.verb` (for example `part.place`), named arguments, and a result. The command line spells it `./formblocks cli <area> <verb> [arguments]`; the MCP tool is named `<area>_<verb>`. [our own design]
- Each command is marked as one of: reads only; changes the model (undoable); changes settings or files. MCP tools that change the model or files ask the person once in the window before the first change an outside agent makes in a session. [our own design]
- The window never changes the model by itself; it sends a command and draws what the engine reports back. [our own design]
- The command tables in each section below give the id, how the window reaches it, and its kind. They are the plan for the catalogue, not a final list of argument names. [our own design]

### 0.4 What the person sees while the engine works

- Every panel is in its final place and size from the first frame; content arrives into it without anything moving. [our own design]
- A command that takes longer than half a second shows its progress in the status bar and can be cancelled. [our own design]
- A command that fails changes nothing and says why in the status bar, in plain words, with the command id for reference. [our own design]

## 1. The window's regions

### 1.1 What the person sees

- A menu bar across the top holds file, edit, view, select, model, step and help actions; on macOS it is the system menu bar. [S13, S14]
- A toolbar under the menu bar holds the tools (select, stamp, pivot, hide, brush, sampler), the snap switch, the grid step, the overlap check switch, and the step controls. [S13, S15; our own design]
- The viewport fills the centre: the 3D view of the model on a ground grid. [S13, S14]
- The parts palette runs down the left side. [S13, S14; our own design]
- The right side is one column of three panels from top to bottom: the colour palette, a panel with two tabs (model tree and steps), and the details panel for the current selection. [S13, S14, S15; our own design]
- The status bar runs along the bottom: on the left what is selected and a hint for whatever is under the pointer, in the middle the current step and submodel, on the right the pointer's position on the grid in LDU, the snap and overlap states, and progress of long work. [S13, S14, S15]
- Below the status bar the family dock can be opened for terminals and agents; it is closed by default. [our own design]

### 1.2 Rules

- Panels are resized by dragging the separators between them; the viewport takes whatever room is left. [S15]
- Each side column can be collapsed to a narrow rail and opened again; one key hides both side columns and the toolbar at once for a clear view. [S15; our own design]
- The layout (column widths, collapsed panels, which tab is open) is saved when the window closes and restored at the next start. [our own design]
- The interface is dark by default, and its colours come from a theme that can be changed in preferences. [our own design]
- One model is open per window in 0.x. Opening another model when the current one has unsaved changes asks to save, discard or cancel. [our own design]
- The window title shows the model's file name and a mark while there are unsaved changes. [our own design]

### 1.3 Empty and first-run states

- With no model open the viewport shows a start card with "new model", "open", and the recent files list. [S15]
- When no LDraw parts library is known, the viewport shows the library card instead: find a library folder already on this computer, or fetch the library, with the address it will come from, its size, its licence and whose work it is shown before anything is downloaded. [S7, S8, S11; our own design]
- Until a library is present, the parts palette shows an empty state that points at the library card, and every command that needs a part answers that no library is installed. [our own design]

### 1.4 Edge cases

- When the window is narrower than 1024 pixels both side columns start collapsed; the viewport never gets narrower than 320 pixels. [our own design]
- A panel never jumps or reflows when its content arrives; it shows a quiet placeholder of the same size until then. [our own design]

### 1.5 Commands

| Id | Window | Kind |
| --- | --- | --- |
| `view.panel` (name, open or closed) | View menu, rail buttons | settings [our own design] |
| `view.clear` (all side panels hidden or back) | View menu, key | settings [our own design] |
| `view.layout_reset` | View menu | settings [our own design] |
| `app.state` (what is open, library status, version) | none; status bar uses it | reads only [our own design] |

- From the command line the panel commands change the layout the window will use at its next start or, when a window is running, the live layout. [our own design]

## 2. The parts palette

### 2.1 What the person sees

- A search box at the top of the palette. [S16, S19]
- Under it, a switch between four lists: Categories, Favourites, Recent, and Hidden (the last appears only when something is hidden). [S16, S17, S18, S20; our own design]
- In Categories, a list of category names, each opening to a grid of part thumbnails. [S14, S16]
- A size control with three thumbnail sizes. [S16]
- A switch that shows or hides printed and stickered parts; they are hidden by default so the plain shapes are easy to find. [S16; our own design]
- Pointing at a thumbnail shows its part number, description, category and keywords. [S5; our own design]

### 2.2 Categories

- A part's category is the one named in its file's category line, or else the first word of its description. [S5]
- Categories are listed in alphabetical order; the person can drag a category to another place and the order is kept. [S17]
- A category can be starred; starred categories are listed first. [S17]
- Subparts and primitives are never listed; they are pieces of parts, not parts. [S1, S5]
- Alias parts (another number for the same shape) and parts the library marks as moved or obsolete are not listed; search still finds them when their number is typed exactly. [S5, S9; our own design]
- Within a category, parts are sorted by description in natural order, so "Brick 1 x 2" comes before "Brick 1 x 10". [our own design]

### 2.3 Search

- The list filters on every keystroke. [S19]
- A search matches the part number, the words of the description, the keywords and the category. [S5, S19]
- Word order does not matter: "plate round" and "round plate" find the same parts. [S19]
- A size may be typed with or without spaces: "2x4", "2 x 4" and "2 by 4" are the same. [S19; our own design]
- Ranking: an exact part number first, then numbers that start with what was typed, then parts whose description holds every word, then parts that match only through keywords or category. Within a rank, shorter descriptions first, then by number. So "brick 2 x 4" lists part 3001 first. [S9, S19; our own design]
- The search covers every list: typing while Favourites is shown searches only favourites. [our own design]
- Ctrl+F (Cmd+F on macOS) puts the cursor in the search box from anywhere in the window. [S19]
- When nothing matches, the palette says so and suggests fewer words, a different word for the shape, or browsing the categories. [S19]

### 2.4 Favourites, recent and hidden parts

- A star on any thumbnail adds the part to Favourites; the star again removes it. [S17, S21]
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

- `./formblocks cli parts search "brick 2 x 4"` prints the ranked list as part number, description and category, one per line, or as JSON with `--json`. [our own design]

## 3. The colour palette

### 3.1 What the person sees

- At the top, the current colour as a large swatch with its name and LDraw number. [S23; our own design]
- A row of favourite colours. [S23]
- A row of the colours used in the open model, most used first. [S23]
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
| `colours.list` (filter by finish, hue, text) | full list | reads only [S3; our own design] |
| `colours.used` | "used in this model" row | reads only [S23; our own design] |
| `colours.current` (colour) | clicking a swatch | settings [S23; our own design] |
| `colours.favourite` (colour, on or off) | star on a swatch | settings [S23; our own design] |
| `selection.recolour` (colour) | swatch with a selection, brush | changes the model [S23; our own design] |
| `placement.colour` (placement) | sampler | reads only [S23; our own design] |

- Colours are named on the command line by LDraw number or by name, so `--colour 4` and `--colour Red` are the same. [S3; our own design]
