---
name: clipboard
description: Copies, cuts and pastes parts in a FormBlocks model as LDraw part lines with clipboard.copy, clipboard.cut and clipboard.paste. Use when asked to repeat a group of parts somewhere else, move a built unit by a fixed offset, paste parts given as LDraw text, or take parts out of one place to put them down in another, and when a paste is refused or lands on top of the original.
---

# Clipboard

The clipboard holds LDraw part lines: one line per placement, `1 colour x y z a b c d e f g h i part.dat`, in LDraw's axes with -Y up. It is the same text the window puts on the system clipboard with Ctrl+C, so parts copied here paste into other LDraw programs and the other way round. The engine keeps the last copy too, so a paste with no `text` uses it.

## The three commands

| Command | Kind | What it does |
| --- | --- | --- |
| `clipboard.copy` | read | Answers `{text, count}` for the placements in `ids` (the selection when left out). Changes nothing. |
| `clipboard.cut` | change | The same answer, and removes the placements: one undo step. |
| `clipboard.paste` | change | Adds the parts of the lines in `text` (or the engine's last copy) to the step shown of the submodel being edited, keeping colours and the places of the parts relative to each other, and selects them. |

`paste` takes one placing rule:

- `delta` `[x, y, z]`: the whole group moves by that offset in LDU. `delta [0, 0, 0]` puts the copies exactly on the originals, which is almost never what you want; with the overlap check on it is refused: "delta: the copies would overlap p1 by 24.0 LDU with the overlap check on, so nothing was pasted."
- `origin` and `direction` (a pointer ray in the scene's axes), with `held`, `rotation` and `snap`: seat the group the way the window seats copies held under the pointer. Use this to let snapping find the studs; use `delta` when you know the place.

```bash
./formblocks cli run clipboard.copy 'ids=["p1","p2"]'
./formblocks cli run clipboard.paste 'delta=[100,0,0]'
./formblocks cli run clipboard.paste text=nonsense
```

The copy answered `count` 2 and the text of two lines; the paste with `delta [100, 0, 0]` answered two placements 100 LDU along X, in the step shown, with new ids; `text=nonsense` was refused with "text: there is no LDraw part line (a line starting with 1) to paste." and changed nothing.

## Traps

- New ids: the pasted parts are new placements (`p3`, `p4`), never the originals. Read their ids from the answer.
- Paste goes into the step shown and the submodel being edited. Give nothing for them: set the step first with `step.goto`, or move the parts afterwards with `step.move_parts`.
- A paste copies parts, never a part file's own lines, and lines that do not start with `1` are ignored.
- A pasted group is not checked against the parts below unless the person's overlap check is on; read the answer, then `overlap.check`.
- Repeating a unit many times is better done by packing it into a submodel (`sub-skills/submodels/SUB-SKILL.md`) than by pasting copies, because a change then shows in every use.
- From outside the window `cut` and `paste` wait for the person's answer there; `copy` never does.
