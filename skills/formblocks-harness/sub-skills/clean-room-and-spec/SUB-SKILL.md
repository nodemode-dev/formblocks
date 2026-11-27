---
name: clean-room-and-spec
description: Keeps FormBlocks clean room and spec/ the authority over its behaviour. Use before changing what the app does, when a task and spec/ disagree, when adding a source or a rule to spec/, when tempted to look at another brick program or its data, or when deciding where code may be copied from.
---

# The clean room and spec/

FormBlocks is written from its own specification and the public LDraw documentation, and from nothing else that describes another program. That is what lets it be Apache-2.0 and free of anyone else's claims. The rules below are absolute; `CLAUDE.md` states them and this page says how to work with them.

## What may be read

| May be read | May not be opened, fetched, quoted or copied |
| --- | --- |
| `spec/` in this repository | The source, binaries, data, project files or connection data of any brick building program or CAD product |
| The public LDraw documentation on ldraw.org, and official library files for their geometry | Their help text, manuals and artwork, beyond what `spec/PROVENANCE.md` records as already read for outcomes |
| The Apache-2.0 family apps: FormCAD, FormVis, FormSculpt, FormDeck, form.ext-registry, and form.ext's `contract/`, `sdk/` and `templates/` | Any GPL family repository (FormAnything's app folders, formsubstrate, formslot, formMCP, formskills, formportal, formcompiler, formadaptor, the rest of form.ext) |

The pages `spec/PROVENANCE.md` lists were read once for outcomes; do not go back to them for wording. Never name another vendor's product in code, identifiers, commands, MCP tools or interface text; other products are named only in `spec/PROVENANCE.md`, the README's "instead of" line, the trademark notice and the registry's `alt_of` field.

## spec/ decides

| File | Decides |
| --- | --- |
| `spec/SPEC.md` | What the person can do and see: each feature area, its rules, edge cases and commands. Section 21 is the command catalogue at a glance. |
| `spec/LDRAW.md` | How LDraw files and the library are read and written, and FormBlocks' own `!FORMBLOCKS` lines. |
| `spec/CONNECTIONS.md` | Connector kinds, deriving them, snapping, the grid fallback, the overlap check, adding a kind. |
| `spec/NAMES.md` | What FormBlocks calls its own tools and panels. Use these names in code and interface text. |
| `spec/PROVENANCE.md` | The numbered public sources, the date each was read and what it established. |

Where a plan, a task or the code differs from `spec/`, `spec/` is right. A command id comes from the specification: when a task names an id and section 21.2 already reserves another for the same thing, the catalogue uses the reserved id and the hashout log says so.

## A change of behaviour starts in spec/

1. Find the section the change belongs to. If the change contradicts it, stop and say so to the owner; do not change behaviour quietly.
2. Write the change into `spec/` first, by hand, in its own commit: the rule as an outcome the person can observe, ending in a source id already in `PROVENANCE.md`, a new public source added there with the date read, or `[our own design]` (`[ours]` in `LDRAW.md`; no key in `CONNECTIONS.md`).
3. A new command joins the table of section 21.2 with its kind in the same change that adds it to the catalogue (`sub-skills/add-command/SUB-SKILL.md`).
4. Then change the code to match, and log the reason in the `HASHOUT_LOG.md` beside the code.
5. When the code was right and `spec/` was stale, correct `spec/` in its own commit and say which line was wrong.

## Facts that are easy to get wrong

- -Y is up in LDraw, and every number a person types, sees, or passes to the command line or an MCP tool is on the LDraw axes (`spec/SPEC.md` 0.2). The one conversion to the window's +Y-up scene lives in `backend/app/mesh/scene.py`.
- A saved model holds references to parts, never a part file's own lines.
- The parts library is fetched only after the person's consent and is never bundled (`sub-skills/parts-library-and-scratch/SUB-SKILL.md`).
- Connection data is derived from the parts' own geometry; no list may be copied from another program's connection data (`spec/CONNECTIONS.md`, "What a later kind must do first").
