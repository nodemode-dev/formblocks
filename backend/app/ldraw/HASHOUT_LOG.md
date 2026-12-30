# HASHOUT_LOG · backend/app/ldraw

Reasons behind the LDraw reader and writer, newest first. The format itself is in `spec/LDRAW.md`; this log holds only the choices made while writing the code.

## NEXT MATERIAL is its own line, and a glow colour stands on the glow's · 0.41.0 (formblocks.py, steps.py; issue 51)

- `NEXT MATERIAL` follows `NEXT GLOW` and comes before the lines older readers know, for the reason `NEXT FROZEN` has. It holds a JSON object like `LIGHTX` and `SCENE`, so a later field needs no new line.
- A glow colour is a second word on the `NEXT GLOW` line and is written only when there is one. An older reader then loses that one glow; a line of its own would have kept it but could have stood without its glow.

## An empty last step · 0.39.1 (steps.py)

- A `0 STEP` with nothing after it ends the last step in files of other programs, so it cannot also mean one more empty step. The project file writes a `0 !FORMBLOCKS STEPNAME` line without a name into such a step, which the reader takes as content. `.ldr` and `.mpd` are written as before.

## NEXT FROZEN is a line of its own, and first · 0.38.0 (formblocks.py, steps.py; issue 47)

- Readers before 0.38.0 fail a `NEXT` line with a word they do not know and keep it as an unknown line, which also ends the run of flags before a part. After `NEXT HIDDEN` it would have made them lose the hiding; before it, it costs them nothing.

## ANIMATION and PATH lines · 0.32.0 (formblocks.py)

- One JSON object a line, as MANUAL is, kept together in `ProjectState.animations` and written last, paths before the animations that use them, so a file without them is the same bytes as before. Both are in `scene_records`, so `.ldr` and `.mpd` keep them. The layout number stays as it was: an older FormBlocks keeps lines it does not know, checked with 0.29.1.
- The reader parses the JSON here, unlike MANUAL, so broken JSON or a NaN is a line error: the line is kept and shown in the report. JSON that reads but does not fit is kept by `doc/animations.py` in the project's `animation_lines` and written back unchanged.

## NEXT PIVOT in .ldr and .mpd saves · 0.26.0 (steps.py; issue 33)

- A pivot moved and saved as `.ldr` or `.mpd` was gone on reopening: `write_block` passed `placement_state=project` to `join_steps`, which then dropped every placement flag, the pivot with HIDDEN and OPEN. The reader already took `NEXT PIVOT` in any file. `join_steps` now writes the PIVOT line whenever a placement keeps one and leaves HIDDEN and OPEN to the project file, which is what `spec/LDRAW.md` now says. A program that does not know the line ignores it as any unknown META line; a file without it opens as before.
- It is written per block, so a part inside a submodel keeps its pivot in that submodel's `0 FILE` block and a use of a submodel keeps the group's pivot where the use stands.

## Numbers after the points are kept, not refused · 0.26.0 (lines.py)

A type 2 to 5 line had to have exactly its points, so a part another editor wrote with a `u v` pair per point after a triangle's nine coordinates (issue #35) lost every face: each line became a `BadLine`, the flattener skips those silently, and the part drew as its edges alone. `parse_drawing` now wants at least the points, takes the first 3 × points numbers as the points and keeps the rest in `extra`, which `to_text` writes back after the points, so a line read and written again is the line the person had. Every token must still be a number, so a short line, a word in place of a coordinate or a word after the points is still a line error. `extra` is left out of equality and repr, so records made in code compare as before. Type 1 needed nothing: its name is already the rest of the line. Checked on the issue's sample: 716 type 3 lines read where 0 did, 324 edges either way; a short line, `x` as a coordinate and `abc` after the points are refused.

## MANUAL, one submodel's manual layout · 0.26.0 (formblocks.py)

- `0 !FORMBLOCKS MANUAL <json>` is a state line like PLAN: one JSON object, one line per submodel that has a layout, kept as `ProjectState.manual` in the order read and written after the other state lines. A MANUAL line whose rest does not start with `{` is a line error and is kept as an unknown line, as every bad FormBlocks line is.
- Unlike PLAN and BIN it is also in `scene_records`, so Save As `.ldr` or `.mpd` keeps it (issue 33: the reporter's files are LDraw files). Other programs ignore it as an unknown META line.

## NEXT PIVOT, and NEXT lines that stack · 0.24.0 (formblocks.py, steps.py)

- A kept pivot is a `0 !FORMBLOCKS NEXT PIVOT x y z` line in the part's own axes, so a program that ignores it loses nothing but the point. It is a line of its own rather than a word on the HIDDEN line, because a part can be shown and still have a pivot, and a reader of 0.23.0 skips a NEXT line it does not know.
- `split_steps` merges NEXT records that follow one another into one `NextPlacement`, so HIDDEN then PIVOT (or the reverse) both reach the next part; `join_steps` writes the HIDDEN or OPEN line first and the PIVOT line second, both before any INVERTNEXT, which must stay the line just before its part.
- `NEXT PIVOT` with anything but three numbers is kept as an unknown line, the way every bad FormBlocks line is, so a hand-edited file still opens.

## Saved views are VIEW lines, and only they make a file layout 2 · 0.7.0 (formblocks.py)

`spec/LDRAW.md` gives a saved view the `CAMERA` line's eleven values and then its name, so `SavedView` is `Camera` with a name, and the name is the rest of the line with its runs of spaces made one, as the engine keeps names. It is a state record, so the step splitter takes it out of step 1 like the other state lines and `state_records` writes every one, in order, after `CAMERA`. `ProjectState.views` is a list; `read_state` keeps the first of two views whose names differ only in capitals, as it keeps the first `CAMERA`. `FBLK` is written 2 only when there is a view, so a project with none is the same bytes as before; the reader has never refused a layout number, which is what lets 0.6.0 open a layout 2 file and keep its `VIEW` lines as META lines it does not know. Checked by reading lines back: a view with a doubled space read as one name, a second view of the same name in other capitals was dropped, and a short `VIEW` line was a line error.

## Warnings for lines that read but break a rule · 0.2.0 (lines.py)

`warnings` lists what the format forbids or advises against on a type 1 line that the reader still keeps: colour 24, a singular matrix (determinant within 1e-9 of zero, the flattener's own threshold in `spec/LDRAW.md`) and the file name advice. They are separate from `issues()` because these lines were read and are kept; a caller adds them to the report the person can open without treating them as unreadable. None of the 13 official files fetched for the check raises one.

## A new model, and a part opened as a model · 0.2.0 (model_file.py, __init__.py)

`new_model_file` is the file side of Ctrl+N in `SPEC.md` 14.2: one model named "Untitled" with the FormBlocks model header and one empty step. `part_model_file` is the file side of opening a `.dat`: a new model, titled with the part's description and named after the part, holding one placement of the part by reference at the origin with the identity rotation, so a saved model never carries a library part's own lines, as `spec/LDRAW.md` requires under the licence. The colour defaults to 16 and the caller passes the current colour; the folder prefix of a sub-part (`s\`) is kept in the reference and left out of the model's name.

## Header answers the library index needs · 0.2.0 (header.py)

`Header.prefix` names the special-file mark a description starts with (`~|`, `~`, `=`, `|` or `_`, the longer `~|` tested first) and `listed` is true when there is none, which is the palette rule `spec/LDRAW.md` gives. `LdrawOrg.release_name` is the `YYYY-RR` of an `UPDATE` line and nothing for `ORIGINAL` or for the colour file's `YYYY-MM-DD` date, so the library can take the greatest release over the parts it extracted without picking up the configuration date. Both are read here because they are facts of the header format; what the palette and the release record do with them stays in `backend/app/library/`.

## A model with no title gets one before a type 0 line can take its place · 0.2.0 (steps.py, model_file.py)

A model read from a file whose first line is a placement has no title. Once such a model had a step name, the export wrote `0 !FORMBLOCKS STEPNAME` as its first line, and the format's own rule then read that line back as the title, losing the name; a `.fblk` had the same problem with its state lines. `write_block` now adds a title when the block has none and either it is a project save (the specification has FormBlocks write a title on every model it saves) or the first line written would be type 0. The title is the block's name without its extension, passed in by `model_records`. A title-less model with no step names still exports byte for byte as it was read.

## The header FormBlocks writes on a model · 0.2.0 (header.py, __init__.py)

`model_header` builds the header `spec/LDRAW.md` asks FormBlocks to write on every model and submodel it saves: title, `Name:` and `Author:` with the user name in square brackets when there is one. A licence line is added only when the person set one (`SPEC.md` 14.3); `repository=True` adds `!LDRAW_ORG Model` and, unless another licence is given, the CC BY 4.0 line the model repository asks for, because a person's own model is under the licence they choose and FormBlocks must not choose it for them.

## Which blocks the main model reaches · 0.2.0 (mpd.py, model_file.py)

The multi-part extension draws a block only when the main model references it, directly or through other blocks. `reachable_names` walks that graph from the main model over normalised names, with a seen set so a block that references itself or an ancestor ends the walk instead of looping; the reader does not refuse such a cycle, because refusing would lose the file, and the flattener is the place that must stop at one. `MpdDocument.reachable` and `ModelFile.reachable` answer it for raw blocks and for read models; `ModelFile.unreferenced` lists the submodels nothing reaches, which the model tree can show and a save keeps, since the specification never says to drop them.

## File name advice, and the list of references · 0.2.0 (lines.py)

`name_problems` answers the format's advice for a file name in a type 1 line (not empty, at most 255 characters, none of `&`, `#`, `|`, `?`) as plain sentences. The format says "should", so these are warnings for the save path and the submodel rename command, never a reason to refuse a line on reading. The library's stricter rules for official names (25 characters, lower case) belong to the library lane and are not applied here. `references` lists the file names a run of records places, in order and with repeats, the building block for the multi-part reachability rule and for the resolver.

## The package surface · 0.2.0 (__init__.py, errors.py)

`backend/app/ldraw/__init__.py` names everything another module may use: the text calls (`parse_text`, `write_text`, `write_bytes`, `decode_bytes`), the multi-part calls (`split_mpd`, `join_mpd`), the header calls (`read_header`, `write_header`), `read_colour_table`, the step and block calls, the project state calls, `read_model_file` and `write_model_file`, every record type and the errors. The package imports nothing outside the standard library and nothing else in `backend/app`, so the scaffold's engine and the library lane can import it without pulling in a web framework, and it does not need `backend/app/__init__.py`, which belongs to the scaffold. `EncodingError` was dropped before it was ever used: decoding falls back to code page 1252 and then Latin-1 and so never fails, and the encoding used is reported in `Decoded` instead.

## A whole model file in one call · 0.2.0 (model_file.py)

`read_model_file` is the one call the document layer needs for `.ldr`, `.mpd` and `.fblk` alike: bytes or text in; out comes a `ModelFile` of submodels (each a `ModelBlock` with its NOFILE trailer) and data blocks in file order, the project state of the main model, every issue with its line number, and the encoding that was used, so the window can say once that a file was not UTF-8. `write_model_file(project=True)` is the `.fblk` save: always multi-part, state lines in the main model, NEXT lines wherever they apply. With `project=False` it is "Export LDraw": a single-file text when there is one model and no data, a multi-part text otherwise, unless `as_mpd` says which.
A model read from a plain `.ldr` has no block name; when it has to be written as a block, the name comes from its `Name:` line and, failing that, `main.ldr`, so converting a plain file to `.fblk` never fails for want of a name. The document layer is expected to give the model its own name before that fallback is ever reached.

## Steps, step names and placement lines · 0.2.0 (steps.py)

`read_block` cuts one model's records into its header (as `header.py` measures it), its project state and its steps; `write_block` puts them back with the state lines after the header and before step 1's name, as `spec/LDRAW.md` places them. `split_steps` breaks at each `0 STEP`; a step records whether a `0 STEP` closed it, so a file that ends its last step with `0 STEP` and one that does not both come back as they were, and empty steps between two `0 STEP` lines are kept. What follows the last `0 STEP` is a new step unless it is only blank lines, which are dropped: blank lines between MPD blocks would otherwise show as an empty last step in every submodel. The first `STEPNAME` in a step names it and the rest are dropped, a line break in a name becomes a space, and a name is written as the first line of its step.
A `NEXT` line applies only when the next line is the type 1 line, or a `0 BFC INVERTNEXT` and then the type 1 line; anything else in between, including another FormBlocks line, voids it, which is the rule for a placement line another program moved. Its flags are kept against the index of the type 1 line in the step, and it is written back directly before that line or before the INVERTNEXT that precedes it, never between them. State lines are taken out of every step wherever they stand. `write_block(project=False)` is "Export LDraw": header and steps with step names, and no state or NEXT lines. `project=True, main=False` writes NEXT lines in a submodel without state lines, which belong only to the main model.

## Project state read from anywhere, written in one order · 0.2.0 (formblocks.py)

`ProjectState` holds the six state lines of a `.fblk` as values. `read_state` takes the first line of each kind wherever it stands in the records it is given, because the specification says FormBlocks takes out the lines it understands, and another program may have moved them; a second line of the same kind is ignored, and nothing missing is invented, so the caller fills defaults as `spec/LDRAW.md` lists them. `is_project` is true only when an `FBLK` mark was read. `state_records` writes them in the specification's order, always with `FBLK 1` and always with a `LIBRARY` line, `unknown` when no release is known, as the table asks; camera, snap, colour and the step shown are written only when known, so a state that was never set does not turn into a made-up one.

## Splitting a text into its files and joining them back · 0.2.0 (mpd.py)

`split_mpd` turns a record list into an `MpdDocument` of blocks in file order: `MpdFile` for each `0 FILE` and `DataBlock` for each `0 !DATA`, so the order of submodels and data survives a save. A text with no `0 FILE` or `0 !DATA` is one unnamed model, per `spec/LDRAW.md`. The main model is the first `0 FILE` block, not the first block, because a `!DATA` block cannot be a model. Text before the first block is kept in `preamble` for the report but never written back, since the extension discards it; a drawing line or unreadable line there is reported as the error the extension calls it. After `0 NOFILE`, every line up to the next block is kept as that block's `trailer` and is not reported, because it is by definition not LDraw.
`join_mpd` writes `0 NOFILE` only when a trailer is there to follow it, which is the specification's writing rule, so a NOFILE with nothing after it is dropped on save. A `!DATA` block keeps its lines as read and writes them back unchanged; its payload is decoded on demand, and every `!:` rule of the extension (alphabet, 80 characters, equal lengths in multiples of 4 before the last, padding optional) is checked and reported, never fixed silently. Block names are found case-insensitively with `\` and `/` read alike, the same comparison the resolver uses for library names.

## The header as one object, and where it ends · 0.2.0 (header.py, meta.py)

`header_length` measures the header as the run at the top made only of the title, the header lines and `0 BFC CERTIFY` or `NOCERTIFY`, with blank lines between them allowed but not counted at its end; the first comment, step, unknown META line or drawing line ends it. Comments are left out on purpose: the header specification puts `0 //` comments after the header, and counting them in would pull a first step's comment into the header and put a step name after it. `read_header` turns that run into a `Header`; `write_header` writes one back in the specification's order and packs keywords into lines of at most 80 characters, the limit the keyword extension sets.
`moved_to` reads the `~Moved to` form, and `category_name` gives the `!CATEGORY` or else the first word of the description, which is the extension's rule as written; the library index decides what to do for moved files and sub-parts, whose first word starts with `~`. `Title` moved from `meta.py` into `header.py`, because the description line is a header line and `header.py` cannot import `meta.py` without a circle.

## Reading a whole colour file · 0.2.0 (colour_table.py)

`read_colour_table` takes the file's bytes, its text or records already parsed, so the library can read `LDConfig.ldr` straight from disk and the document can build its local table from a model it has already read. It goes through the ordinary text reader rather than scanning for `!COLOUR` itself, so encoding, line ends and the line records are handled in one place; the import of the text reader sits inside the function because the text reader imports this module through the META sorter. A `!COLOUR` line that cannot be read lands in the table's `issues` with its line number, and the rest of the file still fills the table.

## Text in and out: encoding, line ends, titles · 0.2.0 (text.py)

`decode_bytes` strips a leading byte order mark, reads UTF-8, and falls back to code page 1252 as `SPEC.md` 14.6 asks; Python's code page 1252 has five undefined bytes, so a file holding one of them is read as Latin-1 instead of failing, and `Decoded` says which encoding was used so the window can tell the person once. Lines are split on CR LF, LF or a lone CR, so a file from any platform reads; a final line break does not make an empty last line. `write_text` joins with CR LF and ends the last line with CR LF; `write_bytes` encodes UTF-8 with no byte order mark, as `spec/LDRAW.md` and `SPEC.md` 14.3 ask. `parse_line` never raises: a line it cannot read becomes a `BadLine` carrying its error, and `issues()` collects those for the report.
The title rule of the format lives in `parse_text`: the first non-blank line of the text, and the first non-blank line after each `0 FILE`, is a `Title` when it is type 0, whatever it says, except that `0 FILE`, `0 !DATA` and `0 NOFILE` keep their meaning so a multi-part text still splits. Blank lines are skipped when looking for that first line, because a stray empty line at the top should not cost a model its title.

## Comments keep their indentation · 0.2.0 (meta.py)

The first version trimmed a comment's text on both sides, and a round trip of today's `LDConfig.ldr` showed that it flattened the indented lines of the file's explanatory notes (`0 //   the following way:`). A comment now drops only the one space after `//` and any trailing whitespace, so indentation inside the comment survives and `0 //x` still reads as the same comment as `0 // x`.

## One place sorts every type 0 line · 0.2.0 (meta.py)

`parse_meta` reads the word after the `0` and hands the line to the module that owns it: BFC, `!COLOUR`, `!FORMBLOCKS`, the header keywords, the multi-part statements, `0 //` comments and `0 STEP`. Anything else, including `WRITE`, `PRINT`, `CLEAR`, `PAUSE`, `SAVE`, `ROTSTEP` and a bare `0`, is a `Meta` record that writes its text back unchanged, which is what `spec/LDRAW.md` asks for each of them. `0 STEP` with anything after it is not a step: the format gives STEP no parameters, so such a line is kept as an unknown META line rather than silently splitting a step. A comment keeps its text after `//`, trimmed, so `0 //x` is written back as `0 // x`. `Title` is built by the text reader, not here, because whether a line is a title depends on where it sits, not on what it says.

## FormBlocks' own lines as records · 0.2.0 (formblocks.py)

The ten forms `spec/LDRAW.md` defines under "FormBlocks' own lines" each have a record: `StepName`, `FblkMark`, `LibraryRelease`, `Camera`, `Snap`, `CurrentColour`, `Show` and `NextPlacement` (one record for the three NEXT forms). The word after `!FORMBLOCKS` and every keyword are matched in capitals only, as the specification writes them. A known word whose parameters do not fit is a line error, so the reader keeps the line whole and reports it, and the project opens with the defaults for that piece of state, as the specification asks for state that cannot be read. An unknown word returns nothing here, so the line falls through to an ordinary unknown META line and is written back unchanged; that is how state from a later FormBlocks survives an earlier one. Names are the rest of the line, trimmed, with any line break written as a space.
Camera numbers are written with at most three places, so a camera read from a file with more places is equal to the written one only to three places; that is the specification's limit, not a loss the reader adds. NEXT takes `HIDDEN OPEN` in that order only, because that is the one form the specification lists.

## Colour definitions and the table they fill · 0.2.0 (colour_table.py)

`colour_table.py` is separate from `colours.py` because the codes are needed by the line parser and the definitions need the line records; one module would import itself in a circle. `ColourDef` holds every field of the `!COLOUR` line `spec/LDRAW.md` lists: name, code, value, edge (a code, or an RGB value with `edge_is_rgb` set), alpha, luminance, the one finish word, and a `Material` with every GLITTER, SPECKLE and FABRIC parameter. Tags are read in any case and written in capitals; values are written `#RRGGBB`, so a `0x` value comes back with `#`, the same number. The parser enforces what the colour extension states: name shape, CODE, VALUE and EDGE required, alpha and luminance 0 to 255, one finish word and never with MATERIAL, VFRACTION only in GLITTER, and SIZE or the MINSIZE and MAXSIZE pair but not both.
CODE is not limited to 0 to 511: today's `LDConfig.ldr` defines 118 colours with codes from 10002 to 31002, so the "0 to 511 for LDraw use" in the specification is read as the range reserved for LDraw, not as a limit, and refusing those lines would have dropped a third of the file. `ColourTable` keeps 16 and 24 like any code but leaves them out of `palette()`, and `edge_code` answers 24 for an unknown code so a missing colour falls back to the edge definition at the top of a model, as `spec/LDRAW.md` asks. `with_local` makes the copy that a model's own definitions extend for the rest of its file.

## Multi-part statements as records · 0.2.0 (mpd.py)

`0 FILE`, `0 NOFILE`, `0 !DATA` and `0 !:` each get a record. A file name is the rest of the line, trimmed and not split, the same rule the format gives for a type 1 name, because a submodel named with spaces is common in models people write and a reference to it must match. `0 FILE` or `0 !DATA` with no name, and `0 NOFILE` with anything after it, are structure errors: the extension gives NOFILE no parameters, and a block with no name cannot be referenced.

## Header lines as records of their own · 0.2.0 (header.py)

Each header line the header specification lists is a record: `Name`, `Author`, `LdrawOrg`, `License`, `Help`, `Category`, `Keywords`, `CmdLine`, `Preview` and `History`. Their keywords are matched exactly as the specification writes them (`Name:`, `!LDRAW_ORG`), so a differently cased variant stays an unknown META line and is written back untouched rather than rewritten. `Author` splits off a trailing `[user name]` only when the line ends with one, since 3001's author line has none. `LdrawOrg` keeps the type word, every word between it and the release as qualifiers, and the release as `ORIGINAL` or `UPDATE` with its date; reading it by position rather than against the list of known words means `Configuration UPDATE 2026-11-09`, `Model` and any type the administrators add later all survive, while `is_part_type` still answers whether it names a library part type.
`Keywords` holds the trimmed keywords with runs of whitespace reduced to one, as the keyword extension says, and writes them back joined by a comma and a space. `History` keeps the date and the name with its square brackets or braces, so a real name in braces with spaces in it survives; a line that does not fit that shape keeps its whole text.

## Back-face culling: one record per statement, one small state for the walker · 0.2.0 (bfc.py)

`Bfc` holds the statement and its optional winding, so `0 BFC CW CLIP`, the old order the extension still allows, reads as `CLIP` with winding `CW` and is written back in the current order; the record is the same either way, only the text moves. Keywords are matched case-sensitively, as the extension says, so `0 BFC certify` is not a BFC statement and stays an unknown META line. `sets_winding` answers what winding a statement leaves in force, with a bare `CERTIFY` meaning `CCW`.
`BfcState` is what the flattener in `backend/app/library/` feeds line by line within one file: it applies CERTIFY and NOCERTIFY only once and only before the first drawing line (a late or second one is reported and ignored), treats a file whose first drawing line comes with no BFC statement before it as not certified, ignores every other statement once a file is not certified, and clears a pending INVERTNEXT on any line that is not a BFC statement. A blank line is not counted as a line for that rule, because it carries no command. `feed` returns true for the type 1 line that takes a pending INVERTNEXT. A BFC statement other than NOCERTIFY seen before the first drawing line counts as certifying the file, the literal reading of "a file with no BFC statement before its first drawing line is treated as NOCERTIFY"; the accumulation of inversion down the tree and the determinant test stay in the flattener, which owns the transforms.

## Lines as frozen records, with the source text beside them · 0.2.0 (lines.py)

Each line becomes a frozen dataclass: `SubfileRef`, `EdgeLine`, `Triangle`, `Quad` and `OptionalLine` for types 1 to 5, `Meta` for a type 0 line nothing else claims, `Blank` for an empty line and `BadLine` for a line that could not be read. Records compare by their content only; the line number and the original text ride along outside the comparison, so a record read from `1.000` equals the one written as `1`, and a report can still quote the line as it was. `Meta`, `Blank` and `BadLine` write back their text unchanged, which is how anything not understood survives a save. A type 1 file name is the rest of the line after the fourteenth field, trimmed and never split, as the format says. A type 2 to 5 line with too few or too many fields is refused rather than guessed at, so the line is kept whole and reported instead of being half read.
Colour 24 on a type 1 line is read as written: the format forbids it, but refusing the line would lose the placement, and the flattener already resolves 24 like any code.

## Colour codes: one integer, written in the form it came in · 0.2.0 (colours.py)

A colour on a line is kept as one integer. Codes below 0x1000000 are written in decimal and anything from there up in upper-case hexadecimal with `0x`, so a direct colour `0x2008000` is written back exactly as `spec/LDRAW.md` shows it, and the obsolete hexadecimal forms above it survive a save without being understood. `resolve_code` is the specification's resolution rule (16 takes the current colour, 24 its edge, anything else itself); the edge lookup is passed in, so a caller with a colour table answers it and a direct colour's edge, which the format leaves open, is the caller's choice. An edge given as an RGB value is expected back as a direct-colour code, so every colour in the pipeline stays one integer.

## Numbers: read as decimals, written in the shortest exact form · 0.2.0 (numbers.py)

A coordinate is read as a Python float from a plain decimal, with an exponent accepted because some writers emit one; `nan`, `inf`, hexadecimal and underscores are refused, since Python's own `float()` would take them and the format has no such numbers. Writing uses the float's shortest round-trip text, so `1.000` comes back as `1` and `0.70711` stays `0.70711`, and a value always reads back to the same float. An exponent in that text is spread out into plain digits, because the specification only shows plain decimals and other readers may not take `1e-05`. Negative zero is written `0`; it reads back equal. `format_fixed` serves the `!FORMBLOCKS` lines, which `spec/LDRAW.md` limits to three places.

## Errors carry the line and what was expected · 0.2.0 (errors.py)

Every error the package raises or reports is an `LDrawError` holding the line number (counted from 1 in the text as given), a phrase saying what was expected and the text that was found. The reader keeps going past a bad line and keeps the line itself, because `SPEC.md` 14.6 asks for the rest of the file to open and for a report the person can open; the error object is that report's entry. Subclasses name the concern (a line, the multi-part structure, a colour definition, the encoding) so a caller can sort the report without reading the message. `at()` re-stamps an error with a line number, so a parser that works on one line's text can raise without knowing where the line sits.
