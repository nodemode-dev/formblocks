---
name: page-layout
description: "Lays out a FormBlocks instruction manual as printable pages with compose_manual.py: cover, section headings from step names, step pages with the step number, parts box, picture and rotate arrows, sub-assembly callout boxes, page numbers, and bill of materials pages, as HTML and PDF on A4 or Letter. Use for the booklet's look, page size, steps per page, PDF output or a layout that breaks."
---

# Page layout

`scripts/compose_manual.py FOLDER` reads `FOLDER/manifest.json` (`references/manifest-format.md`) and writes `FOLDER/manual.html`, plus `FOLDER/manual.pdf` when a Chrome or Chromium is on this computer. The HTML is one self-contained file that refers to the pictures beside it.

## What each page holds

| Page | Content |
| --- | --- |
| Cover | The model's title, its finished picture (the last step of the main model), the part count and, if given, the builder's age band and the author |
| Step page | One to four steps of the main model. Each step: its number large at the top left, the parts box beside it, the step picture below, a rotate arrow before the picture when `turn` is set, and a section heading above the step when the step has a name |
| Callout | A boxed group of a submodel's steps placed before the parent step that attaches it, with the submodel's title and `xN` in the corner |
| Bill of materials | Every part and colour with its picture, count, number, description and colour name, grouped by colour, as many pages as it takes |

## Choices

- `--paper a4` or `--paper letter`. Margins are 12 mm; nothing is shrunk below the size the picture was saved at, so pages break instead.
- `--per-page N` sets the main steps per page (1 to 4, default 2). Young builders: 1. A step with 8 or more rows in its parts box always gets a page of its own.
- `--title`, `--author`, `--ages` override what the manifest says.
- `--no-pdf` writes the HTML only.

The look follows the booklets builders know without copying any: white pages, a thin coloured band for section headings, the step number in a heavy face, parts boxes with a light fill and a hairline border, counts as `2x` under each part picture. Colour names are written out as well as shown, so a builder who cannot tell two greys apart can read them.

## PDF

The composer looks for `google-chrome`, `chromium`, `chromium-browser` or `chrome` on the path (and the usual install folders on macOS and Windows) and runs it headless to print the HTML to PDF with backgrounds. It never downloads anything. Without one, it says so and leaves the HTML, which the person can print to PDF from any browser.

## Checking the pages

Open the PDF or HTML and look at a step page and the bill of materials page: nothing overlaps, every picture is whole, page numbers run on, the last step shows the finished model. Report the page count from the PDF, not from a guess.
