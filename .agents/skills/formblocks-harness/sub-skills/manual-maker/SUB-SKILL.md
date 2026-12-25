---
name: manual-maker
description: Maps the code that makes FormBlocks' building manuals - the engine package that fits, arranges and draws pages, the preview the Manual workspace shows, the HTML writer and the FormDesign document, and how FormDesign is found. Use when changing a manual style, a page element, its places or sizes, details, notes, the preview, manual.html, the FormDesign document or connection, or when the preview, the web page and the PDF disagree.
---

# The manual maker

Load `sub-skills/laws-and-logs/SUB-SKILL.md` first. One laid out book is made in the engine and shown three ways: in the Manual workspace, as `manual.html`, and as a FormDesign document. When two of them differ, the fault is in a writer, never to be cured by moving things in the layout. What a page holds is decided in `spec/SPEC.md` 19.5 to 19.5c.

## From steps to pages

| Order | Module in `backend/app/manual/` | Does |
| --- | --- | --- |
| 1 | `book.py` | The steps, their parts and their submodels as rows |
| 2 | `explode.py` | Which parts are pulled out, along which join |
| 3 | `geometry.py`, `fitting.py` | What a picture will show, from the parts' real shapes, and the scale at which it fills its room |
| 4 | `measure.py`, `arrange.py` | Text widths; where boxes, details and notes go so that nothing covers the model |
| 5 | `pages.py` | `paginate`: every page as a list of items in points |
| 6 | `maker.py`, `drawing.py` | Which pictures are needed, asked of the window in a queue, kept in `manual_cache` by what they show |
| 7 | `html.py`; `formdesign_doc.py`, `formdesign_look.py`, `formdesign.py` | The writers |

`styles.py` holds the 14 styles, `custom.py` the person's own and every value's limits (`manual.layout_options` answers them). The layout kept in the model is `backend/app/doc/manual_layout.py`, one `0 !FORMBLOCKS MANUAL` line for each submodel. The commands are `cmd/commands/manual.py`, `manual_layout.py`, `manual_look.py`, `manual_details.py`, `manual_preview.py` and `manual_formdesign.py`; the pictures of a preview come from `routers/manual.py`.

## Items

A page is a flat list drawn in order: `rect`, `ellipse`, `line`, `arrow`, `image`, `text`, each with `el`, the page element it belongs to, and on step pages `step` and `submodel`. Colours are roles of the style's palette. A new kind of item needs a drawing in all three places: `frontend/src/ui/manual/page.ts`, `html.py` and `plain` in `formdesign_doc.py`. An item FormDesign cannot take is left out and named in `warnings`, never dropped in silence.

## The workspace

`frontend/src/ui/manual/`: `book.ts` keeps the preview, `page.ts` draws a page and patches it in place, `mover.ts` drags and sizes, `panel.ts` and `controls.ts` are the look, `thumbs.ts` the small pages, `export.ts` and `print.ts` saving. A drag moves the node at once and sends one command when it is let go; the engine then answers the page laid out again. Pictures are fetched with the window key and kept by their id, which never changes its content.

## FormDesign

`backend/app/services/formdesign_link.py` finds it (the setting, `FORMBLOCKS_FORMDESIGN`, the one that is open, the installed app, a source folder, the PATH), says what is wrong in a sentence, and opens documents. Never write over a document that is not byte for byte the one FormBlocks wrote last. Finding was tried with stand-ins on Linux only: say so when you change it.

## Checking

Make the 14 styles of one model in `corner` and in `front` and look at a page of each. Compare one page with a detail, a note and a moved box in the workspace, in the browser and in the PDF. Measure a style change without new pictures: it should answer well under a second. Then an empty model, one part, one step, and a step with many kinds of part.
