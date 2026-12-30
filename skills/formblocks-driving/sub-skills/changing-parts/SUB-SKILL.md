---
name: changing-parts
description: Changes parts already placed in a FormBlocks model by moving by an offset, setting an exact position or rotation, turning by quarter turns, duplicating, recolouring, making them glow, hiding, showing, freezing and deleting, each as one undo step. Use when asked to move, shift, turn, rotate, copy, repeat, recolour, light up, hide, show, freeze or remove placements, or to undo such a change.
---

# Changing parts

Every command here is a `change` command: one undo step however many parts it touches, labelled for the person's Edit menu (`Move 3 parts`, `Rotate 1 part about Y`), and it waits for the person's approval when sent from outside the window.

## Name the parts

Each command takes `ids`, a list of placement ids such as `["p3", "p4"]`. Left out, it acts on the selection; a selection you did not set yourself may be the person's, so pass `ids`. Read ids from the answer that made the part, or from `model.tree`. An id stays the same while the model is open, through undo and redo, until the part is deleted.

## The commands

| Command | Parameters | What it does |
| --- | --- | --- |
| `part.move` | `ids`, `delta` | Moves by an exact offset in LDU, `[dx, dy, dz]`. No snapping: the parts go exactly where sent. Up is a negative `dy`. |
| `part.set_transform` | `id`, `position`, `rotation` | Puts one placement at an exact position, an exact rotation, or both. |
| `part.rotate` | `ids`, `axis` or `axis_vector`, `quarter_turns` or `angle`, `about` | Turns by whole quarter turns or by an angle in degrees, right-handed about the positive axis; negative turns go the other way. It turns about `about` when given, otherwise about the last of the `ids`: its kept pivot, or else the middle of its own box, over the studs it stands on. Lifts a turn off the ground and, with the overlap check on, refuses one into a part that stays; `sub-skills/turning-parts/SUB-SKILL.md` has the rest. |
| `part.duplicate` | `ids`, `delta` | Copies the placements with their colours and relative places, offset by `delta`. The copies go into the step shown and become the selection; the answer lists their new ids. |
| `part.recolour` | `ids`, `colour` | Gives a colour code. Parts already in it are left as they are. |
| `part.glow` | `ids`, `level`, `colour` | Makes placements shine in their own colour, 0 (off) to 100. Give one call the ids of parts of several colours and each glows in its own; `colour` as `#RRGGBB` gives the glow another one, and `own` goes back. Good for lamps, screens, signs and headlights. `picture.render` shows the light falling on what stands around; in the view, `scene.set` with `glow_light` does. |
| `material.put` | `ids`, `material` | Makes placements of wood, stone, metal or another surface; see `sub-skills/materials/SUB-SKILL.md`. |
| `part.delete` | `ids` | Removes placements. Deleting the last use of a submodel keeps the submodel itself. |
| `part.hide` | `ids` | Hides placements: they stay in the model, the parts list and the overlap check, but are not drawn and offer no studs. |
| `part.hide_others` | `ids` | Hides every placement of the submodel being edited except these. |
| `part.show` | `ids` | Shows them again; with no `ids`, shows every hidden placement in the model. |
| `part.hidden` | none | Reads: every hidden placement of the whole model, each with its id, part, colour and submodel, and how many; the count is the number on the window's Show all button. Use it before `part.show` to see what the person hid with the window's hide tool (K, a click or a dragged box). |
| `part.freeze` | `ids` | Freezes placements: they stay in view in an icy colour and other parts still join them, but the person's clicks and boxes go past them and no `select.*` command takes them. Commands that name an id still work on it. |
| `part.unfreeze` | `ids` | Lets them be selected again; with no `ids`, every frozen placement in the model. |
| `part.frozen` | none | Reads: every frozen placement of the whole model and how many. The person froze these on purpose, so ask before changing one. |

## Moving keeps nothing seated by itself

`part.move` and `part.set_transform` ignore studs. To keep a moved part seated, move it by whole studs across (multiples of 20) and whole plates up or down (multiples of 8), and check with `overlap.check` afterwards. To move a part onto another part's studs, it is often simpler to delete it and `part.place` it again with `on` or a position, and read `seated` in the answer. `part.move_at_ray` moves placements and seats them as the window's drag does, along a pointer ray in the scene's axes (`sub-skills/moving-parts/SUB-SKILL.md`); it cannot move a use of a submodel, which only `part.move` and `part.set_transform` move.

## Turning in place

- A quarter turn about Y of one 2 x 4 brick about its own origin turns it crosswise on the same spot; it may then overlap its neighbours.
- To turn a whole group as one, give all their ids: they keep their places relative to one another and turn about the last one. To turn them about the middle of the group, give that point as `about`.
- To turn about a stud, give `about` as that stud's position.
- Any other angle than a quarter turn is the same command with `angle` (`sub-skills/turning-parts/SUB-SKILL.md`).

## Repeating a row

`part.duplicate` with a `delta` is the quickest way to repeat: duplicate one brick with `delta` `[80, 0, 0]`, then duplicate the new one, and so on. A course of five bricks becomes one brick and four duplicates. Duplicates do not snap, so pick a delta on the grid.

With no `delta` the copies stand exactly on the originals (the window's Duplicate in Place, Ctrl+Shift+D), overlapping them even with the overlap check on. Then move them: `part.move`, `part.move_at_ray`, or join one of their connectors to another part with `part.join`. Since 0.14.0 a part that already overlaps another may move or turn so long as the check measures it cutting no deeper into that part and into nothing new, so a copy can be walked off its original a grid step at a time; a move into a third part, or back onto the original once clear, is still refused. Seen in the engine with the check on: a 3001 copied in place moved 20 LDU along x while still on its original, was refused moving into a second 3001, and moved clear 60 LDU along z.

## Undo

`formblocks_undo` (or `./formblocks cli undo`) takes back the newest change, `steps` for more; `formblocks_redo` puts it back. The history is shared with the person: undo counts every change, theirs too, so undo only right after your own change, and read `labels` in the answer to see what was taken back. Parts made by an undone change lose their ids until it is redone.
