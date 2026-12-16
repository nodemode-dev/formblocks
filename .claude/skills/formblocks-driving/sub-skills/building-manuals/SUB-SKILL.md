---
name: building-manuals
description: Makes step by step building instructions for a FormBlocks model with manual.make in 14 built-in styles or the person's own (manual.style_save, manual.style_from_formdesign), as a printable HTML page and, when FormDesign is installed, as a FormDesign document and PDF; orthographic pictures, new parts outlined, insertion arrows, sub-assembly callouts and a finished model page. Use when asked for building instructions, a manual, a booklet, instruction pages, a step by step PDF, a manual style of their own, or a parts list laid out per step.
---

# Building manuals

A manual is made from the steps of the submodel being edited, so get the steps right first (`sub-skills/steps/SUB-SKILL.md`, `sub-skills/building-in-order/SUB-SKILL.md`): every step should add a few parts that can be seen from the view chosen. Like pictures, the window draws every picture, so `manual.make` needs the FormBlocks window open and is refused in one sentence without it.

## manual.styles

`cmd_manual_styles`, read only. Answers each style's `id`, `name`, `description`, `page` (width and height in points), `steps_per_page`, `colours`, `custom` (true for the person's own) and `values` (everything Customise can change), the `default` (`instruction`), and `formdesign`, the FormDesign launcher found or null.

| id | What it looks like |
| --- | --- |
| `instruction` | The default since 0.24.0. Landscape, large black step number, parts as pictures with counts in a light blue box, new parts outlined in red, red insertion arrows, sub-assemblies on a cream panel, flat orthographic pictures, the finished model from three sides |
| `classic` | Letter, one step a page, large step number, parts in a tinted box at the top left |
| `blueprint` | Landscape blueprint blue with a drafting grid, monospace type, parts down the right |
| `minimal` | A4, small grey numbers, hairline rules, parts under the picture |
| `playful` | Square cream pages, round coloured step badges, big friendly type |
| `technical` | A4, two steps a page, labels and every part's number |
| `night` | Dark pages with light type |
| `editorial` | Serif type and a framed cover, like a magazine |
| `retro` | Warm paper, two steps a page in boxes |
| `widescreen` | 16:9 pages for a screen or a projector |
| `pocket` | A5, one step a page |
| `overview` | Four steps a page in a grid |
| `contrast` | High contrast black, white and yellow, thick frames |
| `eco` | Ink saver: white pages, thin lines, no fills |

Read `manual.styles` for the exact sizes rather than relying on this table.

## manual.make

`cmd_manual_make`, a `file` command:

| Parameter | Values | Left out |
| --- | --- | --- |
| `folder` | Required. The full path of a folder to write, made when missing in a folder that exists | |
| `style` | a style id, built-in or custom, or `all` (each style in its own subfolder named by its id) | `instruction` |
| `title` | the manual's title | the submodel's title |
| `view` | `corner`, `back-corner`, `front`, `back`, `left`, `right`, `top`, `step` (each step's own camera) or `current` | `corner` |
| `projection` | `orthographic` or `perspective` | the style's (orthographic in every built-in style) |
| `outline` | outline each step's new parts in the style's highlight colour | the style's (on but in `eco`) |
| `explode` | pull parts that go in from the side or below out along their joins with an arrow, and draw sub-assemblies in a callout | the style's (on) |
| `final_views` | add the finished model page from the front corner, back corner and above | the style's (on but in `eco`) |
| `formats` | `html`, `formdesign`, or both | both, FormDesign only when found |
| `part_pictures` | draw each part in its colour for the HTML callouts | true |
| `animation` | a Play Build kind (`play.kinds`): also a 1280 by 720 build video in `video/`, shown at the top of `manual.html` (since 0.19.0) | none |

It writes `manual.html` (open it in a browser; it prints at the page size), pictures under `pictures/` and part pictures under `parts/`; with FormDesign, also `manual.fdes` and `manual.pdf`, and the style's template in FormDesign's `Templates/FormBlocks` folder. The answer gives `steps`, `parts`, `kinds`, and for each manual its `style`, `folder`, `pages`, the files `written`, and `formdesign` (`filled` picture slots, `warnings`, or an `error`). When FormDesign was not found, `note` says so; tell the person and offer `formdesign_path` (`settings.set`) or the Preferences field.

A model with 30 steps takes some seconds a style; `all` draws each distinct picture look once, so it is not 14 times slower. Look at the result: open the cover and a step picture with Read before saying the manual is ready.

Insertion arrows come from the joins, so they are only as good as the model: a part that goes in from the side shows an arrow only when it is seated on its connector (`model.connections` lists the join). Parts going straight down onto studs are drawn in place on purpose. Put a step's parts in building order first (`step.move_parts` with `before`); the callouts and Play Build follow it.

## Styles of the person's own

The person may want a different look from every built-in style; ask rather than guess, then make one:

- `manual.style_save` `id`, `name`, `based_on` (a style id, `instruction` when left out), `values`: any of `palette` (the eight roles `paper`, `ink`, `accent`, `accent2`, `muted`, `tint`, `dark`, `light` as `#rrggbb`), `highlight`, `page` (`letter`, `letter-wide`, `a4`, `a4-wide`, `a6`, `square`, `screen` or `[width, height]` in points), `per_page`, `columns`, `callout`, `number`, `callout_look` (`pictures` or `list`), `projection`, `look` (`flat` or `shaded`), `cover`, `fade`, `outline`, `explode`, `final_views`, `rules`, `grid`, `frame`, `part_numbers`, `display` and `text` faces, `scale`, `background`, `description`. A bad value is refused naming the choices. Saving an id again replaces it; a built-in id is refused.
- `manual.formdesign_sources` lists FormDesign's Brands (with colours) and templates; `manual.style_from_formdesign` `id`, `brand` or `template` makes a style with its colours, faces and page size. FormDesign's eight colour roles are the manual's eight.
- `manual.style_delete` `id` removes a custom style. Custom styles live in the data folder's `manual_styles`, never in a model, and are listed after the built-in ones.

## The manual layout

Automatic steps suit a simple top-down build. When parts go in from the side, need an exploded view, or a submodel is built first, lay the manual out by hand; it is kept in the model as a `0 !FORMBLOCKS MANUAL` line and never changes the model's own steps. Every command below acts on the submodel being edited (or `submodel`), is one undo step, and switches the layout to manual, starting from the model's steps.

- `manual.layout` reads it: `mode`, the manual `steps` with each part's `id` and `exploded` mark, each step's `break`, `per_page` and `parts_list`, and `callouts` (each submodel used here, `on`, and `at`, its manual step).
- `manual.layout_move` `ids`, `to` (and `new` for a new step at that number) moves parts between manual steps; an emptied step goes. `manual.layout_reorder` `step`, `to` moves a step.
- `manual.layout_explode` `ids`, `axis` (`x`, `-x`, `up`, `down`, `z`, `-z`, LDraw axes) or `vector`, `distance` in LDU (left out: about one and a half times their size) draws them pulled out with an arrow and a dashed guide line; `off` puts them back.
- `manual.layout_callout` `name`, `on`, `at` gives a submodel used here pages of its own before the step `at` where it goes in.
- `manual.layout_page` `step` with `break`, `per_page` (0 for the style's) or `parts_list`.
- `manual.layout_mode` `auto` or `manual`; `manual.layout_reset` starts again from the model's steps. Then `manual.make` follows the layout.

## manual.install_templates

`cmd_manual_install_templates` writes the 14 built-in styles and the custom ones, filled with a three step sample, as FormDesign templates (`formblocks-manual-[id]`), so the person can start a manual by hand in FormDesign's gallery. It changes nothing in the model.

## The window

Make Building Manual (Ctrl+Shift+M, window id `file.manual`) opens a dialog with the style gallery, All styles, Customise (name, colours, page, steps a page, step number, parts callout, pictures, the four switches, From FormDesign, Save Style, Delete Style), Layout (Automatic or Manual, the steps with draggable part chips, Move, New Step, Pull Out, In Place, Submodel pages), title, view, folder, and the FormDesign switch; FormDesign's folder is under Preferences, Building.
