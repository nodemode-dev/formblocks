---
name: manual-pages
description: Reads and adjusts the pages of a FormBlocks building manual before it is written, with manual.preview, manual.look_set (style, page layout, sizes, view, angle), manual.step_view, manual.step_layout, detail callouts (manual.detail_add) and notes with arrows (manual.note_add), and manual.pick to find a spot. Use when a manual's picture is too small, hidden or seen from the wrong side, when a parts box or number should stand elsewhere, when a small part needs a magnifier, or when a step needs a few words. For making the files, see building-manuals.
---

# The pages of a manual

What `manual.make` writes can be seen and changed first. The manual's look belongs to the model, so what is settled here is what the person sees in the Manual workspace and what every later `manual.make` uses.

## Read the pages

`manual.preview` (read) lays the manual out and writes nothing. `page` and `to` choose pages; leave them out for all. With no window open, `draw: false` still answers the layout.

| Answer | Use |
| --- | --- |
| `count`, `outline` | How many pages, and which steps are on each. A step's `step` is the number every command below takes; `number` is what is printed |
| `pages[].items` | Every box, line, text and picture with `el` (`picture`, `parts`, `number`, `sub`, `detail`, `note`, `title`, `page_number`) and `rect` in points |
| `missing`, `error` | How many pictures are still to be drawn, and what went wrong. `wait: true` answers once they are done |

Ask for one page at a time: all pages of a long manual are a very large answer. `draw: false` skips the pictures when only the layout matters. To look at a page by eye, make the manual into a scratch folder with `formats: ["html"]` and read its pictures.

## The look of the whole manual

`manual.look` reads it, `manual.look_set` changes it: `style`, `values` (what differs from the style), `title`, or `reset: true`. `values` replaces what was kept, so read first and send all of it.

```json
{"style": "classic", "title": "Little House",
 "values": {"view": "front", "layout": {"parts": {"place": "right"}, "picture": {"size": 95}}}}
```

`values` takes everything `manual.style_save` takes. The parts people ask for most:

| Wish | Value |
| --- | --- |
| Another side | `view`: `corner`, `back-corner`, `front`, `back`, `left`, `right`, `top`, `step` (each step's own camera) or `current` |
| Any angle | `angle`: `{"turn": 35, "tilt": 45}`; turn 0 is the front, 90 the right; tilt is degrees above |
| Straight on | `flat`: true. Front, back and sides are tilted a little otherwise, so studs show |
| Larger pictures | `layout.picture.size`, 50 to 100 percent of the room |
| One scale for all steps | `layout.picture.zoom`: `model`; `step` draws each as large as fits, `smart` is between |
| Larger part pictures and counts | `layout.parts.picture`, `layout.parts.count`, in points |
| A box or number elsewhere | `layout.parts.place`, `layout.number.place`: a side or corner, or `[x, y]` from 0 to 1 |
| Parts in their own colours instead of wood, stone and the like | `layout.picture.materials`: false |
| A magnifier for every small part | `auto_details`: true |
| No page number, or a progress bar | `layout.page_number.look`: `none` or `progress` |

From outside the window `values` may hold at most 400 characters. When a look needs more, keep it as a style with `manual.style_save` in two or three steps, each `based_on` the one before, and set that `style`.

`manual.layout_options` lists every element with its choices, limits and first value. Read it instead of guessing; a value outside its limits is refused by name.

## One step

| Command | Changes |
| --- | --- |
| `manual.step_view` | `step` with `view`, `angle`, `flat` or `zoom` (0.4 to 4; above what fits, it closes in on the new parts); `clear` gives it back |
| `manual.step_layout` | `step` with `layout`, such as `{"parts": {"place": "right", "size": 30}}`, for `picture`, `parts`, `number` and `sub`; `clear` names one or `all` |
| `manual.detail_add` | A round or square magnified picture. About the step's new parts, or `ids`, or a `spot`; `zoom` 1.5 to 6, `place` or `at`, `size`, `label` (40 letters), `line` |
| `manual.note_add` | `text` up to 120 letters with an `arrow` to `ids` or a `spot` |

`manual.detail_set`, `manual.detail_remove`, `manual.note_set` and `manual.note_remove` take the detail's or note's number in its step, from 1. A step holds up to 8 of each. Left alone, a detail or note finds a free place that covers neither the model nor another box; `at` puts it exactly there, over the model too.

`manual.pick` answers what is under a point of a page (`page`, `x`, `y` in points from the top left): the step, the `part` and the `spot`, ready for a detail or a note. Give it the same look values as the preview it was read from.

These commands switch the submodel's manual layout to manual, starting as a copy of the model's steps. From then on a step added to the model does not become a manual step: its parts join the manual step of the same number, or the last one (`sub-skills/building-manuals/SUB-SKILL.md`, "The manual layout"). `manual.look_set` does not switch it. All are one undo step each and wait for the person when you are an outside agent.

### Parts and arrows by hand

| Command | Changes |
| --- | --- |
| `manual.part_move` | Moves placements on one step's picture only, as in an exploded view |
| `manual.part_mark`, `manual.part_hide` | Outlines them in a colour; leaves them out |
| `manual.arrow_add`, `manual.arrow_set`, `manual.arrow_remove` | Arrows of your own, from and to points in LDU |
| `manual.arrows_own` | Makes the step's automatic arrows your own, to change each |
| `manual.page_steps` | How many steps, 1 to 6, stand on the page of a step |

`manual.part_places` answers where a picture's parts are on the page. None of these moves a part in the model.

## A good order

1. Settle the steps in the model first.
2. `manual.look_set` with the style and view; look at a step in the middle.
3. Go through the steps whose new parts are hidden: `manual.step_view` first, a detail only when the part is small or the join is what matters.
4. Few words. A note is for what a picture cannot say, such as "Do not press down yet".
5. `workspace.show name=manual`, so the person sees the pages, then `manual.make`.
