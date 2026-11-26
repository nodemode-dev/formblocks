# Hashout log · backend/app/library

Reasons for the parts library service, newest first.

## The release name from the files themselves · 0.2.0 (release.py)

`complete.zip` carries no release file of its own, so the library update is the greatest `UPDATE YYYY-RR` among the `!LDRAW_ORG` lines of `parts`, `parts/s`, `p`, `p/8` and `p/48` (`spec/LDRAW.md` "What FormBlocks records"). Sub-parts and primitives are read too, because a release that changed only a primitive still names itself there. `YYYY-RR` sorts correctly as text, and only that shape counts, so `ORIGINAL` and the colour file's date never win. The specification lists as not verified that every changed file carries its release tag; this rule rests on that assumption, as the specification already says.

## Search text: spaces, sizes and words · 0.2.0 (searchtext.py)

The same `normalise` runs over what is typed and over the library's descriptions, so the two spaces before each number in `Brick  2 x  4` no longer matter and `2x4`, `2 x 4` and `2 by 4` become one form (`spec/SPEC.md` 2.3, `spec/LDRAW.md` "Corrections for the plan"). Words are runs of letters and digits, keeping a dot or slash between them so `1.5` and `1/2` stay whole. A typed word that holds a digit, or is one letter, must equal a word of the part, because a prefix test would let `2` match `20` and send `brick 2 x 4` to the wrong sizes; a longer word of letters matches as a prefix, so the list can filter on every keystroke while a word is half typed.

## Categories as data, and the natural order · 0.2.0 (categories.py, categories.json)

A part's category is its `!CATEGORY` line, or else the first word of its description once a special prefix (`~`, `=`, `|`, `~|`, `_`) is set aside, as `spec/LDRAW.md` "`!CATEGORY` and `!KEYWORDS`" says. The approved list, revision 1.7 of 18 November 2022, was read on ldraw.org on 26 November 2026 and is kept in `categories.json` with its source and date, not in code, because the library's administrators add to it; the index carries it so the palette can tell an approved name from a first word. `natural_key` orders "Brick 1 x 2" before "Brick 1 x 10" (`spec/SPEC.md` 2.2) by comparing runs of digits as numbers, after runs of spaces are made one.

## The colour table and its swatches · 0.2.0 (colours.py)

`read_colours` reads every `!COLOUR` line of `LDConfig.ldr` in file order and keeps the file's `UPDATE` date. An edge written as a code is turned into that colour's value once the whole file is read, because a line may name a colour defined further down; an edge naming no known code falls back to `#333333`, the edge most of today's colours use. When a code is defined twice the first line is kept, since the specification gives no rule and the official file has no repeats. Colours are found by number or by name, with spaces or underscores, so `--colour 4` and `--colour Red` are the same as `spec/SPEC.md` 3.4 asks. `swatches` leaves out 16 and 24, which are never offered (3.2), and narrows by group, hue family and words in any order; the codes stay in the table for the renderer.

## One colour from its `!COLOUR` line · 0.2.0 (colours.py)

The fields are the ones `spec/LDRAW.md` "The `!COLOUR` line" lists, read case-insensitively: name, `CODE`, `VALUE`, `EDGE`, `ALPHA`, `LUMINANCE`, one finish word, and the kind of `MATERIAL` (glitter, speckle, fabric) whose parameters are skipped in this pass. Codes above 511 are kept, because today's `LDConfig.ldr` has codes such as 10351. A line without a code, a value or an edge is skipped. The palette groups of `spec/SPEC.md` 3.1 come from the finish first and transparency second, so a transparent glitter is listed with the materials. The hue families for the narrowing row are our own split of the value's hue, with greys for colours of low saturation or extreme lightness and browns for dark oranges; the specification names the row but not its borders.

## The lookup order and the primitive quality · 0.2.0 (resolve.py)

The order is FormBlocks' own from `spec/LDRAW.md` "Looking a file up": the blocks of the same MPD document, the folder of the model being opened (only for references made from the model's own files), `parts`, `p`, `models`, and otherwise not found. A full path is honoured only from a model's own files, in the model-folder slot, because the format allows one and a library file never needs one. Each folder is listed once and kept as a lower-case map, so `S\3001S01.DAT` finds `parts/s/3001s01.dat` on a case-sensitive disk without a directory walk per lookup; `clear()` drops the maps when the library changes. `..` is refused inside the library so a reference can never leave it, and allowed from the model folder, where a model may point at a neighbour. The quality setting follows the forum use the specification records [F-RES]: `low` puts `p/8`, `high` puts `p/48` ahead of `p` for plain names only, never both, and a name written with `8\` or `48\` is always looked up as written. The specification keeps this pass at the first use only, so `standard` is the default and is exactly that behaviour; `cache_tag` names the quality so a mesh cache can key on it as the specification asks of a later low-detail setting. A missing reference is remembered so it is reported once.

## Finding a library already on the computer · 0.2.0 (locate.py)

A folder is complete when it holds `parts`, `p` and `LDConfig.ldr`, matched in any case, as `spec/SPEC.md` 1.3 and `spec/LDRAW.md` "A library the person already has" say; `parts/s`, `p/8`, `p/48` and `models` are reported but not required. A folder whose child `ldraw` is complete is accepted too, because people often point at the folder they unzipped into. Places are tried in this order: the folder named in settings, then `FORMBLOCKS_LDRAW_DIR`, then the folder FormBlocks fetched into (`<data>/library/ldraw`), then a short list of usual places. The specification names no usual places, so that list is our own and holds only folders called `ldraw` or `LDraw` in the home folder, its `Documents`, and the shared data folders of each system. When the person named a folder by setting or by the environment and it is incomplete, the search stops there and says what is missing, rather than quietly using another library the person did not choose. Every place tried is reported with what it lacks, for the library card.

## A header reader of our own · 0.2.0 (headers.py)

The full LDraw parser is another lane's work and is not imported here yet, so this module reads only what the index needs: the first line as the description, `Name:`, `Author:`, `!LDRAW_ORG` split into type, qualifiers and update, `!LICENSE`, the first `!CATEGORY`, every `!KEYWORDS` entry, and the file named by the first type 1 line, which is all a "moved to" file holds. It stops at the first drawing line and reads at most 64 KiB, because a header never needs more and 25,000 files must be read quickly. A leading byte order mark is dropped and bad bytes are replaced, as `spec/LDRAW.md` asks of the reader. The type 1 file name is everything after the fourteenth token, so a name with spaces survives.

## One spelling for a file reference · 0.2.0 (names.py)

A type 1 line may write `s\3001s01.dat`, `S/3001S01.DAT` or `"s\3001s01.dat"`, and all mean one file because names are case-insensitive and both slashes are separators (`spec/LDRAW.md`, "Text and line structure"). Every other module compares references only after `normalise_reference`, which lower-cases, turns either slash into `/`, drops quotes and leading separators of a relative name, and keeps a drive letter or a leading slash so an absolute path is still known as one. The part number is the last component without `.dat`.

## Consent and attribution as data · 0.2.0 (notice.py)

The window shows the library card, so the engine hands it the address, the size, the licence, the consent sentence and the attribution as one plain dictionary instead of letting the window write its own wording. The sentences are copied from `spec/SPEC.md` 1.3 and `spec/LDRAW.md` "The attribution FormBlocks shows" word for word. The size is filled in from what the server reports when asked, rounded to whole megabytes, so the 146,853,687 bytes of 9 November 2026 read "about 147 MB" as the specification shows. No size is stored, because the archive changes with every release.
