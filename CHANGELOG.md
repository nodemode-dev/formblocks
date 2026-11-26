# Changelog

## v0.1.0 · 2026-11-26

The first version holds the clean-room specification and no code. The repository is private until 13 December 2026.

- `spec/SPEC.md`: what a person can do with FormBlocks and what they see, feature area by feature area, from the window's regions to saving a picture of the view. Every rule names a public source or says it is our own design, and every feature says how it is reached from the command line and the MCP tools. A closing section describes what later plans will build: instruction pages, photoreal rendering, stability analysis, a part designer, further connection kinds and flexible parts.
- `spec/LDRAW.md`: how FormBlocks reads and writes the LDraw format and uses the LDraw parts library, each statement checked on ldraw.org on 26 November 2026, with what could not be confirmed listed apart. It also defines the few lines FormBlocks adds to its own files: step names and the `.fblk` project state.
- `spec/CONNECTIONS.md`: FormBlocks' own connection model. Studs and anti-studs are derived from a part's own geometry; the snapping rule, the Stud, Plate and Fine grid steps, the overrides file and the overlap check are defined; three official parts are worked through the rules by hand.
- `spec/NAMES.md`: the names FormBlocks uses for its own features. `spec/PROVENANCE.md`: the clean-room statement and the 61 public sources the specification was written from.
- No brick building program, its files, source code, help text, artwork, part data or connection data was opened or copied to write any of it.
- Not in this version: the app. Its scaffold comes from FormAnything's template in 0.2.0.
