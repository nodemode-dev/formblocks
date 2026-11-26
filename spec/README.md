# spec

This folder is the clean-room specification of FormBlocks 0.x. It says what a person can do with the app and what they see, as outcomes, before any code exists. The code is written from these files and from nothing else that describes another program.

## The files

| File | What it holds |
| --- | --- |
| `SPEC.md` | The functional specification: each feature area, what the person does, what they see, the rules, the edge cases, and how the same feature is reached from the command line and the MCP tools. Every line carries a source id or says "our own design". |
| `PROVENANCE.md` | The numbered list of public sources the specification was written from, with addresses, kinds, the date read and what each one established. |
| `NAMES.md` | The names FormBlocks gives its own features, tools and panels. |
| `LDRAW.md` | How FormBlocks reads and writes the LDraw file format and uses the LDraw parts library (written in its own lane). |
| `CONNECTIONS.md` | The connection model: connector kinds, how they are derived from a part's own geometry, and the snapping rule (written in its own lane). |

## The rule

Everything in this folder is written from public material only: help and manual pages that are public on the web, public reviews and tutorials, public forum threads, tables of contents of published books, and the LDraw documentation. No brick building program, its files, its source code (open or closed), its help text, artwork, part data or connection data was downloaded, opened, run, decompiled or copied to write it. Behaviour learned from a public page is written here in our own words as an outcome a person can observe, and the page is listed in `PROVENANCE.md`.

`PROVENANCE.md` is the only file in this folder that names another product or company. The other files refer to sources by their id, such as `[S13]`.

A change to the specification keeps the rule: a new line names a source already in `PROVENANCE.md`, adds a new public source there with the date it was read, or says "our own design".
