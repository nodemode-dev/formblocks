---
name: parts-list-rows
description: Explains how FormBlocks's parts list is counted in the engine and drawn in the window's Parts tab, whose rows are patched in place by key in a windowed list and asked for again only when the counts can have changed. Use when changing the parts list, its row key, scopes, CSV, the Parts tab, the model tree's or Steps tab's windowed lists, or when a list flickers, scrolls by itself, shifts its layout or asks the engine too often.
---

# The parts list's rows

Load `sub-skills/laws-and-logs/SUB-SKILL.md` first; this is law 2 (zero DOM flash) applied to a list that may hold thousands of rows. Reasons are in `backend/HASHOUT_LOG.md` ("The parts list is tallied with the placements that hold each pair", "parts.list answers what the Parts tab needs") and `frontend/HASHOUT_LOG.md` (the 0.4.0 entries on the Parts tab, `RowScroller` and the windowed lists).

## The engine counts

- `backend/app/doc/partslist.py`: `span(doc, scope)` gives the submodel and the steps a scope covers (`model`, `submodel`, `step` up to the step shown, `this_step`); `tally` walks those steps and records, for every part and colour, the count and the placements of that submodel that hold it (a use holds every part inside it); `rows` labels each pair from the library, merges a "moved to" stub into the row of the part it points to with `movedFrom`, keeps an alias under its own number, and puts missing parts first; `table_text` writes the CSV of `SPEC.md` 13.3 (byte order mark, CR LF, quotes doubled, an apostrophe before a cell starting with `=`, `+`, `-`, `@`, a tab or a carriage return).
- `backend/app/cmd/commands/info.py`: `parts.list` and `parts.list_save` read those through one helper, so the window, the CSV and an agent get the same rows. Each row's `key` is number, colour and `part` or `use`: stable for the life of the open model, which is what lets the window patch rows.
- `backend/app/services/model_info.py` still makes `model.info`'s `csv` and `cli parts list` its own way (a moved part under the number the file wrote, no byte order mark). Moving it onto `partslist` is open work.

## The window draws

- `frontend/src/ui/parts-list.ts` writes the whole Parts panel once when the shell mounts: controls, the note over the list, the list, and the foot with scope, missing count and total, each in its final layout before the first paint.
- `RowScroller` (`frontend/src/ui/parts-list-scroller.ts`) is the windowed list the tree and the Steps tab use too. A scroller of fixed size holds a canvas as tall as every row; only rows in view plus four each side have nodes, placed with a transform. Nodes are kept by `key` and reused: `setItems(rows)` with a new answer repaints the rows whose data changed through `update` and never rebuilds the list; the current row follows its key.
- Sorting and the filter work on the rows the window has (a choice of view, not of data); a missing part stays first whatever the sort.
- Rules learned from layout shift recordings, each a defect when broken: snapping happens on invisible marks reused by index, never on rows, so a sort cannot scroll the list; a node let go waits two animation frames before it is reused for another key, so a row with `auto` columns never moves its box; the canvas's slack is taken from the view's exact height and rounded up, so the last row ends whole; the part number has a fixed column (`--num-w`), so the swatch and colour name never move when a number changes width.

## When the window asks again

The engine bumps the revision for a selection or a step shown, not only for a change. The Parts tab keeps a key of what its counts depend on (`want()`): its own count of edits from the document store's change records (a reset, a submodel change, a placement added, changed or removed), the step shown only for the two step scopes, the submodel being edited (it decides `selectable`), the scope, the submodel switch and the library index's readiness. It asks `parts.list` only when that key changed and the tab is shown, one request at a time with the newest wanted state queued, and keeps the old rows while an answer is on its way. Selection is painted from the store with no request, and a selection made elsewhere scrolls the list by the least amount to the first row that holds it.

## Changing it

1. Change the engine's rows in `partslist.py` and keep `key` stable; a new field goes into `rows` and the command's summary, then `./formblocks agents sync`.
2. Paint a new field in the row's `update` with the `ui/dom.ts` setters, into a node the row template already has. Never add a node after first paint, and never call `setItems` with rows built from anything but the engine's answer.
3. A new dependency of the counts goes into `want()`; anything else must not cause a request.
4. Check headless on a large model (2,000 placements): count `parts.list` requests while clicking rows, placing and walking steps; scroll, sort, filter and change scope with a `PerformanceObserver` on `layout-shift`, under 4x CPU and network throttling (`sub-skills/verify/SUB-SKILL.md`). Every shift entry without recent input is a defect.
