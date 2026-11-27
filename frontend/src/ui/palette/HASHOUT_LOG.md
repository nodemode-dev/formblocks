# Parts and colour palettes · HASHOUT log

Why the two palettes are the way they are. Newest entry first.

## Four glyphs of the palette's own beside the window's icon set · 0.3.0 (glyphs.ts)

The palettes use the window's icons where they exist (search, close, eye, eye with a stroke, back) through `icon()` from `ui/icons.ts`, and draw four of their own in the same 24 unit, 1.6 stroke, `currentColor` form: the favourite star (one five-pointed star whose fill is switched by CSS, so a starred part needs no second drawing), the drag grip of a category row, three squares of growing size for the thumbnail size switch, and a framed picture for the printed parts switch. They live in this folder because `ui/icons.ts` belongs to the shell's lane; `glyph()` looks in this folder first and falls back to `icon()`, so the shell can move these four into `icons.ts` later without a change to any caller.

## Every word of both palettes lives in one module · 0.3.0 (strings.ts)

The palettes show a few dozen sentences: list names, button labels, the empty, loading and no-library states, the suggestions of `SPEC.md` 2.3 when nothing matches, and the colour palette's group and hue names. They are all in `strings.ts`, so a later translation or a wording review reads one file, and no module builds a sentence out of fragments of another. Counts and numbers are functions there too, so "1 part" and "1,204 parts" are decided in one place. The group names follow `SPEC.md` 3.1 (solid, transparent, chrome, pearl, metallic, rubber, and the material finishes named together as glitter, speckle and fabric), and the hue names follow the engine's `hue` field.
