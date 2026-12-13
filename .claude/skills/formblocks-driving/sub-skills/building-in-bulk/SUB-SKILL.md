---
name: building-in-bulk
description: Builds many parts at once in FormBlocks with build.array (a row, a grid, or a ring about an axis), build.stack (copies seated on each other's studs), build.chain (copies joined one after another by a pair of the part's own connectors, with bend), build.wall (running or stacked bond), previews each with its _fit command, and checks what holds together with model.connections, part.free_connectors and select.floating. Use when asked to repeat, pattern, tile, copy along a line or round a circle, stack, make a staircase, a hinge chain, a fence, a wall or a floor, or to find loose, floating or unconnected parts.
---

# Building in bulk

Added in 0.16.0. Each build command places all its copies as one undo step, puts them into the step shown and selects them, so the next build can start from them. Each has a `_fit` twin that answers where every copy would go (LDraw and scene axes) and which ones the overlap check would stop, and changes nothing: preview first, then build. The person's Build Tools panel (Shift+B, or the Build Tools button in the top bar, or Array, Stack and Chain in the right-click menu over a part) drives the same commands and shows the copies as ghosts.

## The overlap check

With the overlap check on, a copy that would cut into an existing part or into another copy of the same build is blocked. The answer's `copies[n].blocked` says what it cuts into, and `blocked` counts them. The build is refused when any copy is blocked, unless `skip_blocked` true leaves those out; the answer's `left_out` counts them. Copies that seat on each other's studs are joined, not overlapping, so stacks and walls are never blocked by themselves.

## Commands

| Command | What it builds | Key parameters |
| --- | --- | --- |
| `build.array` mode `line` | `count` copies, each `step` LDU from the last | `step` [x, y, z]; 20 LDU is a stud, 8 a plate, 24 a brick; -y is up |
| `build.array` mode `grid` | `columns` by `rows`, the selection counted | `step`, `step2` |
| `build.array` mode `ring` | `count` items round an axis, the selection the first | `axis` x, y or z; `centre`, or `radius` LDU along X from the selection's middle; `angle` (360 spreads them evenly) |
| `build.stack` | `count` copies seated on each other | `direction` up or down; the rise is from the lowest anti-studs to the highest studs |
| `build.chain` | `count` links, each on the one before exactly as the first is on `part` | `connector`, `to_connector` (from `build.chain_pairs`), `way`, `bend` degrees about the joint |
| `build.wall` | a wall `length` studs long and `courses` high | `part` (the brick), `colour`, `bond` running or stack, `along` x or z, `at` (y 0 stands it on the ground) |

Seen in the engine with the 2026 library: a 3001 in a line of 4 at 80 LDU; a 3 by 2 grid at 80 and 40 refused, then built with `skip_blocked` leaving 2 out; a 3001 stacked 3 high at -24, -48, -72; a 3023 in a ring of 6 at `radius` 80; a 3001 chained 3 times by its farthest stud and anti-stud, a staircase rising 24 and stepping 60 and 20; a 3010 wall 12 studs by 4 courses, 10 bricks, the shifted courses one brick shorter.

## Choosing a chain's connectors

`build.chain_pairs part=<file>` lists every pair of the part's own connectors that join each other, farthest apart first. The first pair is what `build.chain` takes when none is given. Pick a hinge pair for a hinge chain, and add `bend` to curl it; a stud and an anti-stud give a staircase or a column. The chain is refused when the part has no pair, as 3937 (only the hinge base) does.

## Checking what holds together

- `model.connections` answers every join (`a`, `a_connector`, `b`, `b_connector`, `kind`), the `groups` of parts joined to each other (largest first), and `floating`: parts in a group that does not stand on the ground. When nothing stands on the ground, every group but the largest is floating.
- `select.floating` selects those, so they can be joined (`part.join`) or deleted.
- `part.free_connectors` (ids) lists each connector of the placements, free or taken, and by whom: the free ones are where the next part can go.

A part stands on the ground when its box's bottom is at y 0, as a brick seated by `part.fit` on the ground is (a 3001 then sits at y -24). A part placed at y 0 by position is 24 LDU into the ground and counts as floating.
