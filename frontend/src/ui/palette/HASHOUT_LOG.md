# Parts and colour palettes · HASHOUT log

Why the two palettes are the way they are. Newest entry first.

## Every word of both palettes lives in one module · 0.3.0 (strings.ts)

The palettes show a few dozen sentences: list names, button labels, the empty, loading and no-library states, the suggestions of `SPEC.md` 2.3 when nothing matches, and the colour palette's group and hue names. They are all in `strings.ts`, so a later translation or a wording review reads one file, and no module builds a sentence out of fragments of another. Counts and numbers are functions there too, so "1 part" and "1,204 parts" are decided in one place. The group names follow `SPEC.md` 3.1 (solid, transparent, chrome, pearl, metallic, rubber, and the material finishes named together as glitter, speckle and fabric), and the hue names follow the engine's `hue` field.
