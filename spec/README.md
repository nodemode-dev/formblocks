# spec

This folder is the clean-room specification of FormBlocks 0.x. It says what a person can do with the app and what they see, as outcomes. It was written in 0.1.0, before any code existed; from 0.2.0 it is kept in line with what is built, so where the code and this folder differ one of them is changed, by hand and in its own commit. The code is written from these files and from nothing else that describes another program.

## The six files, in reading order

The folder holds six files, this page included: one page about the folder and five that specify.

| File | What it holds |
| --- | --- |
| `README.md` | This page: what the folder is, the order to read it in, and the rule it keeps. |
| `NAMES.md` | The names FormBlocks gives its own features, tools and panels, used by every other file. |
| `SPEC.md` | The functional specification: each feature area, what the person does, what they see, the rules, the edge cases, and how the same feature is reached from the command line and the MCP tools. Every line carries a source id or says "our own design". Where a rule's mechanics are elsewhere it points to the file that holds them. |
| `LDRAW.md` | How FormBlocks reads and writes the LDraw file format and uses the LDraw parts library, including the lines FormBlocks adds to a file of its own (step names and the `.fblk` project state). |
| `CONNECTIONS.md` | The connection model: connector kinds, how they are derived from a part's own geometry, the snapping rule's mechanics, the grid fallback and the overlap check, with worked examples. |
| `PROVENANCE.md` | The numbered list of public sources the other files were written from, with addresses, kinds, the date read and what each one established, and the table that maps the source keys of `LDRAW.md` and `CONNECTIONS.md` to those numbers. |

Where two files speak of the same thing, `SPEC.md` decides what the person sees, `CONNECTIONS.md` decides how connections and snapping work, `LDRAW.md` decides what the LDraw format and library are, and `NAMES.md` decides what things are called.

## The rule

Everything in this folder is written from public material only: help and manual pages that are public on the web, public reviews and tutorials, public forum threads, tables of contents of published books, and the LDraw documentation and library. No brick building program, its files, its source code (open or closed), its help text, artwork, part data or connection data was downloaded, opened, run, decompiled or copied to write it. Behaviour learned from a public page is written here in our own words as an outcome a person can observe, and the page is listed in `PROVENANCE.md`.

`PROVENANCE.md` is the only file in this folder that names another product or company. `SPEC.md` refers to sources by their id, such as `[S13]`; `LDRAW.md` and `CONNECTIONS.md` use short keys, such as `[FF]`, which `PROVENANCE.md` maps to the same ids.

A change to the specification keeps the rule: a new line names a source already in `PROVENANCE.md`, adds a new public source there with the date it was read, or says it is our own design (`[our own design]` in `SPEC.md`, `[ours]` in `LDRAW.md`, and no key in `CONNECTIONS.md`).
