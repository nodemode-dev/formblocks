---
name: building-manuals
description: Makes step by step building instructions for a FormBlocks model in 13 styles with manual.make, as a printable HTML page and, when FormDesign is installed, as a FormDesign document and PDF; lists the styles with manual.styles and puts them in FormDesign's template gallery with manual.install_templates. Use when asked for building instructions, a manual, a booklet, instruction pages, a step by step PDF, or a parts list laid out per step.
---

# Building manuals

A manual is made from the steps of the submodel being edited, so get the steps right first (`sub-skills/steps/SUB-SKILL.md`, `sub-skills/building-in-order/SUB-SKILL.md`): every step should add a few parts that can be seen from the view chosen. Like pictures, the window draws every picture, so `manual.make` needs the FormBlocks window open and is refused in one sentence without it.

## manual.styles

`cmd_manual_styles`, read only. Answers each style's `id`, `name`, `description`, `page` (width and height in points), `steps_per_page` and `colours`, and `formdesign`, the FormDesign launcher found or null.

| id | What it looks like |
| --- | --- |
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
| `style` | a style id, or `all` (each style in its own subfolder named by its id) | `classic` |
| `title` | the manual's title | the submodel's title |
| `view` | `corner`, `front`, `back`, `left`, `right`, `top`, `step` (each step's own camera) or `current` | `corner` |
| `formats` | `html`, `formdesign`, or both | both, FormDesign only when found |
| `part_pictures` | draw each part in its colour for the HTML callouts | true |
| `animation` | a Play Build kind (`play.kinds`): also a 1280 by 720 build video in `video/`, shown at the top of `manual.html` (since 0.19.0) | none |

It writes `manual.html` (open it in a browser; it prints at the page size), pictures under `pictures/` and part pictures under `parts/`; with FormDesign, also `manual.fdes` and `manual.pdf`, and the style's template in FormDesign's `Templates/FormBlocks` folder. The answer gives `steps`, `parts`, `kinds`, and for each manual its `style`, `folder`, `pages`, the files `written`, and `formdesign` (`filled` picture slots, `warnings`, or an `error`). When FormDesign was not found, `note` says so; tell the person and offer `formdesign_path` (`settings.set`) or the Preferences field.

A model with 30 steps takes some seconds a style; `all` draws each distinct page shape once, so it is not 13 times slower. Look at the result: open the cover and a step picture with Read before saying the manual is ready.

## manual.install_templates

`cmd_manual_install_templates` writes the 13 styles, filled with a three step sample, as FormDesign templates (`formblocks-manual-<id>`), so the person can start a manual by hand in FormDesign's gallery. It changes nothing in the model.

## The window

Make Building Manual (Ctrl+Shift+M, window id `file.manual`) opens a dialog with the style gallery, All 13 styles, title, view, folder, and the FormDesign switch; FormDesign's folder is under Preferences, Building.
