---
name: pins-and-axles
description: Seats pins and axles in beams, bushes and bricks with a hole in FormBlocks with part.fit, part.place, part.connectors and part.rotate about the pin. Use when asked to build with beams with holes, pins, friction pins, axles, bushes, or a brick with a hole, to join two beams with a pin, to put an axle through a beam, to turn a beam on its pin, or when a pin or axle will not seat or reads as a different kind than expected.
---

# Pins and axles

Added in 0.6.0. The engine finds pins, axles and the holes they go into from a part's own shape, and snaps them with the same rule as studs and clips: `part.place`, `part.fit` and the window's drags all use it. Read what a part has with `part.connectors` (read; pass `kind` to list one kind).

## The kinds

| Kind | What it is | Pairs with |
| --- | --- | --- |
| `pin` | A round shaft that turns freely in a hole, 20 LDU long for a full pin, 10 for a half pin. | `pin_hole` |
| `pin_friction` | The same shaft with friction ribs. The engine treats it as a pin; it does not hold an angle. | `pin_hole` |
| `pin_hole` | A round bore, 20 deep in a beam. Takes a pin from either face, or an axle. | `pin`, `pin_friction`, `axle` |
| `axle` | A cross-shaped shaft, 80 LDU for an Axle 4. | `axle_hole`, `pin_hole` |
| `axle_hole` | A cross-shaped bore, as in a bush. | `axle` |

A pin does not go into an axle hole, and neither pins nor axles go into studs or anti-studs. A pin hole takes an axle and lets it turn. Parts whose pins or holes are drawn without the library's own pieces are not found: place those by position and say so.

## Joining two beams with a pin

A pin joined to a beam is seated by its end. Turn the pin first, since snapping never turns a part: `3673` Technic Pin 1/2 has a pin at each end, and with the matrix `0 1 0 / -1 0 0 / 0 0 1` its first end points down.

```bash
./formblocks cli run part.place part=32524 colour=7 'position=[0,0,0]'
./formblocks cli run part.set_transform id=p1 'position=[0,0,0]'
./formblocks cli run part.place part=3673 colour=4 'position=[1,-13,2]' 'rotation=[0,1,0,-1,0,0,0,0,1]'
./formblocks cli run part.place part=32524 colour=7 'position=[2,-24,-41]'
```

Run here: the pin answered `seated` true at `[0, -10, 0]` with one joined pair and a mark at `[0, 10, 0]`, and the second beam seated at `[0, -20, -40]`, joined to the pin. The first line rounded the beam to `[9, -2, 9]` (an unseated part goes to the grid), hence the `part.set_transform`. `overlap.check` answered `count` 0 and `nested_count` 0: a pin fitted in a hole is joined, not an overlap.

## Turning a beam on its pin

`part.pivot` on the second beam answers kind `hinge`, about `[0, -20, 0]` along the pin; give both to `part.rotate`.

```bash
./formblocks cli run part.pivot 'ids=["p3"]'
./formblocks cli run part.rotate 'ids=["p3"]' 'axis_vector=[0,1,0]' 'about=[0,-20,0]' angle=45
```

The beam turned 45 degrees to `[-28.284, -20, -28.284]` and `overlap.check` still answered `count` 0. A beam turns all the way round on a pin; turning limits are not built.

## An axle through a beam

An axle is seated on a hole's line and slides along it in grid steps from its middle.

```bash
./formblocks cli run part.fit part=3705 'position=[1,-7,2]' 'rotation=[0,1,0,-1,0,0,0,0,1]'
```

Run here against the same lone beam: `3705` Axle 4, turned upright, answered `seated` true at `[0, 0, 0]` (the beam's middle hole), mark at `[0, -40, 0]`. Unturned, the same call answered `seated` false: the axle must run along the hole. A bush turned to take it was fitted at `[1, -48, 2]` and answered false in this run, with no axle there; seating a bush on an axle is described in the specification (`spec/CONNECTIONS.md`, example 11) and not run here.

## Reading and failures

- `part.connectors part=32524` lists seven `pin_hole` entries, each `length` 20.
- `part.connectors part=3705` lists one `axle`, `length` 80.
- When a pin or axle does not seat, check the turn first (axis along the hole), then the distance (within the snap reach of the hole), then that the hole is not already taken.

## Not built

Ball joints and sockets, gears meshing, flexible parts, other scales' pins (the Scala pin), turning limits, friction as a held angle, and click positions on axles. Do not promise them.
