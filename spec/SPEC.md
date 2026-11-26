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
