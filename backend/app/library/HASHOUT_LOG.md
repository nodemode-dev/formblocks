# Hashout log · backend/app/library

Reasons for the parts library service, newest first.

## A library update that fails leaves the old library · 0.39.1 (fetch.py, unpack.py, service.py, ../services/library_host.py)

- Two renames put a new library in place. On Windows a program that reads a file holds the folder for a moment, so each rename is tried five times over a second. When the second still fails, the old folder is put back.
- A stop between the two leaves the old library as `old-...`. It is put back when the service starts and before a fetch, and such a folder is never removed while no library is in place.
- Adding or removing parts of one's own also drops the located library, so the mesh code, which keeps a resolver for each located library, sees the new names.

## The library home apart from the data folder · 0.28.0 (service.py; issue #37 follow-up)

`LibraryService` takes `cache_dir` beside `data_dir`. `data_dir` is now the library home (`config.library_dir()`: the fetched library, its manifest and saved index, `my-parts`), which on Android can be Documents/FormBlocks; the mesh cache is a cache, rebuilt at will and slow on shared storage, so it stays in the private data folder through `cache_dir`. Left out, `cache_dir` is `data_dir`, so every other caller and every test behaves as before.

## Parts of your own beside the library, and the shadow library from a zip · 0.27.0 (locate.py, service.py, resolve.py, index.py, release.py, indexstore.py, ../services/own_parts.py, ../services/shadow_host.py, ../routers/library.py, ../routers/shadow.py; issue #37)

On Android the library sits in the app's private folder, which a person cannot open without root, so custom parts could not be added and the shadow library could not be edited. Own parts now live in a `my-parts` folder in the data folder, with the library's own layout (`parts`, `parts/s`, `p`, `p/8`, `p/48`), and are added only through the engine: `POST /api/library/own?name=` takes one .dat or .ldr file or a .zip as the raw body, which the window sends from the system picker. A part goes where its header says (`!LDRAW_ORG` type, `Name:` with `s\`, `8\` or `48\`) or, in a zip, where its path inside the zip says. Limits: 16 MB a file, 20,000 files and 512 MB a zip, names that cannot escape the folder.

Lookups take the official library first, then own parts (`origin: "own"`), so an own file never shadows an official one; the index lists own top-level parts whose names the library does not already use, under their own categories. The index fingerprint includes the own folders, so adding or removing a part rebuilds it, and an empty own folder leaves the fingerprint as it was, so nothing is rebuilt for people who add none. `POST /api/library/own/remove` clears the folder. The shadow library takes a zip the same way (`POST /api/shadow/archive`), unpacked into its fetched folder and checked with `find_root`.

## A leading 0 FILE line is not the description · 0.26.0 (headers.py, indexstore.py)

The index's header scan took the first type 0 line as the description, so a part another editor wrote with `0 FILE <name>` as its first line (issue #35) was described as "FILE <name>" and, having no `!CATEGORY`, was filed under a category called FILE, with every such part of the person's beside it. The LDraw reader already reads the line after `0 FILE` as the title; `parse_header` now skips a `0 FILE <name>` or `0 NOFILE` line until it has a title, matched as the reader matches them (the keyword in capitals, a name after FILE, nothing after NOFILE), so the two agree, and every other header line is read as before. The saved index's `FORMAT` is 2, which changes its fingerprint and makes a format 1 file unreadable, so an index built before this is rebuilt once and the parts leave FILE without the person doing anything; the palette is empty on that first start until the rebuild finishes, as on a first start. Favourites are matched by the part number, which comes from the file name, so they are untouched. Checked on a folder with the issue's sample: category FILE and description "FILE RIPO_joinyC_.dat" before, RIPO_joinyC_ for both after; the format 1 file was replaced by a format 2 file on the first start and reused on the next.

## The card names a size before the server is asked · 0.4.0 (notice.py)

The library card and the consent read "about an unknown size" until the person pressed Ask the server, although the archive's size is well known and changes slowly. `LAST_SIZE` holds the size `complete.zip` had at the last check, 146,853,687 bytes, and when the server has not been asked the card says "147 MB at the last check" and the consent "about 147 MB at the last check"; once the server answers, its own figure is shown and the button goes, as before. The consent itself is checked by address and licence only, so the words around the size can change without changing what a person agrees to. Checked in process: the card without a size and with 150,000,000 bytes.

## The fetch names the engine's version from one place · 0.3.0 (download.py)

The download's user agent was the literal `FormBlocks/0.2.0`, a version site that the release's hand bump of `CLAUDE.md`'s list did not name, so it would have gone on saying 0.2.0. It is now made from `app.__version__`, which the release bumps, so the library's server is told the version that is running. Checked in process: `FormBlocks/0.2.0` before the release commit, from the one site.

## An empty search inside a list answers the list · 0.3.0 (search.py)

`SPEC.md` 2.3 has the search cover every list, and with nothing typed a list is simply its parts. The search answered an empty query with no hits outside a category, so the parts palette had to fill Favourites, Recent and Hidden one `GET /api/parts/{name}` at a time. With no words and no number, a `within` list now answers its own parts in the list's order (newest first for Recent, as the settings keep them), each name once, moved numbers followed as in any hit, hidden parts still left out of the other lists; a name the library does not have is left out, as a search leaves it out. Printed parts are not filtered here: the person put them in the list. With words typed nothing changes. Checked in process on the 2026-10 library: `['3001', '3023', '3626bp01', '99999', '3001.dat']` answered 3001, 3023 (moved to 3023b) and 3626bp01 in that order; an empty query in Brick still gave 426 parts and an empty query over everything none.

## A fetch is used once it is done · 0.2.0 (service.py)

The folder named in settings is looked for before the fetched one, so a person who had pointed FormBlocks at a folder and then fetched the library kept working from the old folder. Fetching is the person's latest choice, so a successful fetch now clears the folder setting in the service and locates again; `status` then reports the source `fetched`, and the engine must write the cleared setting back to the settings file. A folder named by `FORMBLOCKS_LDRAW_DIR` still comes first, since the environment is set outside the app on purpose.

## Status says when a fetch or a build is running · 0.2.0 (service.py)

A second window or a command line started while the library is being fetched or indexed should say so rather than offer the library card again or wait without a word, and the status bar shows long work (`spec/SPEC.md` 0.4, 1.1). `status` now reports `fetching` and `indexing`, read from the same locks that keep each to one run at a time.

## One line per hit for the command line · 0.2.0 (search.py)

`./formblocks cli parts search "brick 2 x 4"` prints part number, description and category, one per line (`spec/SPEC.md` 2.8); the command itself belongs to the scaffold, but the line is the library's to define so the command line and any later exporter print the same thing. Fields are separated by a tab so a description with spaces stays one field, runs of spaces in the description are made one, and a moved number shows its new part's description and category with "(moved to 3023b)", so `3023` reads as the 1 x 2 plate it now is.

## Any colour number a model uses can be shown · 0.2.0 (colours.py)

`describe` never fails: a code the table defines is returned as it is; a direct colour `0x2RRGGBB` becomes its own value (`spec/LDRAW.md` "Direct colours"); any other number, including the obsolete blended range, becomes a neutral grey marked `defined: false`, so the "used in this model" row can show it with its number while the model keeps it unchanged (`spec/SPEC.md` 3.3). The format gives no edge for a direct colour (listed as not verified), so direct and unknown colours take `#333333`, the edge most library colours use. These stand-ins never join the swatches: the palette offers only what `LDConfig.ldr` defines.

## One index build at a time, for the library in use · 0.2.0 (service.py)

The window, the command line and an agent can all ask for the index at start-up; each used to start its own build of 25,000 headers. Builds now take one lock, and a caller that waited gets the index the first one built. A build that finishes after the person chose another folder is returned to its caller but not kept, so the service never answers with the index of a library it no longer uses. For the same reason `index_if_ready` offers the last saved index only when it was built from the folder now in use.

## A whole archive is not downloaded twice · 0.2.0 (fetch.py)

A person who cancels while the archive is being unpacked, or whose computer stops then, already has all 147 MB. A note beside the archive now records its address, size, SHA-256, date and `etag`, and the next fetch uses the archive again when the server still offers the same one (same `etag`, or the same date and size) and the file still has the recorded size and hash; otherwise the archive and its note are removed and the download starts afresh. The note goes with the archive when it is deleted after a good install or found bad.

## Favourites and recent parts a library update removed · 0.2.0 (index.py, service.py)

Favourites, recent and hidden parts are lists of numbers kept in the person's settings. `lookup` turns such a list into rows in the same order, each marked `in_library`; a number the current library no longer has comes back as a row with only its number and `in_library` false, so the palette can keep it listed, greyed, with "not in this library" (`spec/SPEC.md` 2.7) instead of dropping it from the person's list. A favourite whose part was moved shows its new description beside the old number.

## The person's category order and stars · 0.2.0 (index.py, service.py)

`spec/SPEC.md` 2.2 lets the person drag categories into an order of their own and star some, starred ones first. Both belong to the person's settings, not to the library, so the index takes them as arguments: starred categories first, then categories in the person's order, then any category the order does not name (one a library update brought) in alphabetical order, with no order at all giving plain alphabetical order. Names are compared without case, so a setting written before an update still applies when the library changes the case of a category.

## Check for an update · 0.2.0 (service.py)

`library.check_update` (`spec/SPEC.md` 17.5) asks the server for the archive's headers with one `HEAD` and compares them with the record of the last fetch. The `etag` decides when the server sends one; otherwise the date and the size together. Nothing is downloaded: an update is fetched only through `fetch` with consent, as the first fetch is. The release name cannot be known before the archive is opened, so the answer gives the server's date and size beside the installed release, for the person to judge.

## The public surface · 0.2.0 (__init__.py)

The engine imports from `library` and nothing deeper: the service, the consent record and the errors it must turn into answers (`NoLibrary`, `ConsentRequired`, `FetchError`, `Cancelled`), the typed records it passes on (`PartEntry`, `Hit`, `Colour`, `Resolved`, `Manifest`, `LibraryCheck`), the quality setting, and the address, licence, consent text and attribution the window shows. The package uses the standard library only and does not import the LDraw parser lane; when that parser lands, the header reader here can give way to it without the surface changing.

## One service object for the engine · 0.2.0 (service.py)

The scaffold's engine needs one thing to hold, so `LibraryService` keeps the located library, its resolver, index and colour table and hands out each on demand; it imports nothing from the web framework or any other app module and takes the data folder, the folder setting, the quality and, for checks, the environment as arguments. Every command that needs a part raises `NoLibrary` when none is installed, which the command layer turns into the answer `spec/SPEC.md` 1.3 asks for. `status` gathers what the library card, the Library preferences page and `app.state` show; `card` asks the server for the size only when called, since the library card shows the size reported at that moment and the specification allows no other network use. A located folder that has gone missing is looked for again, so the library card comes back (17.4).
Only one fetch runs at a time, and after a fetch the library is located afresh, which drops the old index, resolver and colours. The index is kept in memory once opened; `index_stale` and `rebuild_index` let the engine rebuild in the background when a person's own folder changes and swap the new index in only when it is complete, and `index_if_ready` gives the last saved one meanwhile (2.7). The colour table is read again when `LDConfig.ldr` changes size or time.

## A part moved into the sub-parts keeps its folder · 0.2.0 (index.py)

Seven files in the whole library are moved not to another part but to a sub-part, written `~Moved to s\2421a`. Taking only the last name made `2421a.dat` point at itself and others at a part of the wrong name. The target now keeps its folder (`s/2421a`), so it is never mistaken for a part number; such a target is not in the index, and `follow` then returns the moved file itself, which is not listed and is found only by its exact number. Of the 1,163 moved files, 990 lead to a plain part, 162 to an obsolete one, four to aliases or physical colour parts, and these seven to sub-parts; 49 are chains, such as 100 to 3665 to 3665a.

## Sticker shortcuts count as printed · 0.2.0 (index.py)

On the whole library 123 parts in the `Sticker Shortcut` category, such as windscreens and boat sections "with ... Stickers", were shown with the plain shapes because only the exact category `Sticker` and the singular word were tested. Any category that starts with `Sticker`, the plural, and `Decorated` now mark a part as printed. Parts whose number ends in a `p` code but whose description names only a colour (a horse with a dark brown bridle, a car base with red wheels) stay plain: they are assemblies in other colours, not decorations. After the change 12,611 of the 20,342 listed parts are printed, and the palette's 83 categories hold 7,731 plain parts.

## A word index for search on every keystroke · 0.2.0 (wordindex.py, index.py, search.py)

Testing every part for every query took about 250 ms on the whole library, too slow for a list that filters on each keystroke (`spec/SPEC.md` 2.3). Each listed part's words now go into two maps from word to part numbers, one for descriptions and one that adds keywords, category and the number, with the words kept sorted so a prefix is a binary search and a short walk. A query intersects the sets of its words, longest word first so the sets shrink early, and numbers are found the same way in a sorted list. The maps are built once per index, in about 0.2 s, the first time a search needs them. On the whole library, queries now take 1 to 30 ms, and every query tried returned the same description and keyword matches as the full scan it replaces.

## A size is one word · 0.2.0 (searchtext.py)

Run against the whole library of 9 November 2026, `tile 2 x 2` listed `Tile 2 x 3` first: with `2`, `x` and `2` as three loose words, any tile with a 2 anywhere in its size matched and the shortest won. A size is now one word, `2x2`, on both sides, and a typed size matches a part's size when it is equal or the part's size continues it (`2x4` reaches `2x4x3`). While the person is still typing, `brick 2` reaches every size that starts with 2 and `brick 2 x` every `2x` size, so the list keeps narrowing on each keystroke instead of emptying. After the change, `tile 2 x 2`, `slope 45 2 x 2` and `plate 1 x 2` list only parts of that size, and `brick 2 x 4` still lists 3001 first.

## The fetch: consent, download, unpack, swap, record · 0.2.0 (fetch.py)

`fetch_library` refuses to start without a `FetchConsent` that names the one address and the licence exactly as the library card shows them, which is how `spec/SPEC.md` 17.5 describes the consent argument; deciding that an agent may not give it belongs to the engine's command layer, which knows who is asking. Nothing is bundled and nothing else is fetched. The archive goes to `<data>/library/download/`, is unpacked into a fresh `staging-` folder beside the library, and must then be a complete library (`parts`, `p`, `LDConfig.ldr`) before it replaces anything. The old folder is moved aside, the new one moved into place, and only then is the old one removed, so at every moment there is one whole library on disk or the old one is still where it was. Leftover `staging-` and `old-` folders from a crash are removed at the next fetch.
The record is written after the swap with the release read from the unpacked files. The archive is deleted after a good install, since 147 MB kept for nothing is a cost to the person and the record keeps its SHA-256; it is also deleted when it proves bad, and kept when the person cancels while unpacking. `install_archive` is separate so an archive obtained another way, such as a later mirror of one named release, goes through the same checks and bookkeeping.

## Unpacking safely · 0.2.0 (unpack.py)

The whole archive is checked before one byte is written, so a bad archive leaves nothing behind: an absolute name, a drive letter, a `..` or a `:` in any component, a NUL, a symbolic link or any other non-regular entry, a name repeated in another case (which would collide on a case-insensitive disk), more than 100,000 entries, an entry over 64 MiB, a total over 2 GiB, or an entry that expands more than 200 times are all refused. Today's archive has 37,448 entries and expands to about 620 MB, so the bounds leave room for growth while stopping a zip bomb. While writing, each file is opened with exclusive creation, its real path must stay under the target, and its bytes are counted against what it declared and against the bounds; a bad checksum stops the unpack. The single top folder `ldraw/` is dropped so the target is itself the library root. The archive's own tools are unpacked as files like everything else and never run.

## Downloading with resume · 0.2.0 (download.py)

The standard library's `urllib` is enough and honours the system's proxy settings, so no HTTP dependency is added to a package that must stand alone. `probe` asks with `HEAD` for the size, `last-modified`, `etag` and whether ranges are served, so the library card can show the size the server reports at that moment (`spec/SPEC.md` 1.3). The archive is written to `complete.zip.part` with a small state file holding the address, `etag`, `last-modified` and size. A later call with the same address asks for the rest with `Range` and `If-Range`, so a changed archive comes back whole (200) and replaces the part instead of being appended to it; a 206 that starts anywhere else, or a 416 for a part that is not the whole, throws the part away so the next try starts clean. Interruption, cancellation and a short body all leave the part in place for resuming.
Only `https` is accepted, the archive is capped at 1 GiB both by its announced length and by the bytes actually read, and the SHA-256 is taken over the finished file, so a resumed download is hashed exactly like an unbroken one. Progress is reported per mebibyte; cancelling is a `threading.Event` checked between blocks.

## The record of a fetch · 0.2.0 (manifest.py)

`<data>/library/manifest.json` holds what `spec/LDRAW.md` "What FormBlocks records" lists: the address, the byte count, the server's `last-modified` and `etag`, the SHA-256 of the archive as received, the release name and the time of the download, plus the folder it was unpacked into and its number of entries. It is plain indented JSON so a person can read it, written beside its name and moved into place so it is never half written. Unknown keys are ignored on reading, so a later FormBlocks can add fields without breaking an earlier one.

## Search and its ranking · 0.2.0 (search.py)

The ranks are those of `spec/SPEC.md` 2.3: the exact part number, then numbers that start with what was typed, then parts whose description holds every word, then parts that match only once keywords, category and number are added; within a rank the shorter description (runs of spaces counted as one) and then the natural number order. Only a query with no space is tried as a number, and `3023.dat` counts as `3023`. Files the palette does not list (moved, alias, obsolete, third-party, physical colour) are found only by their exact number, and a moved file's hit carries its final target's description so the palette can show the pointer. Printed parts are left out unless asked for, except on an exact number.
`within` limits a search to Favourites, Recent or Hidden, which the settings hold, and `exclude` takes out parts the person hid; an empty query with a category lists that category in natural order. Keywords that give another catalogue's name and number are searchable as written, as `spec/LDRAW.md` asks, so a prefix such as `brick` also reaches them, but only in the last rank.

## The index saved once, rebuilt when the library changes · 0.2.0 (indexstore.py)

Reading 25,000 headers takes seconds, so the index is built once and saved as `<data>/library/index/index-<key>.json`, with the release name inside. The key is a SHA-256 over the library's path, the name, size and modification time of every file in `parts`, and the size and time of `LDConfig.ldr` and of the `parts/s`, `p`, `p/8` and `p/48` folders. Every file a release changes gets a new time, so a new update always gives a new key, and so does a file the person adds to their own library, which a key made of the release name alone would miss. Listing the folder with its times costs a fraction of reading the files.
The file is written beside its final name and moved into place, so a crash never leaves half an index; older index files are removed only after the new one is in place, and `latest_saved` lets the palette keep working from the old index while a new one is built (`spec/SPEC.md` 2.7). Entries are stored as rows under one list of field names; a file with another format number or other fields is ignored and rebuilt.

## The parts index · 0.2.0 (index.py)

The index holds one entry per file directly in `parts`: number, file, description as written, category, keywords, `!LDRAW_ORG` type, qualifiers and update, author and licence (the palette shows the last two, `spec/LDRAW.md`), a kind and a printed flag. Sub-parts in `parts/s` and primitives in `p` are not entries at all, since they are never listed or searched (`spec/SPEC.md` 2.2); a file in `parts` whose own type says sub-part or primitive is kept with that kind and never listed. The kind decides what the palette lists: only plain parts. Moved, alias (`=` or the `Alias` qualifier), physical colour (`_` or the qualifier), third-party (`|`, `~|`) and obsolete (`~`) files stay in the index so an exact number still finds them.
A moved file's target is the file its one type 1 line names, else the last word of `~Moved to`; chains are followed to the end with a guard against loops, and `follow` returns the final part, so picking `3023` picks `3023b`. "Printed" has no definition in the specification; we take a description word `Pattern`, `Print` or `Sticker`, or the `Sticker` category, so the palette's switch has something to act on, and leave the rule open to refinement. Headers are read by eight threads because the work is mostly waiting on the disk; progress is reported every 500 files. Parts in a category are ordered by natural description order, then number.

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

The order is FormBlocks' own from `spec/LDRAW.md` "Looking a file up": the blocks of the same MPD document, the folder of the model being opened (only for references made from the model's own files), `parts`, `p`, `models`, and otherwise not found. A full path is honoured only from a model's own files, in the model-folder slot, because the format allows one and a library file never needs one. Each folder is listed once and kept as a lower-case map, so `S\3001S01.DAT` finds `parts/s/3001s01.dat` on a case-sensitive disk without a directory walk per lookup; `clear()` drops the maps when the library changes. `..` is refused inside the library so a reference can never leave it, and allowed from the model folder, where a model may point at a neighbour.
The quality setting follows the forum use the specification records [F-RES]: `low` puts `p/8`, `high` puts `p/48` ahead of `p` for plain names only, never both, and a name written with `8\` or `48\` is always looked up as written. The specification keeps this pass at the first use only, so `standard` is the default and is exactly that behaviour; `cache_tag` names the quality so a mesh cache can key on it as the specification asks of a later low-detail setting. A missing reference is remembered so it is reported once.

## Finding a library already on the computer · 0.2.0 (locate.py)

A folder is complete when it holds `parts`, `p` and `LDConfig.ldr`, matched in any case, as `spec/SPEC.md` 1.3 and `spec/LDRAW.md` "A library the person already has" say; `parts/s`, `p/8`, `p/48` and `models` are reported but not required. A folder whose child `ldraw` is complete is accepted too, because people often point at the folder they unzipped into. Places are tried in this order: the folder named in settings, then `FORMBLOCKS_LDRAW_DIR`, then the folder FormBlocks fetched into (`<data>/library/ldraw`), then a short list of usual places. The specification names no usual places, so that list is our own and holds only folders called `ldraw` or `LDraw` in the home folder, its `Documents`, and the shared data folders of each system.
When the person named a folder by setting or by the environment and it is incomplete, the search stops there and says what is missing, rather than quietly using another library the person did not choose. Every place tried is reported with what it lacks, for the library card.

## A header reader of our own · 0.2.0 (headers.py)

The full LDraw parser is another lane's work and is not imported here yet, so this module reads only what the index needs: the first line as the description, `Name:`, `Author:`, `!LDRAW_ORG` split into type, qualifiers and update, `!LICENSE`, the first `!CATEGORY`, every `!KEYWORDS` entry, and the file named by the first type 1 line, which is all a "moved to" file holds. It stops at the first drawing line and reads at most 64 KiB, because a header never needs more and 25,000 files must be read quickly. A leading byte order mark is dropped and bad bytes are replaced, as `spec/LDRAW.md` asks of the reader. The type 1 file name is everything after the fourteenth token, so a name with spaces survives.

## One spelling for a file reference · 0.2.0 (names.py)

A type 1 line may write `s\3001s01.dat`, `S/3001S01.DAT` or `"s\3001s01.dat"`, and all mean one file because names are case-insensitive and both slashes are separators (`spec/LDRAW.md`, "Text and line structure"). Every other module compares references only after `normalise_reference`, which lower-cases, turns either slash into `/`, drops quotes and leading separators of a relative name, and keeps a drive letter or a leading slash so an absolute path is still known as one. The part number is the last component without `.dat`.

## Consent and attribution as data · 0.2.0 (notice.py)

The window shows the library card, so the engine hands it the address, the size, the licence, the consent sentence and the attribution as one plain dictionary instead of letting the window write its own wording. The sentences are copied from `spec/SPEC.md` 1.3 and `spec/LDRAW.md` "The attribution FormBlocks shows" word for word. The size is filled in from what the server reports when asked, rounded to whole megabytes, so the 146,853,687 bytes of 9 November 2026 read "about 147 MB" as the specification shows. No size is stored, because the archive changes with every release.
