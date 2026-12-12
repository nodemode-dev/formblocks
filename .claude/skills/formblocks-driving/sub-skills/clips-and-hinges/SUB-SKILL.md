---
name: clips-and-hinges
description: Seats and turns clips on bars, hinge halves on each other and turntable tops on their bases in FormBlocks with part.place, part.fit, part.connectors and part.rotate about a hinge axis. Use when asked to build with clips, bars, handles, hinges, hinge plates, hinge bricks, swivel plates or turntables, to fold or open a hinge, to slide a clip along a bar, when a clip or hinge half will not seat, or to read which clip, bar or hinge kinds a part has.
---

# Clips, bars and hinges

Besides studs and anti-studs, the engine finds three more kinds of join from a part's own shape and snaps them with the same rule: `part.place`, `part.fit` and the window's drags all use it. Read the kinds of any part with `part.connectors` (`cmd_part_connectors`, read; pass `kind` to list only one kind, such as `clip`, `bar` or `hinge_click_1`). A part with none of them seats as before.

## The kinds

| Kind | Pairs with | What it is |
| --- | --- | --- |
| `clip` | `bar` | Jaws that close round a rod 8 LDU across, from the library's clip pieces, such as the one on `4085c`, a Plate 1 x 1 with Clip. |
| `bar` | `clip` | Any free rod of radius 4 with room round it for jaws: the handle of a plate with a handle, `87994` Bar 3L (free length 60 LDU), the rods of many accessories. Found from the shape, so a rod never meant to be gripped can count too. |
| `hinge_click_1`, `hinge_click_2` | each other | Single-finger and dual-finger click hinge halves, such as `44301a` and `44302a`. |
| `hinge_plate_2`, `hinge_plate_3` | each other | Two-finger and three-finger plate hinge halves, `4276b` and `4275b`. |
| `hinge_arm_2`, `hinge_arm_3` | each other | The hinge arm with discs. |
| `hinge_brick_base`, `hinge_brick_top` | each other | The 1 x 2 hinge brick, `3937` and `3938`. |
| `hinge_swivel_base`, `hinge_swivel_top` | each other | The 1 x 4 swivel hinge plates, `2429` and `2430`. |
| `turntable_4_base`, `turntable_4_top` | each other | The 4 x 4 turntable: bases `3403` and `30516`, tops `3404` and `30658` (since 0.13.0). |
| `turntable_2_base`, `turntable_2_top` | each other | The 2 x 2 turntable plates: bases `3680` and `4508`, top `3679`. |
| `turntable_flat_4_base`, `turntable_flat_4_top` | each other | The flat 4 x 4 turntable `61485` and its round top plate `60474`. |

A half pairs only with the other half of its own family. A clip does not take a stud, and a bar does not go into an anti-stud.

## Seating a clip on a bar

The clip's centre is put on the bar's line, and it slides along the bar in grid steps measured from the bar's middle: at the Stud step the middle and 20 LDU either side of it, at Plate every 10, at Fine anywhere along the free length. One bar holds several clips side by side; a second clip over a taken stretch is not seated.

```bash
./formblocks cli run part.place part=87994 colour=7 'position=[0,-80,0]'
./formblocks cli run part.set_transform id=p1 'position=[0,-80,0]'
./formblocks cli run part.place part=4085c colour=4 on=p1
./formblocks cli run part.place part=4085c colour=4 'position=[2,-45,21]'
```

A floating bar is put exactly with `part.set_transform`, because `part.place` rounds an unseated part to the grid (the first line answered position `[4, -76, 4]` and `seated` false). With `on`, the clip took the first free stretch of the bar, its centre at y = -70. With a position, a clip whose centre was at y = -41 seated at -50, the nearest place at the Stud step. The clip of `4085c` is at `[0, 4, -20]` in the part's own axes (`part.connectors part=4085c`), so its origin ends up 4 above the clip's centre and 20 behind the bar's line. Always read `seated`, `joined` and `marks` in the answer.

## Plates that carry a clip, handle or hinge finger

From 0.6.0 such a plate seats on studs from above: `part.fit` of `4085c` and of `2540` over a `3001` at `[3, -12, 2]` answered `seated` true at `[10, -8, -10]` and `[0, -8, -10]`, each joined to the brick's studs. A bar's `ref` (read it with `part.connectors part=2540`: `[0, 0, 1]`, the side its own plate is on) and a clip's `ref` (`[0, 0, -1]` for `4085c`) now decide the turn: a clip mates only with its body turned away from the bar's part, and snapping never turns it, so turn the clip first. The second rule is read from the specification; a clip held near a bar high in the air did not seat in either turn when tried, so treat it as not shown working here and check `seated`.

## Seating hinge halves

Snapping never turns a part. Turn the half first so its pivot line runs the way its partner's does, then place it near: it moves so the two lines meet.

```bash
./formblocks cli run part.place part=44302a colour=4 'position=[0,-100,0]'
./formblocks cli run part.set_transform id=p1 'position=[0,-100,0]'
./formblocks cli run part.place part=44301a colour=1 'position=[63,-102,2]' 'rotation=[-1,0,0,0,1,0,0,0,-1]'
```

The last answered `seated` true at `[60, -100, 0]`, one joined pair and a mark at `[30, -98, 0]`. With `part.fit`, the same half unturned at `[2, -101, 1]` answered `seated` false, a three-finger plate hinge half held against another `4275b` answered false, and a `4276b` held against a `4275b` turned a half turn answered true at `[60, -100, 0]`; unturned it answered false. `3938` seated on `3937` at `[0, -100, 0]`.

## Opening and closing a hinge

`part.pivot` (read) on a seated half answers `kind` `hinge`, the hinge's point as `about` and its axis in `axes` (LDraw and scene axes); a clip seated on a bar answers the same, since it turns on the bar. Give that point and axis to `part.rotate`:

```bash
./formblocks cli run part.pivot 'ids=["p2"]'
./formblocks cli run part.rotate 'ids=["p2"]' 'axis_vector=[0,0,-1]' 'about=[30,-98,0]' angle=90
```

The half turned 90 degrees, from `[60, -100, 0]` to `[28, -128, 0]`. `part.rotate` turns only the placements in `ids`: when other parts are attached to the half, give their ids too. A hinge turns all the way round; with the person's overlap check on, a turn into a part that does not turn is refused (`sub-skills/turning-parts/SUB-SKILL.md`). In the window the person turns the same half with the one ring of the pivot dial, in angle steps.

## What overlap.check says

Two halves joined by a seated hinge answered `count` 0. A clip seated on a bar, anywhere along it, answered `count` 0 and `nested_count` 0: a pair joined by a seated connector is fitted, never an overlap and never nested.

## Not found, not built

A hinge or clip drawn without the library's own pieces is found only where the engine's list of corrections names it (the 1 x 2 hinge brick, the swivel plates, the 1 x 1 tile with a clip, and since 0.13.0 the turntables above, measured from the library's assembled turntables); other parts do not snap, so place them by position and say so. Since 0.14.0 the dimpled and round 4 x 4 turntables join them: bases `3404c` and `3404e`, tops `3404b` and `3404d`, and the tops with a connector `3404bc01`, `3404bc02`, `3404dc01` and `3404dc02`, all in the same family as `3403` and `3404`. A turntable top seats on its base like a hinge half and turns about the vertical axis through the middle: `part.pivot` on the top answers `joint` `turntable`. Seen in the engine: a `3404` held 2 LDU off a `3403` at the origin seated on it, and turned 30 degrees about that axis. Pins and axles are in their own sub-skill (`sub-skills/pins-and-axles/SUB-SKILL.md`), and ball joints in `sub-skills/joining-parts/SUB-SKILL.md`. A bar into a hole, hinge turning limits, click positions, the tow ball sockets of 3779, 30396, 51482 and 6571 (3183a, 3183b, 3183c, 3730, 3491 and 3613 seat on a tow ball; see the joining-parts sub-skill), ball socket turning limits, and flexible parts are not built: do not promise them.
