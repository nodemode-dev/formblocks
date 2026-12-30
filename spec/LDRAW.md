# LDraw in FormBlocks

What the FormBlocks engine needs in order to read and write LDraw files and to use the LDraw.org parts library. Every statement below was read on ldraw.org or its library and forum hosts on 26 November 2026, or was measured in an official library file fetched that day, and carries the key of its source in square brackets. The keys are listed under "Sources" at the foot. A statement marked [ours] is FormBlocks' own decision, not LDraw's. Anything that could not be confirmed is listed under "Not verified" and must not be built on until it is.

Version 0.1.0. Written for the Phase 2 (parts library) and Phase 3 (document) work in the development plan.

## Conventions in this document

- LDU is the LDraw unit. All lengths are in LDU unless a unit is named.
- Coordinates are written `(x, y, z)` in LDraw's own axes unless the text says "scene".
- File names are written as they appear in a type 1 line, so a sub-part may be written with a backslash, `s\3001s01.dat`, as the library writes it [PART].

## Text and line structure

- Files carry the extension `.ldr` (the default), `.dat` or `.mpd` [FF]. Every file in the official parts library uses `.dat` [LIB].
- Files must be UTF-8, and a byte order mark must not appear [FF]. The reader still accepts a leading BOM and strips it, because files written by older programs exist [ours].
- One command per line, no line length limit; optional leading whitespace, then whitespace-separated tokens [FF]. Lines end with CR LF; files with LF alone should also be read [FF]. The writer emits CR LF [ours]. The library itself ships CR LF text: `CAreadme.txt` as fetched is CR LF [CA].
- The first token is the line type. A line whose type is not valid is ignored [FF].
- In a type 1 line the file name is the rest of the line after the matrix: leading and trailing whitespace is ignored and the name is not split on spaces [FF]. Names should not exceed 255 characters and should avoid `&`, `#`, `|` and `?` [FF].
- File names are case-insensitive; official files are issued with lower-case names only [LIB]. Official part names are at most 25 characters and use `a-z`, `0-9`, `_` and `-` [LIB]. The resolver compares names in lower case and treats `\` and `/` as the same separator [ours]; the format's own examples use `\` (`s\subpart.dat`, `48\hires.dat`) [FF].
- META keywords are written in capitals [FF].

## The six line types

| Type | Form | Meaning |
| --- | --- | --- |
| 0 | `0 // <comment>` or `0 !<META> <parameters>` or `0 <META> <parameters>` | Comment or META command. `0 //` is the preferred comment form; a bare `0 <text>` comment is deprecated [FF]. |
| 1 | `1 <colour> x y z a b c d e f g h i <file>` | Reference to a sub-file, placed by the matrix and position [FF]. |
| 2 | `2 <colour> x1 y1 z1 x2 y2 z2` | A line, normally colour 24 [FF]. |
| 3 | `3 <colour> x1 y1 z1 x2 y2 z2 x3 y3 z3` | A filled triangle [FF]. |
| 4 | `4 <colour> x1 y1 z1 x2 y2 z2 x3 y3 z3 x4 y4 z4` | A filled quadrilateral [FF]. |
| 5 | `5 <colour> x1 y1 z1 x2 y2 z2 x3 y3 z3 x4 y4 z4` | An optional (conditional) line [FF]. |

Rules for each:

- Type 0. If the first line of a file is type 0, the rest of that line is the file's title, and this overrides any META reading of that line [FF].
- Type 1. The twelve numbers are the top three rows of a 4 by 4 transform written as `a b c x / d e f y / g h i z / 0 0 0 1`; a point `(u, v, w)` of the sub-file becomes `u' = a*u + b*v + c*w + x`, `v' = d*u + e*v + f*w + y`, `w' = g*u + h*v + i*w + z` [FF]. Colour 24 must never be used on a type 1 line [FF]. In official parts the matrix must not be singular and must not have a row or column of zeros [LIB].
- Type 2. Official parts use colour 24 on every type 2 and type 5 line [LIB].
- Type 3 and 4. Official parts must not colour a triangle or quadrilateral with 24 [LIB]. A quadrilateral's points are in order around its edge, in one plane, not a bow-tie, and not concave [FF]; official concave quads are split into triangles, and quads are coplanar within 3 degrees [LIB]. The flattener therefore splits a quad `p1 p2 p3 p4` into the triangles `p1 p2 p3` and `p1 p3 p4` [ours].
- Type 5. Points 1 and 2 are the line; points 3 and 4 are control points that are never drawn. The line is drawn only when the two control points, projected to the screen, fall on the same side of the projected line [FF].

### Numbers FormBlocks writes

- The format sets no number of decimal places for a type 1 line [FF]. A number FormBlocks writes in one is the number it holds, in the shortest form that reads back as the same number, with no trailing zeros and `0` for zero [ours].
- A turn made in FormBlocks holds its result at a fixed precision, so what is saved and read back is what was held: a turned position is rounded to three places, as FormBlocks' own lines are, and a matrix turned by anything but whole quarter turns about X, Y or Z is made a true rotation again and rounded to six places, since its entries lie between -1 and 1 and three places would bend a long part by a visible amount [ours].
- A quarter turn about X, Y or Z only moves and negates a matrix's numbers, so it is never rounded: four of them give back the same line, byte for byte, unless the part had to be lifted off the ground on the way (`SPEC.md` 5.2) [ours].

## Units and axes

- Lengths are in LDraw units. 1 LDU is given as 1/64 inch and as 0.4 mm, and the specification says these real-world figures are approximations [FF].
- LDraw is right-handed with -Y up [FF]. So the top of a brick has the smaller y, and its underside the larger: part 3001 has its top face at y = 0 and its bottom at y = 24 [PART].
- In official parts with studs, the studs point up (-y) and underside tubes point down (+y); the origin is centred on the topmost group of studs, with the bottom of the studs at y = 0 [LIB]. Part 3001's eight studs stand on y = 0 at x = -30, -10, 10, 30 and z = -10, 10 [PART].
- The scene keeps the LDU as its unit: 1 scene unit is 1 LDU, so there is no scale factor anywhere [ours]. The 0.4 mm figure is used only where a real-world size is shown to the person [ours].

## The one conversion to a +Y-up scene

The window's 3D scene is right-handed with +Y up [ours, following the 3D library the family already uses]. LDraw coordinates become scene coordinates by a half turn about the X axis:

```
        | 1   0   0 |
    C = | 0  -1   0 |        (x, y, z)  ->  (x, -y, -z)
        | 0   0  -1 |
```

- `C` is a rotation (determinant +1) and is its own inverse [ours, by arithmetic]. It keeps every triangle's winding and every part's handedness.
- Negating y alone would also put up at +Y, but its determinant is -1: it would mirror every model and reverse every triangle's winding. It must not be used [ours, by arithmetic].
- Where it is applied, once: in the engine's mesh output. A part is flattened entirely in LDraw axes, and its finished vertex positions and normals are mapped by `p' = C p` once, at the end, before the mesh is cached or handed out; so every part mesh the engine serves (its mesh route, its mesh cache) is already in scene axes [ours]. The same module, and no other, holds `C` and maps every placement's 4 by 4 transform by `M' = C M C` for the window; because `C C` is the identity, `M' (C p) = C (M p)`, so a part's mesh and its placement stay consistent [ours]. Positions sent back by the window (a pick point, a drag ray) pass through the same module's inverse, which is again `C`, before any command sees them [ours].
- Everything else stays in LDraw axes: the document, the commands, files, the connection model, the command line and the MCP tools [ours]. The window never converts a second time [ours].

## Colours

### Colours 16 and 24

- Colour 16 is the "main colour" or "current colour": inside a referenced sub-file, every colour 16 line takes the colour of the line that referenced it [FF].
- Colour 24 is the "complement colour" or "edge colour": inside a referenced sub-file, every colour 24 line takes the complement of the referencing colour, and the complement of a colour is the edge colour given in that colour's definition [FF]. It is mostly used on line types 2 and 5 [FF].
- The specification reserves 16 and 24 and says they must not appear in colour definitions [FF]. The library's own `LDConfig.ldr` (configuration update 2026-11-09) nevertheless defines `Main_Colour` as code 16 (`#FFFF80`) and `Edge_Colour` as code 24 (`#7F7F7F`) [CFG]. The reader accepts those two lines but never lets them replace inheritance; their values are used only when a 16 or 24 reaches the top of a model with nothing to inherit [ours].
- Resolution rule for the flattener [ours, from FF]: walk down with a current colour `c`, starting at the placement's colour. On a line with colour 16 use `c`; with 24 use the edge of `c`; with any other number use that number. On a type 1 line, the colour so resolved becomes `c` for the sub-file.

### Direct colours

- A direct colour is the number `0x2RRGGBB`, the exact RGB value in hexadecimal with upper-case letters; `0x2008000` is RGB (0, 128, 0) [FF].
- Viewers must be able to show direct colours in patterned parts; model authoring is discouraged from using them and should prefer colours from `LDConfig.ldr` [FF]. FormBlocks reads them, shows them, keeps them on save, and offers only `LDConfig.ldr` colours in its palette [ours].

### Blended colours

- Numbers from 256 upward that mix two of the original sixteen colours ("dithered") are obsolete, are not used in new official parts, and new programs need not support them; programs that do draw them as a blend of the two inputs [FF]. FormBlocks does not support them in this pass and draws any such number in the fallback colour [ours].

### The colour definitions file

- Name: `LDConfig.ldr` [CFG]. The colour extension page writes it as `ldconfig.ldr` [COL]; the name is case-insensitive [LIB].
- Place: the root of the library, beside `parts` and `p`. In `complete.zip` it is `ldraw/LDConfig.ldr` [ZIP]. The archive also holds `LDCfgalt.ldr` and `LDConfig_TLG.ldr` beside it [ZIP]; FormBlocks reads only `LDConfig.ldr` [ours].
- Its header names it a configuration file: `0 !LDRAW_ORG Configuration UPDATE YYYY-MM-DD` [COL]; today's copy reads `0 !LDRAW_ORG Configuration UPDATE 2026-11-09` [CFG]. Today's copy has 322 `0 !COLOUR` lines [CFG].
- Definitions made in `LDConfig.ldr` stay in force after it is read; a definition anywhere else applies from its line to the end of that file and into its sub-files [COL]. The reader honours local definitions in model files with that scope [ours].

### The `!COLOUR` line

```
0 !COLOUR name CODE x VALUE v EDGE e [ALPHA a] [LUMINANCE l] [ CHROME | PEARLESCENT | RUBBER | MATTE_METALLIC | METAL | MATERIAL <params> ]
```

| Field | Meaning [COL] |
| --- | --- |
| `name` | Required identifier, for people. Starts with a letter; `a-z`, `0-9`, `_`. |
| `CODE x` | Required. A whole number from 0. The extension describes 0 to 511 for LDraw use [COL], but today's file defines 118 of its 322 colours above 511, up to 31002 (10351 among them) [CFG], so FormBlocks reads, keeps and offers every code from 0 up and refuses none for its size [ours]. |
| `VALUE v` | Required 24-bit RGB, written with `#` or `0x`. |
| `EDGE e` | Required. A colour code or an RGB value. |
| `ALPHA a` | Optional, 0 to 255. Official transparent colours use 128. |
| `LUMINANCE l` | Optional, 0 to 255, for glowing colours. |
| finish | At most one of `CHROME`, `PEARLESCENT`, `RUBBER`, `MATTE_METALLIC`, `METAL`, never with `MATERIAL`. |
| `MATERIAL` | Last if present: `GLITTER VALUE v [ALPHA a] [LUMINANCE l] FRACTION f VFRACTION vf SIZE s` (or `MINSIZE min MAXSIZE max` for `SIZE`), `SPECKLE VALUE v [ALPHA a] [LUMINANCE l] FRACTION f SIZE s` (same choice), or `FABRIC [VELVET | CANVAS | STRING | FUR]`. |

Tags are case-insensitive and numbers other than RGB values are decimal [COL]. Example from today's file: `0 !COLOUR Red CODE 4 VALUE #B40000 EDGE #333333` [CFG]. The palette reads `name`, `CODE`, `VALUE`, `EDGE` and `ALPHA`; it keeps the finish word as a hint for the renderer and ignores `MATERIAL` parameters in this pass [ours].

## File types and header lines

### The header of an official library file

The header is the run of type 0 lines at the top, in this order [HDR]:

```
0 PartDescription
0 Name: Filename.dat
0 Author: RealName [UserName]
0 !LDRAW_ORG <type> (optional qualifiers) ORIGINAL|UPDATE YYYY-RR
0 !LICENSE <licence line>
0 !HELP <free text>                          (optional, may repeat)
0 BFC CERTIFY CCW                             (required for official parts)
0 !CATEGORY <category>                        (optional)
0 !KEYWORDS <word>, <word>, ...               (optional, may repeat)
0 !CMDLINE <run-time command>                 (optional)
0 !PREVIEW <colour> x y z a b c d e f g h i   (optional)
0 !HISTORY YYYY-MM-DD [UserName] <text>       (optional, may repeat)
0 // comments, then the body
```

- Description: the first line. Prefixes mark special files: `~` sub-parts, obsolete parts and optionally unreleased mouldings; `=` aliases; `|` third-party parts; `~|` obsolete third-party parts; `_` physical colour parts (deprecated) [HDR]. The parts palette does not list files whose description starts with `~`, `=`, `|` or `_`; search finds them only when their number is typed exactly (`SPEC.md` section 2.2) [ours].
- `Name:` is the file name including its folder when it is not directly in `parts` or `p`, for example `s\3001s01.dat` [HDR, PART].
- `Author:` is the real name, then the library user name in square brackets [HDR]. `!HISTORY` lines name a user in `[ ]` or a real name in `{ }` [HDR]; part 3001 has both forms, `{unknown}` and `[PTadmin]` [PART].
- `!LDRAW_ORG` types for official files: `Part`, `Subpart`, `Primitive`, `8_Primitive`, `48_Primitive`, `Shortcut`; unofficial files on the Parts Tracker use the same words with `Unofficial_` in front [HDR]. Optional qualifiers: `Alias`, `Physical_Colour` (deprecated), `Flexible_Section` [HDR]. `YYYY-RR` is the update's year and its release number within the year [HDR]; part 3001 reads `0 !LDRAW_ORG Part UPDATE 2004-03` [PART]. The colour file uses `Configuration` with a date [CFG]; model files use `Model` or `Unofficial_Model` [OMR].
- `!LICENSE`: see "Licence and attribution" below for the four forms [HDR].
- `BFC`: `0 BFC ( CERTIFY ( CCW | CW ) | NOCERTIFY )`; official parts require `0 BFC CERTIFY CCW` [HDR, LIB].
- `!PREVIEW` is omitted when its value would be `16 0 0 0 1 0 0 0 1 0 0 0 1`, and its colours are numbers from `LDConfig.ldr` [HDR].
- Moved files: a file whose description is `~Moved to <new number>` holds only a header and one type 1 line to the new file [HDR]. Today `3023.dat` is such a file, `0 ~Moved to 3023b`, and the 1 x 2 plate's geometry is in `3023b.dat` [PART]. The index lists moved files under their old number with a pointer to the new one, and the document keeps whatever name the model used [ours].

### `!CATEGORY` and `!KEYWORDS`

- `0 !CATEGORY <name>`: one per part, in parts and sub-parts only, never in models or primitives; everything after the tag is the name, so `Minifig Accessory` is one category [CAT]. When absent, the category is the first word of the description [CAT]; part 3001's description `Brick  2 x  4` therefore puts it in `Brick` [PART].
- The approved list (revision 1.7, 18 November 2022) is kept in the index as data, not in code, because the library administrators add to it [CAT, ours].
- `0 !KEYWORDS <k1>, <k2>, ...`: any number of lines, each up to 80 characters, comma-separated, runs of whitespace reduced to one, each keyword trimmed; used in parts and models, not in sub-parts or primitives [CAT]. Some keywords carry other catalogues' part numbers, each as a catalogue name followed by its number; `3023b.dat` has one such line naming two catalogues with the number 3023 [PART]. The index makes keywords searchable and stores them as written [ours].

### Model files

- A model's own header, as the Official Model Repository asks for each file [OMR]:

```
0 FILE <Filename>.ldr          (only inside an MPD)
0 <title>
0 Name: <Filename>.ldr
0 Author: <Author Name> [Username]
0 !LDRAW_ORG Model
0 !LICENSE Licensed under CC BY 4.0 : see CAreadme.txt
```

- FormBlocks writes the title, `Name:` and `Author:` lines on every model and submodel it saves, and writes `!LDRAW_ORG` and `!LICENSE` only when the person asks to prepare a file for that repository, because a person's own model is under the licence they choose [ours].
- A file the reader does not recognise as a part (no `!LDRAW_ORG` part type) and that is not in the library folders is treated as a model or submodel [ours].

## Multi-part documents

The MPD extension, revision 2 of 26 May 2020, bundles several LDraw files, and binary files, in one `.mpd` file [MPD].

- `0 FILE <filename>` starts a block of ordinary LDraw lines (types 0 to 5) [MPD].
- `0 NOFILE` ends a block and takes no parameters. It is needed only when something other than LDraw follows, such as a signature; after it, everything is ignored up to the next `0 FILE` or `0 !DATA` [MPD].
- `0 !DATA <filename>` starts a block of binary data, such as an image, and no other LDraw statement may appear in it. Each following `0 !: <base64>` line holds one piece of base64 (`A-Z a-z 0-9 + /`), at most 80 characters; every line but the last has the same length, a multiple of 4; the last line's `=` padding is optional; the pieces are joined before decoding [MPD]. The example in the specification embeds a PNG used by a `!TEXMAP` [MPD].
- Text before the first `0 FILE` or `0 !DATA` is discarded, and LDraw lines other than comments there are an error [MPD].
- The first block is the main model. Other blocks are drawn only when the main model references them, directly or through other blocks [MPD].
- Name scope is not defined: the specification gives no precedence between a block and a library file of the same name [MPD]. FormBlocks' rule: a reference is first looked up among the blocks of the same MPD, then in the library [ours]. This lets a model carry its own copy of a part, which is the reason people embed one.
- Writing: FormBlocks writes one `0 FILE` block per submodel, main model first, each with its own header as above; it writes `0 NOFILE` only before trailing non-LDraw text it preserved; `!DATA` blocks it read are written back unchanged [ours].
- A plain `.ldr` with no `0 FILE` line is a single model [ours].

## Steps and other META commands

| Command | Meaning [FF] | FormBlocks |
| --- | --- | --- |
| `0 STEP` | End of a building step. The original program saved a picture and paused, like `SAVE` then `PAUSE`. | Read and written as a step break inside the model or submodel it appears in [ours]. |
| `0 WRITE <message>` and `0 PRINT <message>` | Show a message; not saved in pictures. | Kept in place and written back; not shown [ours]. |
| `0 CLEAR` | Clear everything drawn so far. | Kept in place; not acted on [ours]. |
| `0 PAUSE` | Stop until Enter is pressed; no picture. | Kept in place; not acted on [ours]. |
| `0 SAVE` | Save a picture of the drawing; no pause. | Kept in place; not acted on [ours]. |

- Rotation steps: no rotation-step META command is part of the ldraw.org file format specification or its listed language extensions [FF, DOCS]. A `0 ROTSTEP` command is discussed on the ldraw.org forums as an extension that came from one program [F-ROT]. FormBlocks does not act on it and writes it back unchanged where it was read [ours].
- Unknown META lines and comments are kept with their position among the placements and written back as they were, so a file another program wrote survives a FormBlocks save [ours].
- Steps live in each submodel; a submodel's steps are its own [ours].

## FormBlocks' own lines

The file format has no way to name a step and no place for a program's view state [FF, DOCS]. FormBlocks keeps both in META lines of its own, designed here [ours]. The format asks that every new META command begin with `!`, and recommends the same for unofficial ones [FF], so all of FormBlocks' lines begin `0 !FORMBLOCKS`.

### Rules for every `!FORMBLOCKS` line

- Each is an ordinary type 0 line: `0 !FORMBLOCKS <WORD> <parameters>`, the word in capitals [FF], numbers in decimal with `.` and at most three places, names as the rest of the line, trimmed [ours].
- In a multi-part file they are written only inside a `0 FILE` block. Never before the first `0 FILE`, where the MPD extension discards text [MPD]; never in a block of their own, which another program would show as a submodel or drop as unreferenced; never after `0 NOFILE` [ours].
- A plain `.ldr` (one model, no `0 FILE`, as "Export LDraw" writes a model with no submodels and no data) has no block to put them in: the whole file is the model, so its `STEPNAME` lines stand in its own steps, after its header. The MPD rule about text before the first `0 FILE` does not apply to a file that has none [MPD, ours].
- No `!FORMBLOCKS` line is ever the first line of a model: the format reads the first line of a model as its title [FF], so a model with no title is given one (its name without the extension) before any type 0 line of FormBlocks' own is written [ours].
- A line that belongs to one placement goes directly before that placement's type 1 line, or before the `0 BFC INVERTNEXT` that precedes it, never between the two, because any non-BFC line clears a pending `INVERTNEXT` [BFC, ours].
- On reading, FormBlocks takes out the `!FORMBLOCKS` lines it understands and writes them afresh on every save, so they never pile up. A `!FORMBLOCKS` line with a word it does not know is kept in place and written back unchanged, like any unknown META line, so state written by a later FormBlocks survives an earlier one [ours].
- A program that does not know these lines treats them as it treats any META command it does not know. If it keeps unknown META lines in place, as FormBlocks itself does, everything survives the round trip. If it drops them, the model (parts, colours, positions, rotations, submodels, steps) is untouched and only step names and view state are lost; FormBlocks then opens the file with the defaults of `SPEC.md`. If it moves them, a placement line that no longer stands before a type 1 line is ignored, and a step name still inside its step still names it [ours].

### Step names

- A step's name is one line, the first line of that step inside its block: `0 !FORMBLOCKS STEPNAME <name>` [ours].
- For step 1 it follows the block's header (and, in the main model of a `.fblk`, the state lines below); for any later step it follows the `0 STEP` that closes the step before [ours].
- A step with no name has no such line. A line break typed in a name is written as a space [ours].
- On reading, a `STEPNAME` line anywhere within a step names that step; when a step has more than one, the first is used and the rest are not written back [ours].
- Step names are part of the model, so they are written both in a `.fblk` and by "Export LDraw" in `.ldr` and `.mpd` files [ours].

### The project file `.fblk`

A `.fblk` file is a multi-part document exactly as above (UTF-8, CR LF, one `0 FILE` block per submodel, main model first), so renamed to `.mpd` it opens in any LDraw program that reads MPD [ours]. FormBlocks' view and palette state is held in the lines below and nowhere else [ours].

State of the whole file: a run of lines in the main model's block, after its header and before step 1's name and first placement, always in this order [ours]:

| Line | Holds |
| --- | --- |
| `0 !FORMBLOCKS FBLK <1 or 2>` | The mark of a project file and the version of this layout: 2 when the file holds a `VIEW` line, 1 otherwise, so a project without saved views is written as FormBlocks wrote it before 0.7.0. |
| `0 !FORMBLOCKS LIBRARY <YYYY-RR>` | The library release the model was last saved with, named as in "How updates are named"; `unknown` when no release name was found. |
| `0 !FORMBLOCKS CAMERA <PERSPECTIVE or ORTHOGRAPHIC> <fov> <px> <py> <pz> <fx> <fy> <fz> <ux> <uy> <uz>` | The projection, the field of view in degrees, and the camera's position, focus point and up direction, in LDraw axes and LDU. |
| `0 !FORMBLOCKS VIEW <PERSPECTIVE or ORTHOGRAPHIC> <fov> <px> <py> <pz> <fx> <fy> <fz> <ux> <uy> <uz> <name>` | One saved view (`SPEC.md` 15.5): the same eleven values as `CAMERA`, then the view's name as the rest of the line. One line per saved view, in the order the person keeps them; none when there are none. Since layout 2, written by 0.7.0. |
| `0 !FORMBLOCKS SNAP <ON or OFF> <STUD, PLATE, QUARTER, FINE or FREE>` | The snap switch and the grid step. QUARTER (5 LDU across, 4 up) since 0.27.0; FREE was written before but only read back since 0.27.0. |
| `0 !FORMBLOCKS COLOUR <code>` | The current colour, by its `LDConfig.ldr` code. |
| `0 !FORMBLOCKS SHOW <step> <submodel>` | The step shown and the name of the submodel it belongs to, as written after its `0 FILE`. |
| `0 !FORMBLOCKS PLAN <JSON object>` | The building plan (`SPEC.md` 15.6d), one line; none when there is none. Since 0.10.0. |
| `0 !FORMBLOCKS BIN <colour> <count> <part>` | One row of the parts bin (`SPEC.md` 15.6d), one line each. Since 0.10.0. |
| `0 !FORMBLOCKS MANUAL <JSON object>` | One submodel's manual layout (`SPEC.md` 19.5b), one line per submodel that has one, after the other state lines. `submodel` names it as after its `0 FILE`; `mode` is `auto` or `manual`; `steps` lists the manual's steps, each with `parts` (a placement by its place among that submodel's type 1 lines in file order, from 0), and when set `explode` (groups of `parts` with a unit `axis` in LDraw axes and a `distance` in LDU, or null), `break`, `per_page` and `parts_list` false; `callouts` names the submodels built on pages of their own. Since 0.34.0 a step may also hold `view`, `angle` (`turn` and `tilt` in degrees), `flat`, `zoom`, `details` (each with `parts` or a `spot` in LDU, and when set `shape`, `zoom`, `place`, `size`, `label`, `line` false) and `notes` (each with `text`, `parts` or `spot`, and when set `place`, `arrow` false) and `layout` (`picture`, `parts`, `number`, `sub`, each with what the step places or sizes for itself); a `place` is a name or two numbers from 0 to 1; `look` holds the manual's `style`, `values` and `title`, and an automatic layout with only a look has no steps. Since 0.40.0 a step may also hold `moved` (each with `parts`, `by` in LDU, and when set `arrow` false and `where` `sub` for the box of a sub-assembly), `marked` (each with `parts` and `colour`), `hidden` (parts), `arrows` (each with `from` and `to` in LDU) and `auto_arrows` false. A line without them is written as before. Unlike the other state lines it is written into `.ldr` and `.mpd` too. Decided for issue 33 [ours]. |
| `0 !FORMBLOCKS PATH <JSON object>` | One camera path (`SPEC.md` 19.8), one line each, after the `MANUAL` lines: `id`, `name`, `smooth`, `closed`, `steady`, and `keys`, 2 to 200 points each with `position` and `target` in LDraw axes and LDU, `fov` in degrees and `at` in seconds from the first. Written into `.fblk`, `.ldr` and `.mpd`; none when there are none. Decided in 0.32.0 [ours]. |
| `0 !FORMBLOCKS ANIMATION <JSON object>` | One saved animation (`SPEC.md` 19.8), one line each, after the `PATH` lines: `id`, `name`, `clips`, `camera`, `loop` and `endHold` as 19.8 describes them. A clip's scope for chosen parts holds `parts` as an object from a submodel's name to the places of the placements among its type 1 lines in file order, from 0. `submodel` names the submodel it was made for when that is not the main model; `types` holds the person's own animation types it uses, so it plays alike elsewhere. Since 0.40.0 `moves` holds its movements (`SPEC.md` 19.8a): each with `id`, `parts` written as a scope's are, `about` in LDU, and `keys` with `at`, `shift`, `axis`, `angle` and `ease`; it is left out when there are none. Written into `.fblk`, `.ldr` and `.mpd`; none when there are none. Decided in 0.32.0 [ours]. |
| `0 !FORMBLOCKS FLEX <JSON object> <name>` | The recipe of one flexible part (`SPEC.md` 5.6d), one line each: `kind`; `points` (each with `at`, and when set `pull`, `pull_in` and `twist`), `closed`, `tension`, `length` and `hang`, or `wheels` (each with `at`, `radius` and `side`), `axis`, `slack` and `sag`; `count`; `down`, the way down in the part's own axes when that is not +Y; and `skin`, what is drawn along it. Places are in LDU in the part's own axes. `name` is the made part, `fbflex-` and sixteen hexadecimal digits, or the submodel that holds the links. Written into `.fblk`, `.ldr` and `.mpd`. Decided in 0.40.0 [ours]. |
| `0 !FORMBLOCKS LIGHT <POINT, SPOT or SUN> <intensity> <#RRGGBB> <px> <py> <pz> <tx> <ty> <tz> <angle> <name>` | One light (`SPEC.md` 15.6e), one line each. Since 0.33.0 the intensity has up to six places, because a light near a single brick is a few thousandths of a candela; every other number keeps three. Written into `.ldr` and `.mpd` too. |
| `0 !FORMBLOCKS VIEWX <JSON object>` | What a camera adds to the `VIEW` line of the same `name`: `aperture`, `focus_distance` and `aspect`, only those that are not as usual, and no line when all are. Its roll and lens are in the `VIEW` line, as the up direction and the field of view. Written into `.ldr` and `.mpd` too, since 0.33.0. |
| `0 !FORMBLOCKS LIGHTX <JSON object>` | What a light adds to the `LIGHT` line of the same `name`: `enabled`, `shadow`, `softness`, `range` and, since 0.40.0, `beam`, only those that are not as usual (true, true, 0.5, 0, 0), and no line when all are. Written into `.ldr` and `.mpd` too, since 0.33.0. |
| `0 !FORMBLOCKS SCENE <JSON object>` | The scene settings (`SPEC.md` 15.7a) that were changed: `studio`, `ambient`, `exposure`, `shadows`, `background`, `lights`, and since 0.41.0 `environment`, `environment_turn`, `environment_light`, `floor`, `floor_colour`, `floor_second`, `floor_gloss`, `floor_size`, `glow`, `halo`, `halo_size`, `glow_light` (`SPEC.md` 15.7c and 15.7e). No line when none was. Written into `.ldr` and `.mpd` too, since 0.33.0. |

A made part's shape is in no `.fblk`: it is made again from its `FLEX` line. An `.ldr` or `.mpd` ends with one `0 FILE fbflex-....dat` block for each made part it uses, an ordinary unofficial part of quads, triangles, edges and optional lines, so that any LDraw program shows it; a model with such parts is therefore always written as a multi-part file. FormBlocks takes the recipe from that block and leaves its shape unread. This is the one part whose lines a model file may hold, because no library has it. Decided in 0.40.0 [ours].

For `PATH` and `ANIMATION`: the JSON object is on one line, without NaN or Infinity; fields a reader does not know are kept and written back; a line that is not one JSON object, or whose values do not fit, is kept as it is, named in the model's report, and never stops the file from opening. Decided in 0.32.0 [ours].

State of one placement, in the block that holds it, only for placements it applies to [ours]:

| Line | Holds |
| --- | --- |
| `0 !FORMBLOCKS NEXT HIDDEN` | The next placement is hidden. |
| `0 !FORMBLOCKS NEXT OPEN` | The next placement, a use of a submodel, has its row open in the model tree. |
| `0 !FORMBLOCKS NEXT HIDDEN OPEN` | Both. |
| `0 !FORMBLOCKS NEXT FROZEN` | The next placement is frozen (`SPEC.md` 9.3a). A line of its own, written before the others for the same placement, because a reader before 0.38.0 takes no other word beside `HIDDEN` and `OPEN`; it keeps the line in place and reads the rest. In the project file only. Written by 0.38.0 [ours]. |
| `0 !FORMBLOCKS NEXT GLOW <level>` | The next placement glows (`SPEC.md` 15.7c), a whole number from 0 to 100. A line of its own, before the `HIDDEN`, `OPEN` and `PIVOT` lines for the same placement, for the reason `FROZEN` has. Written into `.ldr` and `.mpd` too, since it belongs to the model. Written by 0.39.0 [ours]. |
| `0 !FORMBLOCKS NEXT GLOW <level> #RRGGBB` | The same with a glow colour of its own. Written by 0.41.0; a reader before it keeps the line as one it does not know, and the part does not glow there [ours]. |
| `0 !FORMBLOCKS NEXT MATERIAL <JSON object>` | The next placement's surface material (`SPEC.md` 15.7d): `id` and `size`, and `tint` and `depth` when they are not as usual. A line of its own, after `NEXT GLOW`, written into `.ldr` and `.mpd` too. A material that cannot be read leaves the part plain. Written by 0.41.0 [ours]. |
| `0 !FORMBLOCKS NEXT PIVOT <x> <y> <z>` | The next placement's kept pivot (`SPEC.md` 5.2), in that placement's own axes and LDU, so it turns and moves with it. One line, before or after a `NEXT HIDDEN` or `NEXT OPEN` line for the same placement. Written by 0.24.0 [ours]. |

- Decided in 0.24.0: `SNAP` also takes `FREE` as its grid step (`SPEC.md` 7.2). A reader that does not know `FREE` reads the grid step as `STUD` [ours].

- These forms, `STEPNAME` and `STEPCAMERA` (`SPEC.md` 15.6c) are every line FormBlocks writes of its own. "Export LDraw" writes only those that belong to the model rather than to its editing: `STEPNAME`, `STEPCAMERA`, `NEXT PIVOT`, `NEXT GLOW`, `VIEW`, `VIEWX`, `LIGHT`, `LIGHTX`, `SCENE`, `MANUAL`, `PATH`, `ANIMATION`, since 0.40.0 `FLEX` and, since 0.41.0, `NEXT MATERIAL`; until 0.8.0 it wrote `STEPNAME` alone. Corrected in 0.36.0 [ours].
- Corrected for issue 33: "Export LDraw" (a `.ldr` or `.mpd` save) also writes `NEXT PIVOT`, in every block whose placements keep one, so a pivot moved before saving to LDraw is there on reopening; `NEXT HIDDEN` and `NEXT OPEN` stay in the project file only. A file without the line opens as before, with each part turning about its own pivot [issue 33, ours].
- Layout 2 adds the `VIEW` line and changes nothing else, so a reader of layout 1 opens a layout 2 file whole: it keeps each `VIEW` line as a META line it does not know, in place, and a later save by it still holds them. A reader takes any layout number it finds and reads the lines it knows; a file of layout 1 opened and saved by 0.7.0 with no saved view added stays layout 1; the one line it may gain is `CAMERA`, which layout 1 always had and which FormBlocks before 0.7.0 kept but never knew to fill [ours].
- A `VIEW` line that cannot be read is kept as it is, like any line that cannot be read, and that one saved view is not offered; a second `VIEW` line with a name already read (compared without regard to capitals) is not offered either. Characters that print nothing are left out of a name; a `VIEW` line past the hundredth, or whose name is then empty or longer than 80 characters (`SPEC.md` 15.5), is not offered and is not written back [ours, decided in 0.7.0].
- Decided in 0.33.0: `VIEWX`, `LIGHTX` and `SCENE` are lines of their own because readers before 0.33.0 take everything after the last number of a `VIEW` or `LIGHT` line as its name. Such a reader keeps the new lines in place as META lines it does not know, and a later save by it still holds them. They come last in the state run, all `VIEWX`, then all `LIGHTX`, then `SCENE`. A `VIEWX` or `LIGHTX` line whose name no longer matches a camera or light is dropped, a value out of its limits is left at the usual one, and a line that is not one JSON object is kept as it is. A file with none of them is written byte for byte as before [ours].
- Palette state that belongs to the person and not to a model (favourite and recent parts, parts hidden from the palette, favourite colours) is kept in FormBlocks' settings and never written into a file (`SPEC.md` sections 2.4 and 3.2) [ours].
- A `.fblk` whose state lines are missing or cannot be read opens with the defaults: the corner view fitted to the model, the last step shown, nothing hidden, the current colour unchanged, and snap and grid from preferences [ours].

## Back-face culling

The BFC language extension, revision of 9 November 2006 [BFC].

### Statements

```
0 BFC NOCERTIFY
0 BFC CERTIFY [CW | CCW]
0 BFC CW
0 BFC CCW
0 BFC CLIP [CW | CCW]
0 BFC NOCLIP
0 BFC INVERTNEXT
```

- Keywords are case-sensitive; repeated whitespace counts as one space; for old files `CLIP` and the winding may come in either order, as in `0 BFC CW CLIP` [BFC].
- `CERTIFY` marks the file as following the extension and must come before the first drawing line; with no winding given it means `CCW` [BFC]. Only one `CERTIFY` or `NOCERTIFY` may be in a file [BFC].
- `NOCERTIFY` marks the file as not following it; every other BFC statement in that file is then ignored [BFC].
- A file with no BFC statement before its first drawing line is treated as `NOCERTIFY` [BFC].
- `CW` and `CCW` set the winding of the polygons that follow in this file, until the end of the file or the next `CW` or `CCW`; they do not change sub-files [BFC]. Without one, the winding is `CCW` [BFC].
- `CLIP` and `NOCLIP` turn culling on and off for the lines that follow; culling is on unless `NOCLIP` comes first [BFC].
- `INVERTNEXT` inverts only the next sub-file reference; it is cleared by any following line that is not a BFC statement; it should never be used before a part [BFC].
- A transform whose 3 by 3 matrix has a negative determinant is reversed (mirrored), and a renderer compensates by swapping the expected winding; the determinant does not by itself mean an intended inversion; when the matrix is reversed and `INVERTNEXT` also applies, the two cancel; a singular matrix makes culling impossible for that sub-file [BFC].
- Inversion accumulates down the branch of references, toggling at each inverted reference [BFC].
- Culling is possible only where the file and every file above it in the branch are certified and none above has turned culling off; an uncertified sub-file in a certified file is drawn without culling, and its inversion state still passes to its children [BFC]. Parts are an exception to the "every file above" rule, as closed solids that are never inverted [BFC].
- Every official part carries `0 BFC CERTIFY CCW` and must have valid winding [LIB].

Real use in the library: `s\3001s01.dat` writes `0 BFC INVERTNEXT` before `1 16 0 24 0 36 0 0 0 -20 0 0 0 16 box5.dat`, which builds the inside walls of the brick's cavity from an outward-facing box primitive; that matrix has determinant 36 x -20 x 16 = -11520, so the reversal and the inversion cancel and the box's triangles keep their written order while facing into the cavity [PART, BFC].

### What the flattener does

The flattener turns one part into one mesh whose triangles all face outward with counter-clockwise winding [ours, from BFC]:

1. Each part is flattened on its own, with the part file as the root, so certification is judged inside the part and never depends on the model that uses it [ours, from the parts exception in BFC].
2. Walk the tree carrying: the accumulated 4 by 4 transform `M`; the accumulated inversion flag `inv`; the certified flag `cert` (true only if this file and every file above it in the branch are certified); the local winding `w` (from `CERTIFY`, `CW`, `CCW`); the local clip flag; the pending `INVERTNEXT` flag; and the current colour.
3. On a type 1 line: child `M' = M L` where `L` is the line's transform; child `inv' = inv XOR pendingInvertNext`; child `cert' = cert AND child is certified`; clear `pendingInvertNext`. If `det(L)` is zero within 1e-9, drop the reference and record a warning, since official parts never have one [ours, from LIB].
4. On a type 3 or 4 line: transform the points by `M`. Reverse the point order exactly when `(w is CW) XOR (det(M) < 0) XOR inv` is true. After that the triangle is counter-clockwise when seen from outside.
5. A triangle from a branch that is not certified, or that lies under `NOCLIP`, gets the two-sided flag; the renderer draws two-sided triangles without culling and with the normal turned toward the viewer [ours].
6. The face normal of a counter-clockwise triangle `p1 p2 p3` is `(p2 - p1) x (p3 - p1)`, normalised; it points outward because the axes are right-handed [ours, from FF].
7. Type 2 lines become the edge list and type 5 lines the conditional edge list, both transformed by `M`; their winding does not matter [ours].
8. Because the conversion `C` to the scene has determinant +1, it never changes the result of step 4 [ours].

## The library on disk

### Folders

Measured in today's `complete.zip`, whose single top folder is `ldraw/` [ZIP]:

| Folder | Holds | Files today |
| --- | --- | --- |
| `ldraw/` | `LDConfig.ldr`, `CAreadme.txt`, `CAlicense.txt`, `CAlicense4.txt`, `Readme.txt`, two other colour files, and a parts-list tool with three source archives | 11 |
| `ldraw/parts/` | parts, the files a model places [README] | 24985 |
| `ldraw/parts/s/` | sub-parts, referenced as `s\name.dat` [README, FF] | 9321 |
| `ldraw/parts/textures/` | texture images for patterned parts | 139 |
| `ldraw/p/` | primitives, small reusable shapes [README] | 1790 |
| `ldraw/p/48/` | high-resolution primitives, referenced as `48\name.dat` [README, FF] | 928 |
| `ldraw/p/8/` | low-resolution primitives | 127 |
| `ldraw/models/` | sample models | 147 |

- A folder holding `p` and `parts` is a valid library; sub-parts need `parts/s`, and the low- and high-resolution primitives need `p/8` and `p/48` [F-LIB].
- The archive has 37448 entries in all, counting folders [ZIP].
- The `parts` count includes moved files, aliases and other non-placeable files, so it is not the number of distinct shapes [ours].

### Looking a file up

- The format lists the places a sub-file may be: the `parts` folder, the `p` folder, the `models` folder, the referencing file's own folder, a path relative to one of these, or a full path [FF]. It gives no order [FF].
- A standard order has been proposed on the ldraw.org forums but not ratified; the latest proposal is `p`, `parts`, `models`, the library root, then the unofficial `p` and `parts` [F-PATH].
- FormBlocks' order, for a reference `name` (lower-cased, `\` read as `/`) [ours]:
  1. The blocks of the same MPD document, when the reference is in one.
  2. The folder of the model file being opened, for references made from the model's own files only, never from inside a library file.
  3. `parts/name`.
  4. `p/name`.
  5. `models/name`.
  6. Not found: the placement is kept, drawn as a marked box, and reported once.
- A prefix in the name is part of the path: `s\3001s01.dat` is `parts/s/3001s01.dat`, `48\4-4cyli.dat` is `p/48/4-4cyli.dat` [FF, PART]. The order of rules 3 and 4 does not change any official lookup today: no file name in `ldraw/p/` is also in `ldraw/parts/`, and every name in both is lower case [ZIP]. It matters only for files a person adds [ours].
- The unofficial library (Parts Tracker files) is not fetched or searched in this pass [ours].

### High- and low-resolution primitives

- Ordinary curved primitives use 16 segments to a circle; a series built on 48 segments is the high-resolution set [PRIM].
- Two uses are described on the ldraw.org forums: a part may name a high-resolution primitive itself, as `48\4-4cyli.dat`, which is then found through the normal `p` lookup; or a program may put `p/8` or `p/48`, one of them and never both, ahead of `p` to swap every ordinary primitive for a coarser or finer one; a program may ignore both folders as long as it keeps the folder prefix when it looks a name up [F-RES].
- FormBlocks honours both uses through one setting, the primitive quality, kept in its settings file and passed per call to the mesh command and route [ours]:
  - `standard`, the default: only the first use. A `48\` or `8\` reference is honoured as written; plain names are never swapped [ours].
  - `low`: `p/8` is looked in ahead of `p` for plain names, so every ordinary primitive that has a coarse version is swapped for it, for very large models [F-RES, ours].
  - `high`: `p/48` is looked in ahead of `p` for plain names, for close views and pictures [F-RES, ours].
  - Never both folders at once [F-RES]. A name written with `8\` or `48\` is always looked up as written, whatever the setting [ours].
- The quality is part of the key of every cached mesh and of the connection model's library key, because another quality gives other triangles; changing it never serves a mesh made at another quality [ours].

## Stud and underside primitives

The Primitives Reference on the ldraw.org wiki lists the stud primitives in groups [PRIM]. Descriptions below are the reference's, shortened, with the maker's trademark left out where a description names it. Every file named here is present in today's `ldraw/p/` [ZIP]. "Read" means the file itself was fetched and its geometry checked [PART].

### Top studs (a stud that stands up from a surface)

| File | What it is | Read |
| --- | --- | --- |
| `stud.dat` | Regular stud: a cylinder of radius 6 from y = 0 up to y = -4, closed by a disc on top | read |
| `studa.dat` | Regular stud without the edge line around its base; radius 6, height 4 | read |
| `stud26.dat` | Stud without logo; radius 6, height 4 | read |
| `studp01.dat` | Stud with a white dot (colour 15 disc on top); radius 6, height 4 | read |
| `studel.dat` | Stud with an electric contact (part of its side in colour 494); radius 6, height 4 | read |
| `stud-logo.dat` to `stud-logo5.dat` | Stud with the maker's logo, five drawing styles | `stud-logo.dat` read: radius 6, height 4 |
| `stud2.dat` | Open (hollow) stud: outer radius 6, inner radius 4, height 4 | read |
| `stud2a.dat` | Open stud without the edge around its base | not read |
| `stud2-logo.dat` to `stud2-logo5.dat` | Open stud with the logo | not read |
| `stud6.dat`, `stud6a.dat` | Open stud for round 2 x 2 parts: three quarters of the outer wall of radius 6 | `stud6.dat` read |
| `stud9.dat` | Open stud with small holes; outer radius 6 | read |
| `stud10.dat` | Stud truncated laterally, curved, for round 2 x 2 parts; three quarters of radius 6 | read |
| `stud13.dat`, `stud15.dat` | Stud truncated laterally, straight; three quarters of radius 6 | read |
| `stud17.dat`, `stud17a.dat` | Open stud for octagonal parts; radius 6 edges | `stud17.dat` read |
| `studh.dat`, `studhl.dat`, `studhr.dat` | Stud with a hole at its outer edge; radius 6 | `studh.dat` read |

### Stud groups

- `stugN-XxZ.dat` holds X by Z studs of type N; groups must not be scaled [PRIM]. `stug-XxZ.dat` holds regular studs, `stug2-XxZ.dat` open studs, `stug3-` and `stug4-` underside solid and hollow tubes, and further numbers other types [PRIM].
- A group is only a list of references to single stud files: `stug-1x2.dat` places `stud.dat` at x = -10 and x = 10; `stug-2x2.dat` places four at (+-10, 0, +-10); `stug2-1x2.dat` places two `stud2.dat` at x = -10 and 10 [PART]. A walk of the tree therefore reaches the single studs without knowing the group names [ours].

### Underside primitives (a receptacle or a holder on the underside)

| File | What it is | Read |
| --- | --- | --- |
| `stud3.dat` | "Stud Tube Solid", the reference's small underside stud: a solid bar of radius 4 from y = -4 to y = 0 | read |
| `stud3a.dat` | The same without its base edge | not read |
| `stud4.dat` | "Stud Tube Open", the ring underside stud: a tube with inner radius 6 and outer radius 8 from y = -4 to y = 0, with a flat ring at y = -4 joining the two walls | read |
| `stud4a.dat` | The same without its base edges; the two y = 0 edge lines are absent | read |
| `stud4o.dat` | Tube without the outer cylinder; its own help text calls it an "antistud" used like an underside stud | read |
| `stud4od.dat`, `stud4oda.dat`, `stud4h.dat`, `stud4s.dat`, `stud4s2.dat`, `stud4f*.dat` | Further tube variants: without top surface, with an extended hole, with a sloped end, with fillet stubs | not read |
| `1-4stud4.dat`, `2-4stud4.dat` and other fractions | Part of a tube | not read |
| `stud16.dat`, `stud16a.dat`, `stud16od.dat`, `stud21a.dat`, `stud22a.dat`, `stud18a.dat` | Split or slotted tubes | `stud16.dat` read: radii about 6 and 8 |
| `studx.dat`, `stud12.dat` | Cross-shaped underside stud | `stud12.dat` read |
| `stud23.dat`, `stud23d.dat` | Square underside stud hole: an inverted box of half-width 6 | `stud23.dat` read |
| `stud2s.dat`, `stud2s2.dat`, `stud2s2e.dat` | Sliced or extended open tube pieces; `stud2s.dat` describes itself as "Stud Tube Open Sliced" and spans y = 0 to 1 | `stud2s.dat` read |
| `ridge.dat`, `ridgea.dat`, `ridgee.dat`, `ridges.dat` | Underside stud holder ridge, a small rib on an inner wall | `ridge.dat` read: about 1 LDU deep |
| `filstud2.dat`, `filstud3.dat` | Stud fillers | not read |

### Studs of other systems and scales

`stud5.dat`, `stud24.dat`, the group `stug19-1x11.dat`, `stud20.dat`, `stud7.dat`, `stud7a.dat`, `stud8.dat`, `stud8a.dat`, `stud8s2.dat`, `stud11.dat`, `stud27.dat`, `stud27a.dat`, `stud28.dat`, `stud28a.dat`, `stud14.dat`, `stud25.dat`, `primotop.dat`, `primobot.dat`, `mstud.dat`, `mstud3.dat`, `mstud4.dat`, `zstud.dat` are studs and underside studs of other brick systems and scales, and a connector stud of another construction system [PRIM]. They do not mate with the regular stud. None was read.

Two stud files in `ldraw/p/` are not in the reference's lists: `stud19.dat` and `studline.dat` [ZIP, PRIM]. Neither was read.

## Standard dimensions

| Quantity | LDU | Source |
| --- | --- | --- |
| Brick width and depth per stud (the stud pitch) | 20 | [FF]; studs of 3001 are 20 apart [PART] |
| Brick height, without studs | 24 | [FF]; 3001 spans y = 0 to 24 [PART] |
| Plate height, without studs | 8 | [FF]; 3023b spans y = 0 to 8 [PART] |
| Stud height | 4 | [FF, PRIM]; `stud.dat` spans y = 0 to -4 [PART] |
| Stud diameter (radius) | 12 (6) | [FF]; `stud.dat` uses radius 6 [PART] |
| Underside tube, outer and inner radius | 8 and 6 | `stud4.dat` [PART] |
| Underside solid bar radius (1 x N parts) | 4 | `stud3.dat` [PART] |
| Outer wall thickness of a brick or plate | 4 | 3001 cavity is 72 by 32 inside an 80 by 40 outline; 3023b cavity 32 by 12 inside 40 by 20 [PART] |
| Top thickness of a brick or plate (cavity ceiling) | 4 | 3001 and 3023b cavities start at y = 4 [PART] |

Two consequences used by the connection model [ours, by arithmetic from the rows above]:

- A stud at the corner cell of a 2 x 4 brick's footprint, (30, 10), reaches x = 36 and z = 16, exactly the inside faces of the walls.
- A tube centred between four studs is 10 x sqrt(2) = 14.142 from each, and tube radius plus stud radius is 8 + 6 = 14, so it grips all four with 0.142 of play. A solid bar of radius 4 between two studs 10 away touches both: 4 + 6 = 10.

## Getting the library

### `complete.zip`

- The library's updates page offers, for the latest release, the whole library as one zip archive, `complete.zip`, at `https://library.ldraw.org/library/updates/complete.zip`, a Windows installer of the same library, and a zip of only the files changed in that release [UPD].
- The latest release today is `2026-10` [UPD].
- The server's answer today for `complete.zip`: `200`, `content-type: application/zip`, `content-length: 146853687` (146.9 MB, 140.0 MiB), `last-modified: Mon, 09 Nov 2026 02:54:45 GMT` [ZIP]. The same path under `www.ldraw.org` answers 404 [ZIP].
- The archive is rebuilt with each official release, so its size and checksum change; FormBlocks shows the size the server reports at the moment of asking, not a stored number [ours].

### How updates are named

- A release is named `YYYY-RR`, the year and the release number within that year, and every file changed in it carries `UPDATE YYYY-RR` in its `!LDRAW_ORG` line [HDR, UPD].
- Each release's changed files are offered as `https://library.ldraw.org/library/updates/lcadYYMM.zip`, shown on the page as `YYMM.zip`; the latest is `lcad2610.zip`, and the oldest listed, for 2001-01, is `lcad0101.zip` [UPD].
- Updates must be installed in order; an older update must not be installed over a newer one, or a fixed part can be replaced by its older version [README].
- FormBlocks does not apply partial updates in this pass: it fetches `complete.zip` whole, after consent, and replaces the library folder it manages [ours].

### What FormBlocks records

After a download, in the data folder [ours]:

- the URL, the byte count, the server's `last-modified` and `etag`, and the SHA-256 of the archive as received;
- the release name, taken as the greatest `UPDATE YYYY-RR` found in the `!LDRAW_ORG` lines of the extracted parts, because the archive carries no release file of its own (its `Readme.txt` still ends "LDraw Update 2010-02") [ours, README];
- the time of the download.

The release name and the SHA-256 key the mesh cache, so a new library never reuses an old mesh [ours].

### A library the person already has

A folder the person points to is accepted when it holds `parts` and `p` [F-LIB] and an `LDConfig.ldr` at its root [ours]. FormBlocks reads it in place, never writes into it, and records its release name the same way [ours]. A folder whose child `ldraw` is complete is taken as that child, since people point at the folder they unzipped into [ours].

None of the pages read names a standard place for the library on a computer, so where FormBlocks looks is its own choice, in this order, the first complete folder winning [ours]:

1. the folder named in FormBlocks' settings (the person's "Use another folder");
2. the folder named by the environment variable `FORMBLOCKS_LDRAW_DIR`;
3. the folder FormBlocks fetched into, `library/ldraw` in its data folder;
4. the usual places: `ldraw`, `LDraw` and `Documents/LDraw` in the home folder and `.local/share/ldraw`; then on Windows `LDraw` at the system drive's root and `Documents/LDraw` in the public folder, on macOS `/Applications/LDraw` and `/Library/LDraw`, on Linux `/usr/share/ldraw`, `/usr/local/share/ldraw` and `/opt/ldraw`.

When the person named a folder (1 or 2) and it is not complete, the search stops there and says what it lacks, rather than quietly using a library the person did not choose. Every place tried is reported with what it lacks, for the library card [ours].

## Licence and attribution

### The licence

- The library is licensed by its authors under Creative Commons Attribution 2.0 and Attribution 4.0 International, as the LDraw Contributor Agreement specifies; `CAreadme.txt` is a summary and not the licence, whose legal text is `CAlicense.txt` (CC BY 2.0) and `CAlicense4.txt` (CC BY 4.0) [CA].
- Each file says which applies, on its `!LICENSE` line [CA, HDR]:

| Line | Applies to |
| --- | --- |
| `0 !LICENSE Licensed under CC BY 4.0 : see CAreadme.txt` | files submitted or edited on or after 2023-03-05, and older files whose authors and editors all affirmed the new agreement [CA] |
| `0 !LICENSE Licensed under CC BY 2.0 and CC BY 4.0 : see CAreadme.txt` | files submitted or edited before 2023-03-05 where some but not all authors or editors affirmed it; `!HISTORY` changes dated before 2023-03-05 are CC BY 2.0 and later ones CC BY 4.0 [CA] |
| `0 !LICENSE Redistributable under CCAL version 2.0 : see CAreadme.txt` | the original form, deprecated, to be read as CC BY 2.0 [CA, HDR] |
| `0 !LICENSE Not redistributable : see NonCAreadme.txt` | deprecated [HDR] |

- Every file fetched for this document carries the CC BY 4.0 line [PART].
- Attribution asks for five things: name the creator, give a URL for the work, name the licence, give a URL for the licence, and say whether the work was modified; the first four are in each file or in `CAreadme.txt`, and the fifth is the user's duty when they modify a file [CA].
- Rendered images made from the library are not derivative works; model files that only reference official parts are not derivative works, and official part source must not be included in them in any form [CA]. So FormBlocks never writes an official part file's lines into a saved model, MPD or `.fblk`; it writes only references [ours].
- ldraw.org's legal page says LDraw.org's governing committee accepts an attribution to "The LDraw Parts Library" in place of a full list of authors, and that "LDraw" is a trademark owned and licensed by the Estate of James Jessiman [LEGAL]. The same page still describes the library as CC BY 2.0 alone, which `CAreadme.txt` supersedes [LEGAL, CA].

### The attribution FormBlocks shows

In the About box, in `NOTICE.md`, and beside the download consent [ours, meeting the five items in CA]:

> Parts and colours: the LDraw Parts Library, by its many authors, from library.ldraw.org. Licensed under CC BY 2.0 and CC BY 4.0 (creativecommons.org/licenses/by/2.0 and creativecommons.org/licenses/by/4.0); each part's author and licence are in its own file, and CAreadme.txt is included with the library. FormBlocks draws the parts from these files and does not change them. LDraw is a trademark owned and licensed by the Estate of James Jessiman. FormBlocks is not made or endorsed by LDraw.org.

- The consent screen also shows the URL, the size the server reports, and that the files stay on this computer [ours].
- The parts palette shows a selected part's `Author:` line and `!LICENSE` line from its header [ours].

## The plan's recalled facts, checked

| Recalled in the plan | Found on 26 November 2026 |
| --- | --- |
| `0 STEP` meta command | Confirmed: end of a building step [FF]. |
| `0 FILE` meta command | Confirmed, with `0 NOFILE` and, since revision 2, `0 !DATA` [MPD]. |
| Colour definitions file `LDConfig.ldr` | Confirmed: `LDConfig.ldr` at the library root, `!LDRAW_ORG Configuration UPDATE 2026-11-09`, 322 colours [CFG, ZIP]. |
| Stud primitive file names | Confirmed for the files listed above; the important correction is that many `stud*` files are underside primitives, not studs [PRIM, PART]. |
| Back-face culling extension | Confirmed, revision of 9 November 2006 [BFC]. |
| Address and size of `complete.zip` | `https://library.ldraw.org/library/updates/complete.zip`, 146853687 bytes today [UPD, ZIP]. |
| Part 3001 is the 2 x 4 brick | Confirmed: `3001.dat` begins `0 Brick  2 x  4`, eight studs, 80 by 40 by 24 LDU [PART]. |
| Line types 0 to 5, the type 1 fields, LDU, -Y up, colours 16 and 24, extensions (plan's Facts table) | Confirmed [FF]. |
| Library licence (plan's Facts table) | Confirmed and widened: CC BY 4.0 alone also covers older files whose authors all affirmed the new agreement; `3001.dat`, last changed in 2004, carries the CC BY 4.0 line today [CA, PART]. |

Corrections for the plan:

- The 1 x 2 plate's number `3023.dat` is today a "Moved to 3023b" file; the geometry is in `3023b.dat` [PART]. The index must follow the move.
- Part descriptions use two spaces before each number, `Brick  2 x  4` [PART]. The Phase 2 exit check, `parts search "brick 2 x 4"`, finds 3001 only if search collapses runs of whitespace in both the query and the description [ours].
- `complete.zip` is on `library.ldraw.org`, not `www.ldraw.org` [ZIP].

## Not verified

These were looked for and not found stated on ldraw.org today, or were not checked. Nothing may be built on them as fact; where FormBlocks needs an answer, the answer above is marked [ours].

- The order in which programs look files up: proposed on the forums, never ratified [F-PATH].
- Which wins when an MPD block and a library file share a name [MPD].
- A rotation-step command's syntax and meaning; it is not in the official documents [FF, DOCS, F-ROT].
- The edge colour to use for a direct colour; the format does not give one [FF].
- The exact formula for blended colours beyond the first index; only obsolete files use them [FF].
- Whether every file changed in a release carries that release's `UPDATE` tag in its own header; assumed when naming the installed release.
- The meaning of `stud19.dat` and `studline.dat`, which are in the library but not in the Primitives Reference [ZIP, PRIM].
- The geometry of every primitive marked "not read" in the stud tables.
- The plan's count of 16873 distinct shapes as of the 2026-06 update was not checked again here.
- `!TEXMAP`, `!AVATAR` and localisation, which have their own pages and are not needed in this pass [DOCS].
- Whether the `Helper` category and the `Configuration` type are meant as `!LDRAW_ORG` types for parts; the header page does not list them [HDR, CAT].

## Sources

All read on 26 November 2026.

- [FF] LDraw File Format Specification, revision 1.0.2, 29 April 2012. https://www.ldraw.org/article/218.html
- [HDR] Official Library Header Specification, revision of 21 February 2025. https://www.ldraw.org/article/398.html
- [BFC] Back Face Culling (BFC) Language Extension, revision of 9 November 2006. https://www.ldraw.org/article/415.html
- [MPD] Multi-Part Document (MPD) and Image Embedding (!DATA) Language Extension, revision 2, 26 May 2020. https://www.ldraw.org/article/47.html
- [COL] Colour Definition (!COLOUR) Language Extension, revision of 1 April 2025. https://www.ldraw.org/article/299.html
- [CAT] !CATEGORY and !KEYWORDS Language Extension, revision 1.7, 18 November 2022. https://www.ldraw.org/article/340.html
- [LIB] LDraw.org Official Parts Library Specifications, revision 2.4, 3 February 2023. https://www.ldraw.org/article/512.html
- [OMR] Official Model Repository (OMR) Specification. https://www.ldraw.org/article/593.html
- [DOCS] ldraw.org documentation index. https://www.ldraw.org/docs-main.html
- [PRIM] Primitives Reference, ldraw.org wiki. https://wiki.ldraw.org/wiki/Primitives_Reference
- [UPD] Library updates page. https://library.ldraw.org/updates
- [ZIP] HTTP response headers of `https://library.ldraw.org/library/updates/complete.zip` and of the same path on `www.ldraw.org`; the archive's central directory, read by an HTTP range request for its last 3.9 MB (no part file was extracted from it).
- [CA] `CAreadme.txt`. https://library.ldraw.org/library/official/CAreadme.txt
- [CFG] `LDConfig.ldr`. https://library.ldraw.org/library/official/LDConfig.ldr
- [README] `Readme.txt`. https://library.ldraw.org/library/official/Readme.txt
- [LEGAL] Legal Info. https://www.ldraw.org/docs-main/licenses/legal-info.html
- [F-PATH] forums.ldraw.org, thread "Standardize official search path". https://forums.ldraw.org/printthread.php?tid=24490
- [F-RES] forums.ldraw.org, thread "Concerning the p/8 and p/48 folders", post of 4 March 2016. https://forums.ldraw.org/printthread.php?tid=20928
- [F-LIB] forums.ldraw.org, thread "Updating the Library". https://forums.ldraw.org/printthread.php?tid=28804
- [F-ROT] forums.ldraw.org, thread "ROTSTEP questions". https://forums.ldraw.org/printthread.php?tid=21487 (seen in search results only; the thread was not opened)
- [PART] Official library files fetched one by one from `https://library.ldraw.org/library/official/parts/` and `.../p/`: `3001.dat`, `s/3001s01.dat`, `3003.dat`, `s/3003s01.dat`, `s/3003s02.dat`, `3023.dat`, `3023b.dat`, `s/3023bs01.dat`, `3039.dat`, `s/3039s01.dat`, `3068b.dat`, `s/3068bs01.dat`; primitives `stud.dat`, `studa.dat`, `stud2.dat`, `stud3.dat`, `stud4.dat`, `stud4a.dat`, `stud4o.dat`, `stud6.dat`, `stud9.dat`, `stud10.dat`, `stud12.dat`, `stud13.dat`, `stud15.dat`, `stud16.dat`, `stud17.dat`, `stud17a.dat`, `stud23.dat`, `studx.dat`, `stud26.dat`, `studel.dat`, `studh.dat`, `studp01.dat`, `stud2s.dat`, `stud-logo.dat`, `stud2-logo.dat`, `ridge.dat`, `stug-1x2.dat`, `stug-2x2.dat`, `stug2-1x2.dat`, `box4.dat`, `box4-4a.dat`, `box4t.dat`, `box5.dat`, `box3u2p.dat`, `4-4cyli.dat`, `4-4ring3.dat`, and the further primitives these reference.
- [ours] FormBlocks' own design and arithmetic.
