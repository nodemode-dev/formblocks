---
name: joining-parts
description: Joins one connector of a placed part to a connector of another in FormBlocks with part.join, places a new part joined with part.place_joined, finds connector indexes with part.connector_at and part.connectors, previews with part.join_fit and part.place_joined_fit, chooses the way round, and seats ball joints (joint-8 balls and sockets). Use when asked to attach, connect, join or plug one part onto a particular stud, ball, socket, pin, clip or hinge of another, to put a ball in a socket, when a part is turned the wrong way to seat, or when the person talks about the join tool, connection points or rings on connectors.
---

# Joining parts

Added in 0.13.0. `part.join` moves a placed part so that one of its connectors meets a connector of another placement, turning it as little as joining needs. It is what the person's join tool (L) does with two clicks. One undo step, "Join".

## Finding the connectors

- `part.connectors part=[file]` lists a library part's connectors with an `index` each, in the part's own axes. The index is the same on every placement of that part.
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

`part.join_fit` (read) takes the same parameters and answers where each part would go (`moves`, LDraw and scene axes), `turned`, `way`, `ways`, `blocked` and `overlaps`, changing nothing. Use it to check before joining.

### Ways round

Most pairs can join more than one way: a stud in an anti-stud four ways (quarter turns about the stud), a hinge or pin both ends round, a ball any of 24 square ways. `way` (from 0) chooses one; the answers say how many there are (`ways`). Ways that cut into nothing and stay above the ground come first, then the smallest turn, so `way` 0 is usually what the person wants. To turn a joined part a quarter turn about its stud, join again with `way` 1, 2 or 3.

## Placing a new part joined

`part.place_joined` puts a new library part straight onto a connector of a placement, turned as little as joining needs from `rotation` (the identity when left out), in the step shown, and selects it:

```bash
./formblocks cli run part.place_joined part=14704 colour=4 to=p1 to_connector=4
```

| Parameter | Meaning |
| --- | --- |
| `part`, `colour` | The library part and its colour. |
| `to`, `to_connector` | The placement and connector it joins. |
| `connector` | The new part's connector to join by; left out, the one that joins and is nearest the middle of its footprint (an anti-stud in the middle of a brick). |
| `way`, `rotation` | As above. |

It answers the placement, the `connector` it joined by, `connectors` (every one of its connectors that could join there), `way` and `ways`. `part.place_joined_fit` answers the same without placing, with the `pose` in both axes. Refused when no connector of the part joins that kind, or with the overlap check on when it would cut into other parts. Seen in the engine: a `3001` placed joined to one stud of another `3001` sat on it by its middle anti-stud, 4 ways; a `14704` joined to the ball of a `14417` came out standing clear of the plate (way 0 of 24) rather than inside it.

Prefer it to `part.place` with a position when the person names the connector ("on the third stud", "on that ball"): find the connector with `part.connectors` or `part.connector_at`, then join.

Seen in the engine: a 1 x 1 brick (3005) tipped 63 degrees about x, joined by its anti-stud to the stud of a 60476 standing on a 3005, ended upright on that stud, `turned` 63.

## Ball joints

Kinds `ball` and `ball_socket` (joint-8, radius 8 LDU), found on 45 library parts: 14417 (ball on the side), 14418 and 14704 (sockets), 14419 (a ball and a socket), 3170, 22484, 63082 and more. They seat in `part.place` and `part.fit` like studs, in any rotation, since a ball turns every way: a second 14419 held 30 degrees turned about y near the first one's ball seated with its socket on the ball. `part.pivot` on a part hanging on one ball answers `kind` `ball` with the ball's centre, and a turn about it is refused at the ground rather than lifted off the ball.

Since 0.15.0 a ball in a friction socket (`joint8socket1` or `joint8socket3`: the sockets of 14418, 14419, 14704 and kin) turns only as far as the library's notes allow. While level it swings 35 degrees to either side. It turns through the slot to upright, and the sideways allowance narrows to 5 degrees there. `part.rotate` past that answers an error that names the angles. Read the angles with `part.ball_leans` (ids) before a turn: `rise`, `side`, `allowed`, `within`. `part.join` and `part.place_joined` try allowed ways first, level first; a `way` outside the limit is refused, and the preview answers `limit` with the sentence. Free sockets and tow ball sockets have no limit. `joint.ball_limits` (on) switches the limits; it is the person's setting, so ask first.

Tow balls (such as `3731`) are balls of the same size. The tow ball sockets `3183a`, `3183b`, `3183c`, `3730`, `3491` and `3613` have a `ball_socket` from the engine's measured corrections, so `part.place_joined` puts one onto a tow ball: seen in the engine, each joined a `3731`'s ball, way 0 of 24. Since 0.15.0 so do the clip and cage sockets of `30396` and `51482` (connector 1, between the lips at (0, 0, 10)), `3779` (connector 11, at (20, -12, 0), opening upward) and both ends of `6571` (connectors 1 and 2). Each joined a `3731`'s ball, way 0 of 24.

To line up one connector of a copy with another part, which the person may call connecting one snap point to another: `part.duplicate` with no `delta` (Duplicate in Place, Ctrl+Shift+D in the window), then `part.join` with the copy's id and connector and the target's. The copy may start on top of its original even with the overlap check on.

## Closing a linkage

`part.hinge_align` takes the same `part`, `connector`, `to` and `to_connector` as `part.join`, but nothing is carried over: the hinges, pins, clips and balls between the two parts turn until the connectors meet. Build the arms on their pins first, one end loose, then close it. `ways` counts how the arms can fold, `way` picks one, `part.hinge_align_fit` answers without moving. The piece with the most parts stays. It refuses arms that are too short, and names how near they came; move a pivot or take a longer beam, do not force it with `part.set_transform`.

## What the person sees

L starts the join tool: rings on the connectors of the part under the pointer, green free, grey taken; a click picks one, then only fitting connectors are ringed and pointing at one shows the part, see-through, where it would go; Left and Right choose another way, and a click joins. Picking a part in the palette while the tool is on places new ones joined (`part.place_joined`), with Up and Down choosing which of its connectors. Shift+L, or the Building page of Preferences, is Show Connection Points: rings on hover without the tool. It is the person's setting (`show_connectors`, set with `view.connectors` or `view.connectors_toggle`), so do not change it unasked. An agent's join shows in the window at once.

## Turntables

A turntable top seats on its base and turns about the base's middle; they are joints like hinges and are described in `sub-skills/clips-and-hinges/SUB-SKILL.md`. `part.join` works on them too.
