# Parts and colour palettes · HASHOUT log

Why the two palettes are the way they are. Newest entry first.

## Favourites, recent, hidden parts and the category order are the engine's settings · 0.3.0 (prefs.ts)

`SPEC.md` 2.4 says these lists belong to the person and are the same for every model, and the engine keeps them in `settings.json` under `favourite_parts`, `recent_parts`, `hidden_parts`, `category_order` and `starred_categories`. `PaletteSettings` reads them with `GET /api/settings` and writes a change with `PUT /api/settings`, sending only the lists that changed and always the whole list, which is what the engine's checks expect. A star shows at once: the local copy changes and the listeners hear it before the request goes, and writes never overlap, so two quick stars become two ordered writes and the second carries both. The engine's answer is taken as the truth only when nothing newer is waiting; a refused write says why in the status bar and reads the settings again, so the star goes back to what the engine holds. New favourites and hidden parts go to the front of their list and the recent list keeps thirty, newest first (`SPEC.md` 2.4). Names are compared without case, as the engine compares them.

The engine does not add to `recent_parts` itself, and the palette learns of a pick, not a placement, so a part counts as recent when it is picked in the palette. `SPEC.md` 2.4 says "the last thirty parts placed"; the engine's `part.place` command should push the name instead, and then the palette's own push can go.

## Typing waits a beat, and only the newest answer is drawn · 0.3.0 (latest.ts)

`SPEC.md` 2.3 asks that the list filter on every keystroke. Sending a request per key would queue a dozen searches behind each other on a slow engine and draw each in turn, so the box waits a short pause (the palette uses 120 ms, under the point where a person notices) and sends only what is typed then. Requests that are already out cannot be called back through the `get` the shell provides, which takes no signal, so each one carries a ticket from `Latest`: an answer whose ticket is no longer the newest is thrown away unread. That is what "the previous request dropped" means here, and it also keeps an older, slower answer from painting over a newer one. Enter flushes the pause so a person who types and presses Enter picks from the answer to what they typed.

## The engine's answers are read once, leniently, into plain shapes · 0.3.0 (types.ts)

The palettes reach the engine only through the `get` and `put` the shell hands them, which answer `any`. `types.ts` turns each answer into one plain shape the rest of the folder trusts: a search page (`total`, `offset`, hits with `moved_to` read as `movedTo`), categories in the order the engine gives (it applies the person's order and puts starred categories first), a part's details with its description's runs of spaces made one (`SPEC.md` 2.3), colours without the two special numbers 16 and 24 (the engine marks them `swatch: false`, `SPEC.md` 3.2), and the library's status. A missing or wrong field becomes an empty value instead of an exception, so a newer engine that adds fields or an older one that lacks one does not break a panel. A refusal with status 409 is the engine's way of saying no library is installed, and 404 that a part is not in this library; two small tests name them so no module compares numbers.

## Four glyphs of the palette's own beside the window's icon set · 0.3.0 (glyphs.ts)

The palettes use the window's icons where they exist (search, close, eye, eye with a stroke, back) through `icon()` from `ui/icons.ts`, and draw four of their own in the same 24 unit, 1.6 stroke, `currentColor` form: the favourite star (one five-pointed star whose fill is switched by CSS, so a starred part needs no second drawing), the drag grip of a category row, three squares of growing size for the thumbnail size switch, and a framed picture for the printed parts switch. They live in this folder because `ui/icons.ts` belongs to the shell's lane; `glyph()` looks in this folder first and falls back to `icon()`, so the shell can move these four into `icons.ts` later without a change to any caller.

## Every word of both palettes lives in one module · 0.3.0 (strings.ts)

The palettes show a few dozen sentences: list names, button labels, the empty, loading and no-library states, the suggestions of `SPEC.md` 2.3 when nothing matches, and the colour palette's group and hue names. They are all in `strings.ts`, so a later translation or a wording review reads one file, and no module builds a sentence out of fragments of another. Counts and numbers are functions there too, so "1 part" and "1,204 parts" are decided in one place. The group names follow `SPEC.md` 3.1 (solid, transparent, chrome, pearl, metallic, rubber, and the material finishes named together as glitter, speckle and fabric), and the hue names follow the engine's `hue` field.
