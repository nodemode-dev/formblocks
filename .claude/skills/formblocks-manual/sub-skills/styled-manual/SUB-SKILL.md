---
name: styled-manual
description: "Makes a good instruction manual with FormBlocks' own manual maker instead of this pack's scripts: choosing a style and view, sizing and placing the picture, parts box and step number, giving single steps their own view, magnified details and short notes, previewing pages, and opening the result in FormDesign. Use when the person wants a manual in one of the app's 14 styles or their own look, an editable FormDesign document, detail callouts or notes, or wants to see and change the pages in the Manual workspace."
---

# A manual in the app's own styles

`manual.make` lays out and draws a whole manual in one call, and the Manual workspace shows the same pages to the person, who can go on changing them. The commands and their parameters are in `formblocks-driving`, `building-manuals` and `manual-pages`. This page is about judgement: which way to go, and what makes the pages good.

## Which way

| The person wants | Way |
| --- | --- |
| A look from the gallery, their own colours, a page they can go on editing, detail magnifiers, notes, a build video on top, an editable FormDesign document | `manual.make`, this page |
| A pick list from the parts bin, rotate arrows, hidden joins drawn see-through, section headings from step names, counts proved against the bill of materials | `scripts/collect_manual.py` and `scripts/compose_manual.py` (`manual-director`) |
| Not said | `manual.make`; offer the pick list as `parts.list_save` |

Both draw in the order `step-design` settles, so do that first either way.

## Settle the look on three pages

Do not tune twelve pages at once. Choose the first step, the fullest step and the step with the smallest or best hidden part; `manual.preview` with one `page` each time shows where everything stands.

1. **Style by reader.** `instruction` for most people; `playful` for young children; `contrast` for low vision; `technical` when part numbers matter; `pocket` or `eco` when paper matters; `widescreen` or `night` for a screen.
2. **One view for the whole manual.** `corner` shows three sides and suits almost every model. Choose `front` for a flat subject such as a sign or a face, `back-corner` when the work is at the back. Leave the slight tilt on: a `flat` view hides the studs a builder places by.
3. **Picture first.** The picture is what the builder works from. Raise `layout.picture.size` before anything else, and move the parts box to a side with empty paper rather than shrinking the picture.
4. **Counts a child can read at arm's length.** `layout.parts.count` at 12 points or more on A4 and Letter.
5. **Scale.** `smart` grows small early steps, which helps; choose `model` when the builder compares one page with the next, as with a wall built in courses.

## Then the steps that need help

Go through the pages once and ask of each: can I see every new part, and where it goes?

| What is wrong | Cheapest cure |
| --- | --- |
| New parts behind the model | `manual.step_view` with `back-corner` or an `angle` |
| New parts tiny in a big model | `manual.step_view` with `zoom` 1.5 to 2, which closes in on them |
| One small part or join among larger ones | One `manual.detail_add`, zoom 2 to 3 |
| Parts go in from the side | Nothing if they are seated on their connector: the arrow comes by itself. Else `manual.layout_explode` |
| Too many parts at once | Not a page problem: split the step (`step-design`) |
| Something only words can say | One `manual.note_add` of at most eight words |

Rules of thumb: turn the view on few steps, and keep the turned view for a run of steps rather than flipping back and forth. At most one detail and one note on a step; a page with five callouts is a step with too many ideas. Let details and notes find their own place, and set `at` only when the result reads badly. A detail repeats something visible on the picture, so never use one to show a part the picture does not.

## FormDesign

Ask `manual.formdesign_status` before promising a PDF or an editable file. When `can_make` is true, `manual.make` writes `manual.fdes` and `manual.pdf` beside the web page, and `manual.open_in_formdesign` opens the document, with real text and named styles, for the person to finish by hand. From then on their document is theirs: a manual made again gets a new name, and changes made in FormDesign do not come back into the model. So finish what the model should keep (steps, views, details, notes) in FormBlocks first.

## Before handing over

- Read the cover, one middle step, every step with a view, detail or note of its own, and the last page as pictures.
- `count` from the preview is the page count; the answer's `parts` must equal the bill of materials.
- Say which style and view you chose and that the Manual workspace (Ctrl+4) shows the same pages to change.
- Save the model: the look, the details and the notes are kept in it.
