---
name: joining-parts
description: Joins one connector of a placed part to a connector of another in FormBlocks with part.join, finds connector indexes with part.connector_at and part.connectors, previews a join with part.join_fit, and seats ball joints (joint-8 balls and sockets). Use when asked to attach, connect, join or plug one part onto a particular stud, ball, socket, pin, clip or hinge of another, to put a ball in a socket, when a part is turned the wrong way to seat, or when the person talks about the join tool, connection points or rings on connectors.
---

# Joining parts

Added in 0.13.0. `part.join` moves a placed part so that one of its connectors meets a connector of another placement, turning it as little as joining needs. It is what the person's join tool (L) does with two clicks. One undo step, "Join".

## Finding the connectors

- `part.connectors part=<file>` lists a library part's connectors with an `index` each, in the part's own axes. The index is the same on every placement of that part.
- `part.connector_at origin=[...] direction=[...]` (read; a pointer ray in the window's scene axes, +Y up) answers the placement the ray meets (`on`), its connectors with `index`, `kind`, `position` (LDraw), `scene`, and `free` (nothing joins it yet), and `nearest`, the index nearest the point the ray met. With `kind=anti_stud` (any kind) each connector also says `fits`, and `nearest` is the nearest that fits.

## Joining

```bash
./formblocks cli run part.join part=p3 connector=0 to=p2 to_connector=1
```

| Parameter | Meaning |
| --- | --- |
| `part`, `connector` | The placement that moves and the index of its connector. |
| `to`, `to_connector` | The placement it joins and that connector's index; this one does not move. |
| `ids` | What moves with it; left out, the selection when the selection holds `part`, else `part` alone. |

How it turns: the moving connector's axis is brought onto the other's, whichever way round that pair joins, by the smallest turn; then, about that axis, the part is squared to the other part by the quarter turn nearest where it stood; the pair's own mate makes the last small move (a clip lands at a grid step along a bar). A ball and a socket join with no turn. The answer gives each moved placement, `turned` (degrees) and `moved` (LDU).

Refusals, each a sentence naming the parameter: kinds that do not join ("a stud does not join a ball"), `to` in what moves, a use of a submodel, and, with the person's overlap check on, a join that would cut into other parts (it names them; nothing moves).

`part.join_fit` (read) takes the same parameters and answers where each part would go (`moves`, LDraw and scene axes), `turned`, `blocked` and `overlaps`, changing nothing. Use it to check before joining.

Seen in the engine: a 1 x 1 brick (3005) tipped 63 degrees about x, joined by its anti-stud to the stud of a 60476 standing on a 3005, ended upright on that stud, `turned` 63.

## Ball joints

Kinds `ball` and `ball_socket` (joint-8, radius 8 LDU), found on 45 library parts: 14417 (ball on the side), 14418 and 14704 (sockets), 14419 (a ball and a socket), 3170, 22484, 63082 and more. They seat in `part.place` and `part.fit` like studs, in any rotation, since a ball turns every way: a second 14419 held 30 degrees turned about y near the first one's ball seated with its socket on the ball. `part.pivot` on a part hanging on one ball answers `kind` `ball` with the ball's centre, and a turn about it is refused at the ground rather than lifted off the ball. A socket's edge does not limit a turn; check with `overlap.check`.

## What the person sees

L starts the join tool: rings on the connectors of the part under the pointer, green free, grey taken; a click picks one, then only fitting connectors are ringed and pointing at one shows the part, see-through, where it would go. Shift+L, Show Connection Points, rings connectors on hover without the tool; it is the person's setting (`show_connectors`), so do not change it unasked. An agent's join shows in the window at once.
