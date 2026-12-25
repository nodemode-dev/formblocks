# Hashout log · backend/app/connect

Reasons behind the connection service, newest first.

## What is remembered knows what it was made from · 0.39.1 (cache.py, walk.py, derive.py, service.py, solid.py, overlap.py)

- The saved connectors of a part were checked against the library's update and the overrides, never against the part's own files, so a corrected part kept its old studs for good. Each entry now lists every file the walk read, with size and time, and the names it missed. A change in one, or a missed file that is there now, reads the part again. The cache's `VERSION` is 3, which drops entries without that list.
- `library_key` has a count that rises with each new resolver, so the spatial index that holds these answers is built again too.
- A solid is stored under a checksum of the triangles it was made from. The triangles come from the mesh cache, which checks its own files.
- The memo of measured overlaps goes by name, which is enough for a library part and wrong for a submodel. The shapes of submodels are in its key; library parts are not hashed, for speed.

## A flat placement takes no part in joining · 0.39.1 (shape.py, ../services/connect_host.py)

- A matrix with determinant zero leaves a connector without an axis. That raised an error and ended the index of the whole model. Such a placement now has no connectors and no body; every other part works.

## The Free grid step · 0.24.0 (grid.py, vec.py, fit.py)

- `GridStep.FREE` is a step of 0 across and up. `round_to` with a step of 0 keeps the value to 3 decimals (the precision files are written in) instead of dividing by it, so a free drag and a free nudge leave positions exactly where they land and nothing else changes. Snapping to connectors is untouched: Free is a step for the grid fallback and the arrow keys only.
- `fit` slides by the step to clear a clash; with a step of 0 it slides by 1 LDU, the smallest move the window's nudge makes on Free.

## Clip and cage tow ball sockets, and the friction socket's limit · 0.15.0 (overrides.json, kinds/ball.json, kinds/ball.py)

The 0.14.0 search asked every socket to wrap a ball as a cup does: at least 80 in 100 directions within 10.5 LDU. Looking at 30396, 51482, 3779 and 6571 beside a 3731 showed why four parts failed it: their sockets are clips (two lips or two walls with holes the ball's poles sit in) and cages (6571's slotted ends), open by design. The second throwaway search kept points 6.3 to 8.6 LDU clear, wrapped at least 50 in 100, and took the mouth as the mean of the directions left open. Its four answers were then pinned on each part's plane of symmetry, where a socket of a symmetric part must lie. Each answer sits on the axis of the holes the library draws in the lips or walls, which is the independent check: a ball of radius 8 there touches both hole rims. 3779's axis is (0.37, -0.93, 0) as measured, not rounded to straight up, because the cradle is open toward +x as well as upward. The four reasons in `overrides.json` give those numbers.
`lean` in `kinds/ball.py` reads the limit from `ball.json`'s `limits.slot`, not from constants, so the numbers stay beside the description of where they came from. A derived socket's connector carries the socket's rest direction in `ref`, which the connector already had for the second axis of hinges, so nothing in the cache format changed. The kind's version stays 1 because a connector's key is unchanged and old caches only lack `ref`. A cache built before 0.15.0 is rebuilt when its library stamp changes; until then its friction sockets have no `ref`, and `lean` answers None, so no limit is applied rather than a wrong one. Rise is measured toward the socket's -y, but its sign is not used for the allowance, because the notes give one upright pose without saying the slot runs only one way.
 The rules themselves are in `spec/CONNECTIONS.md`; this log holds the choices made while writing the code and the places where the specification was silent or had to be read one way.

## Dimpled and round turntables, and the last tow ball sockets searched · 0.14.0 (overrides.json)

0.13.0 left `3404c` and `3404e` out, calling them tops with no assembled base. They are the bases, and the library's `3404cc01`/`cc02` and `3404ec01`/`ec02` assemble each with a top carrying a connector (`3404bc01` and the rest), which draws `3404b` or `3404d` at its origin. All four parts and the assembled files put the joint at the origin, so four entries were written, in the sorted place after `3404`, and the tops with a connector inherit their joint through the file they draw, as `30658` does through `3404`. Seen in the engine: `3404bc01` on `3404c`, `3404dc01` on `3404e`, `3404b` on `3404e` and `3404` on `3403` each seated on the base's joint. A `3404c` placed by `part.place` lands 1.27 LDU off the grid in x and z. It has no studs or anti-studs, so it is placed by its box, which is not centred. The top follows it, which is right.
For the tow ball sockets, a search (throwaway, outside the repository) walked a 1 LDU grid through each part's box. It kept points 7.3 to 8.3 LDU from the nearest surface and wrapped at least 70 in 100 directions within 10.5 LDU. Run on the six measured parts, it found each one's centre and nothing else, so it is trusted to say where no socket is. 3779, 30396 and 51482 gave nothing. Widened to 5.5 to 9.5 LDU and 60 in 100, it found only points 5.7 to 6.2 LDU clear: hinge finger gaps, and for 3779 its socket axis runs through a wall. 6571 gave two points wrapped 74 and 75 in 100, under the 80 the six accepted parts all reach. None was written.

## Turntables as hinge families, and tow ball sockets measured by hand · 0.13.0 (kinds/hinge.json, overrides.json)

Turntables needed no new code: a base and a top that meet at a point and turn about one axis are what `HingeHalf` already mates, so `hinge.json` gained three families (version 2, which re-derives the cache) and `overrides.json` gained one entry per part, placed in the file's sorted order (the loader refuses entries out of order, which is how the first draft failed to load and why the turntables did not seat until they were moved). The points come from the library's assembled turntables, not from the shapes. `30658` draws `3404` at its origin, so an entry of its own doubled the joint; it was removed and `3404`'s reason says so.
Tow ball sockets were tried and left out: a throwaway script outside the repository fitted spheres of radius 7 to 8 to each socket part's vertices and answered centres 6 to 16 LDU apart for 3183a, 3183b and 3183c, whose sockets are alike, so its numbers could not be trusted. The sockets were then measured by hand instead. 3183a, 3183b, 3183c and 3730 from their edge lines: the bore, and the lip a radius 8 ball rests on, the centre being where 8 squared less the lip radius squared puts it. 3491 and 3613 by sampling each part's triangles about a candidate centre until no surface came nearer than the bore radius (7.7 to 7.9) and surface within 10.5 LDU wrapped at least 80 in 100 directions, then joining each onto a 3731 and looking in see-through. 3779's first candidate cut through the part (surface 1 LDU from it) and the clearest point near it was wrapped only 65 in 100, an open side rather than a socket, so its entry was removed rather than shipped as a guess. Each reason in `overrides.json` names its measurement so the next person can check it against the part.

## Ball joints, squaring up, and where a selection stands · 0.13.0 (kinds/ball.py, kinds/ball.json, kinds/__init__.py, fit.py, held.py, shadow.py)

Issue 17: a 1 x 2 plate with a joint-8 ball and socket (14419) did not join another. 14419 draws its ball with `8-8sphe.dat` scaled 8, not with `joint8ball.dat`, so the module claims both, and the sphere only when its three column lengths agree to 2 % and fall in 7.5 to 8.5; any other sphere gives nothing and still draws. Claiming stops only the connector walk, not the mesh walk (`walk._visit` keeps descending for triangles), so the overlap body is unchanged. The radius rides in `length`, which no spanning logic reads for these kinds (`spans` is false), and the mate compares radii so a later, larger ball of another system does not seat in a joint-8 socket. `Freedom.ball()` is new; nothing in the snap reads freedom except `held.footing`, so adding it changed no other kind's behaviour. `SNAP_SPH` in a shadow file maps to the same two kinds by gender, radius 2 to 20, checked only on a test file of our own written in the line syntax, as the other shadow rows were.
Squaring up (`fit.square_up`) runs only when the snap at the given rotation found nothing, so no part that seats as held is ever turned, and the 45 degree turn about up stays (checked: a 1 x 1 brick tipped 5, 8 and 11 degrees seats square on a stud, at 20 it does not, and one turned 45 about up and tipped 6 keeps its 45). `_align` turns the part's own axis nearest a world axis onto it by the smallest turn (axis = that column cross the target), so aligning up first and then X and Z never undoes up.
`held.footing` answers where a selection stands: connector pairs to placements outside it (or the ground lattice) whose mate leaves `spin`, and ball centres whose mate leaves `ball`. It skips spanning connectors (bars, pins and axles pair along lines and are hinges anyway) and gives up above 400 placements, where the box centre is good enough and the pairwise loop would be slow.

## The shadow library adds connectors before the kinds settle, and only for parts it covers · 0.10.0 (shadow.py, derive.py, service.py)

The owner allowed reading a third-party shadow library at runtime, only once the person installs it and only for a project that uses a part it covers. `derive` therefore asks `shadow.covers(reference)` first and adds nothing otherwise, and `ConnectService.info` adds the library's stamp to the cache key only for covered parts, so the rest of the cache stays warm when it is installed. Its connectors join the walked ones before `settle`: pieces of an axle or axle hole (`piece:` sources, middle and length) merge with pieces derived from primitives on the same line, a bar is given as a `cylinder:` piece from its start as `BarKind` expects, and a pin hole and a clip are given in their settled form, since `PinHoleKind.settle` pairs face pieces and a whole hole has no faces. Nothing derived is removed, and studs and anti-studs are left to FormBlocks, so a wrong shadow file can add a connector but never take one away.
`ShadowLibrary` walks the real part's subfile lines through the walker's own `FileSource` (`refs_of`), so a snap given for a primitive reaches every part using it in that use's pose, and `SNAP_INCL` and `grid` multiply poses the same way. `SNAP_CLEAR` with no `id` stops the walk below that file; with an `id` it drops snaps of that id below it. The mapping reads radius and section shape only (A for axle; R of radius 4 for bars; R of radius 6 and at least 10 LDU, female, for pin holes); everything else is counted in `Tally.skipped`. It was written from the line syntax alone, without reading the library, and checked against test files of our own.

## A part held against a side face anchors on a stud or anti-stud facing it · 0.8.0 (held.py)

A person reported that snap points are "generally only on the bottom". `anchor` treated a face that is neither up nor down as having no stud connection: it took a connector of another kind or the bottom centre, so a plate tipped onto its side and pointed at the side of a brick with a stud on its side was placed by its bottom centre and seated only when that centre fell within the snap's reach of the side stud. It now tries first the held part's studs and anti-studs (the face kinds) whose turned axis points into the face, `dot(axis, normal) <= -cos 45`, nearest the grip or the bottom centre, and falls back to the old rule. Which pair actually forms is still the snap's decision (`registry.mate`), so a held stud that points into a face with no anti-stud seats on nothing, as before.
No outside connection data was used: the rule follows from the part's own derived connectors and the face the ray met (`spec/CONNECTIONS.md`, step 2 of the drag). Checked on a test library made for the walk (a 1 x 1 box with a `stud.dat` turned to +X, and a 1 x 2 plate): with the plate turned so its anti-studs face -X and `part.fit` along rays at scene heights 8, 12 and 16 against the side, the engine before the change seated only at 8 and left the plate 14 LDU off at 12 and 16; after it, all three seated the plate's anti-stud 1 on the side stud with a mark at the stud.

## The overlap threshold stays "thicker than 1 LDU", and a seated pin is a fitted pair · 0.6.0 (overlap.py, solid.py; no code changed)

The default is still the proposed one; the owner has not decided what counts as an overlap. 0.5.0 left one question: the check missed 2 of its 158 constructed faults, a 2 by 4 brick sunk 1 LDU into another's top and a 1 by 1 plate pushed 1 LDU into a brick's side. Should the rule be "thicker than 1 LDU", "at least 1 LDU", or need a test finer than the 1 LDU cells near the threshold?

Measured, with a reference made for the purpose in a scratch script (never in the engine): both parts' triangles filled into one shared lattice of 1/4, 1/8 and 1/16 LDU over the region where their cells meet, so that no cell is moved from one part's grid into the other's.
The two missed faults are exactly 1.00 LDU thick at every step, as built. So are the sample car's eight pairs that 0.5.0 called touching: the wheel holder's pin in its rim's hole and each rim in its tyre are drawn 1.00 LDU into each other (volume 45 and 106 cubic LDU), at 1/16 LDU as at 1/4.
No depth test can tell a brick pushed 1 LDU too far from a rim seated as the library draws it, so "at least 1 LDU" would report 8 overlaps in the sample car again, and a finer test would change nothing about those two faults. The rule stays "thicker than 1 LDU", and the two faults stay below what it reports: they are the library's own tolerance.

Where a finer test would matter is the cells' own error near the threshold: a part's cells are looked up in the other part's grid, so a depth can come out one cell more or less than the shared region's. In one half of the library survey below (202 assemblies, 612 pairs), of the 200 unjoined pairs whose cells measure 1 or 2 LDU, the reference put one measured 1 at 1.5 LDU and two measured 2 at 1.0; and measuring every pair the other way round (the larger part's cells into the smaller's grid) changes 10 of the 1,202 survey pairs across the threshold.
The reference costs 70 ms to 1.1 s per pair of distinct parts on this machine (a rim in its tyre is the slowest), against 3 ms for the whole sample car once warm, so it was not built into the check: three pairs in six hundred do not pay for making the car, the stack and every drag ten to a hundred times slower.

The survey again, on the 2026-10 library, the 405 assemblies of 0.5.0 (every 25th shortcut from two starts): 1,202 pairs whose bounds meet, 11 of them joined through connectors.
Measured as `measure` measures (the smaller part's cells looked up in the larger part's grid), 62 unjoined pairs and 1 fitted pair are thicker than 1 LDU, 63 in all, with the 0.5.0 release's code and with this branch alike. Measured with every pair in the file's order, as the 0.5.0 survey's script did, 52 and 1, which is the 53 that survey reported: the difference is the cells' error above, not a change in the check.
The sample car: 0 overlaps and 19 nested pairs. The constructed faults: 156 of 158, missing the same two.

Pins and holes became connector kinds this turn (lane B2's `pin.py`, `axle.py`), and nothing in the overlap check names a kind: `joined` asks the registry, which measures a pin's or an axle's segment by its distance to the line, as it does a bar's. Checked in a scratch process, each pin seated by `settle` with the check on: a pin, a half pin, a friction pin and a long pin in the hole of a 1 by 2 brick with a hole, a friction pin in a 7 hole beam, an axle 2 in a cross hole and an axle 3 in a 1 by 2 brick with a hole: each pair is joined, its solids share at most 1.0 LDU (the collar on the hole's face), it is never blocked, and `check_model` with nested pairs asked reports nothing. The library's models folder has no model with pins, so these pairs were built for the purpose.

Time: no line of the check changed. Processor time of `check_model` over every placement, nested pairs included, each memo emptied, best of three, the 0.5.0 release's tree and this branch run in turn while the machine's load average was 12 to 13: the 2,000 brick wall 178 and 158 ms against 162 and 189 ms, the 33 cars 162 and 152 ms against 148 and 151 ms. Both are above the 0.5.0 figures (178 and 136 ms) by the same amount on the old code as on the new, which is this machine's load, not the check.

## The whole library, before and after the body rule and the bar's side · 0.6.0 (kinds/stud.py, kinds/clip.py, grid.py)

Every file of the 2026-10 `parts` folder, 24,985, derived with no cache by 0.5.0's code (unpacked with `git archive`) and by this lane's code (stud, anti-stud, clip and bar at version 2, without the pin and axle kinds, so only this lane's changes differ), one process each, 965 and 1,038 processor seconds; each part's connectors and its grid fallback reference point compared.
The lists and a sample are kept in the lane's scratch folder (`survey_result.txt`, `survey_full.json`), not here.

| What | Parts | Connectors |
| --- | --- | --- |
| gained anti-studs | 1,095 | 8,186 |
| lost anti-studs | 0 | 0 |
| grid fallback reference moved | 954 | |
| any other connector changed (kind, position, axis, length or source) | 0 | |
| bars | | 4,265 |
| bars that gained a side (`ref`) | 572 | 1,025 |

Gains by the description's first words: minifig heads 425 (the hole under a head takes a stud, as on the figure's neck), moved-to stubs 66, Plate 1 x N with clips, handles and fingers 65, hinge plates 53, Brick 1 x N with clips and handles 38, slopes 26, hinge bricks 26, then electric housings, train track, wings, wedges, car bases.
The largest are hollow blocks with a full grid both ways: the Fabuland house and garage blocks (200 studs, 200 receptacles at y = 216), the 12V transformer case (64 studs on top, 195 receptacles over the 60 `box5.dat` cavities of its bottom at y = 144), level-crossing track (176) and a 6 x 28 train base (168).
Spot checks against the files: 4085c, 6019, 2540, 78256, the hinge plates (Examples 5 to 8), 3665 (one receptacle under the back of the inverted slope), 18746 (the snowboard's two hollows under its studs), 35860, 15407, the transformer and the train base. None was found wrong, so no override was written for the survey; the remedy for one found later is an entry with `remove`.
The grid reference moved only where a body was found on a part whose outline is not whole cells, and in every sampled case onto the lattice: minifig heads from -13 to -10, 41862 from -38.05 to -20, 44674 from -29.73 to -20.
Bars with a side are mostly shield handles (48), pneumatic parts (39), figure accessories, flags (13), chains, boat sterns and wings: the side is the face the rod is drawn against.

## Lane B2's one-line rule for hinge axes agrees with the clip and hinge rules · 0.6.0 (held.py)

Lane B2 changed `hinge_axes` in this lane's `held.py`: a placement joined on hinge freedoms that do not all lie on one line gets no axis. Read against "Turning a seated half" and "The mate of a clip on a bar": a clip's pair is a hinge about its bar, two clips of one part on one bar share that line, and two clips on two bars, or a clip and a hinge finger on different lines, really cannot turn, so giving no axis is right. Stud pairs are spins and stay out of the test, as before, so a clip plate seated on a bar and on studs still offers the bar's line, as in 0.5.0.
Checked with a scratch script on the 2026-10 library: a 4085c on a 87994 answers the bar's line at y -50; a 6019 turned a half turn on a 2540's handle answers the handle's line, x along, at (0, 2, -20); 44301a on 44302a answers (30, -98, 0) along z, opening 180; a 44301a stacked on a 44302a's studs, its finger over the other's, answers none. No change was needed.

## The three pin holes of 3709b, 12 deep for a plate without counterbores · 0.6.0 (overrides.json)

Lane B2's pin holes are found from the face files, and `3709b.dat`, Technic Plate 2 x 4 with Holes, draws its holes without them: a radius 6 cylinder from y 0 to 4 continued by a `stud4a.dat` tube to y 8, at x = -20, 0 and 20. The entry adds three `pin_hole` connectors at (x, 4, 0) along y.
First written 8 deep, the plate's thickness, as `CONNECTIONS.md` "Overrides for these kinds" shows it: a 3673 then seated with its collar origin on the top face, and the overlap check on refused it at 2 LDU, because `connect.dat` draws its collar, radius 8, over the 2 LDU next to its origin, which a beam's counterbore takes and this plate has none for.
At 12 deep, the face 2 LDU beyond each side, the collar rests on the face: a 3673 pointing down seats at y = -2 over the holes at x = -20 and 0, one pointing up from below at y = 10 under x = 20, one pair each, no overlap with the check on. `part.connectors` for 3709b then lists the three holes with source `override` beside its 8 studs and 11 receptacles, which are unchanged; 3001 is unchanged.
The example in "Overrides for these kinds" still reads 8; that section is lane B2's, so the lead is told rather than the text changed here.

## Side-featured plates seated from above, by the engine and by the pointer · 0.6.0 (kinds/stud.py)

Engine, with a scratch script on the 2026-10 library, a 3001 at (0, -24, 0) and each part fitted from a raw pose 8 LDU above the brick's top, its side feature over the brick's edge, overlap check off and then on:
6019 and 4085c turned a half turn seat at (30, -32, 10) with one pair; 2540 at (20, -32, -10), 44301a at (20, -32, -10), 44302a turned at (-20, -32, -10), 4275b and 78256 at (20, -32, 10), 4276b turned at (-20, -32, 10), each with two pairs and no overlap with the check on.
On each, a 3024 or a 3023 put on with `seat_on` seats on the part's own studs, 8 LDU higher, with one or two pairs. 0.5.0's code, same poses: none of them seats; each falls to the grid.
A 2540 held with its handle over the brick's other row of studs is refused: the handle's underside, 2 LDU above the plate's bottom, is within a stud's height, and the blocked-stud test, which uses the whole outline, catches it.
Window, headless Chrome on ports 9210 and 7210, then the built window copied to scratch and served by `vite preview` on 7211 (the dev server reloads whenever another lane saves a window file, and twice the renderer crashed for memory while a dozen agents ran), real pointer events: a 3001 on the ground, each part found by search, picked from its tile, moved over a stud in steps and clicked.
6019 and 4085c landed at (-30, -32, -10), 2540 at (0, -32, -10), 44301a, 44302a and 78256 at (20, -32, -10), each seated on the brick's studs with its clip, handle or finger over the brick's edge; the hover screenshots show the join marks. A 3023 pointed at the seated 2540's stud landed on it at (0, -40, -10).
Screenshots read: each part drawn sitting on the studs, nothing sunk into the brick. Layout shift: no entry at all in any run, and none with a 4x slower processor and a slow network on a fresh load and the 6019's placement. No window file changed.

## Ten well-known parts read by eye against their files · 0.6.0 (kinds)

`./formblocks cli run part.connectors part=<part>` on the 2026-10 library, each answer read against the part's file and its sub-files:
3001 (8 studs from `stud.dat`, 3 tubes and 8 grid receptacles at y = 24: Example 1), 3003 (4 studs, the one `stud4.dat` tube at the centre and 4 grid), 3004 (2 studs, 2 grid; its `stud3.dat` underside bar passed over), 3020 (8 studs, 3 tubes, 8 grid at y = 8), 3024 (1 stud, 1 grid at (0, 8, 0)),
3062b (the open `stud2a.dat` stud and the `stud4od.dat` tube at y = 24; rule G on the outline also finds (0, 24, 0), inside the tube, and the merge keeps the tube's, the walk's first, so the body rule is not tried), 3070b (no stud, 1 grid), 3040 (the move to 3040b followed; 1 stud at the back, grid at z = 0 and -20 under the slope),
2540 (2 studs, 2 grid from the body, three bars with ref (0, 0, 1)), 6019 (1 stud, 1 grid from the body at y = 8 although the clip reaches y = 10, the `clip3.dat` clip at (0, 2, -20) opening to -z). Every number agrees with the files; nothing was found to fix.

## The cache key already follows every kind's version · 0.6.0 (cache.py, kinds)

Asked to make the connector cache key change with any kind's version, I found it does: `ConnectService.info` passes `Registry.versions()`, every registered kind's name and version, and `Cached.valid` refuses a record unless that whole map is equal, so a bump, a new kind or a removed one all derive every part again. No code changed; `CONNECTIONS.md` "Caching and inspection" now says it in those words.
Checked with one cache folder in scratch, 0.5.0's code (all kinds at 1) and this version's (stud, anti_stud, clip and bar at 2) run in turn: 0.5.0 derived 4085c, 2540 and 3001 in 245, 184 and 144 ms and then read them back in 16, 0.4 and 0.3 ms; this version, on the same folder, derived them again (149, 240, 97 ms) with the new anti-studs and bar sides, then read them back in 10, 0.2 and 0.4 ms; 0.5.0 run once more derived them again rather than reading the newer records.

## Pins and axles in the window, and override entries for them · 0.6.0 (kinds/pin.py, kinds/axle.py)

Run in headless Chrome against Vite on port 7220 and an engine on 9220, with real pointer events, screenshots read:
a `3673.dat` standing upright beside a `32524.dat` dragged onto the beam's top seats in a hole with its collar on the top face (position (0, -20, -20)); the dial then shows one ring, "the hinge".
A second `32524.dat` dragged onto the pin's top seats on it at (0, -30, 0), one hole on the pin. Selected, its dial shows the hinge ring about (0, -30, -20); dragging round the ring to -180 degrees puts it at (0, -30, -40), turned a half turn, still joined, no overlap.
In the top view an upright `3705.dat` dragged onto the upper beam's hole at z = 0 goes through both beams: held by its one connector, its first end is the anchor and the axle hangs down through the holes, the snap joins both, and the ground guard lifts it by 29.5 so its lowest face, 0.5 short of its nominal end, rests on the ground.
The upper beam, now on the pin and the axle, two lines, shows the centre's X, Y and Z rings and no hinge ring. A hard load under 4 times processor throttling and a 400 ms, 500 kbit network took 246 s to ready and recorded no layout shift, nor did selecting a part after it; this lane changed no window code.
Override entries: a scratch overrides file giving `3709b.dat` its three pin holes as `pin_hole` entries (position, axis and depth) adds them with `source` `override`, and a matcher removing the end hole of `32524.dat` written with the axis the other way removes it, a hole's axis being a line.

## The connectors table shows ref and length when a part has them · 0.6.0 (report.py)

`part.connectors` answers each connector's `ref` and `length` in its JSON, but the table it prints, the one an override's author reads, had only kind, position, axis and source, so a pin's length, a hole's depth and an axle's cross were not in it.
The table now has `ref` and `length` columns whenever one of the part's connectors has a ref or a length, as the worked examples of clips, bars, hinges, pins and axles in `CONNECTIONS.md` list them; a part with only studs and anti-studs keeps the four columns, so the stud examples read as before.
Checked with `./formblocks cli run part.connectors` in process: 6536 and 3673 print the six columns, 3001 the four.

## A hole of one face is probed for its depth · 0.6.0 (kinds/pin.py, kinds/pin.json)

The library count found 4,085 of 9,539 pin holes with a counterbore at one face only, all taken as 20 deep. Most are `connhol3.dat`, whose bore runs 18 from its face, but housings and connector blocks have shorter ones, and a pin seated in a hole too deep for it would stand 10 LDU off its place.
`PinHoleKind.bore` walks in from the face in 1 LDU steps with eight radial probes from 5.5 to 6.5 (`bore_probe` in `pin.json`), reusing `_probe.Slices` so each step tests only the triangles near it; the depth is where fewer than five probes meet a wall. 20 stays the answer when the first step finds no wall.
On every seventh of the 2,475 files that reach a claimed file: 609 holes measure 18, 27 measure 8, 2 measure 7, 21 come out at 20; 300 parts took 10.23 and 10.38 s of processor time against 10.42 and 10.06 s before the pin module, alternated, so the probe costs nothing measurable. The kind's version goes to 2, so records made with version 1 are derived again.
Paired holes are not probed: their two faces already give the depth. Checked: 3700, 32524 and 2825 have no lone face and give what they gave; 64782 and 15458 (panels) and u9402 (a hub's bottom) give 18 deep holes.

## Pins and axles measured: time, cache, and the earlier examples · 0.6.0 (kinds/pin.py, kinds/axle.py)

Derivation time, 300 parts (every 83rd file of the 2026-10 `parts` folder, no connector cache, one process each), the tree before the pin module (unpacked with `git archive` from the commit that wrote the pins and axles into the specification) and this tree run in turn:
before 10.58 and 10.41 s of processor time, after 10.07 and 10.02 s; wall time swung from 25 to 53 s with the machine's other work. The sample gains 85 pin holes, 11 axle holes, 2 axles, a pin and a friction pin; every stud, anti-stud, bar, clip and hinge count is the same.
The claim is a set lookup per reference and `settle` pairs a part's own faces and pieces, so the cost is lost in the noise.
The cache: a part's record is refused when any kind's version differs (`Registry.versions`), and with this lane's kinds added the map has five more names, so every part cached before is derived again once.
Checked in a scratch process with one cache folder: 3700 and 3704 derived (29.8 and 9.4 ms), read back (0.0 ms), then with `pin_hole` set to version 2 derived again and read back, and the same for `axle`.
The earlier examples, run with `./formblocks cli run part.connectors` against the engine with B1's "feat(connect): give a plate with a clip, handle or hinge finger the anti-studs under its body" and "fix(connect): a clip seats on a bar only with its body turned away from the bar's part" in:
3001, 3023, 3068b, 3039, 4085c, 87994, 2540, 44301a, 44302a, 4275b and 4276b give the tables of Examples 1 to 8 as they now stand.
The worked snaps (brick on brick, the clip along a Bar 3L at the Stud step, the hinge rows) give the same seats with this lane's kinds as without them, run in one process on each tree.
The brick on brick seats squarely with its 8 anti-studs on the lower brick's 8 studs (`joined` also lists 8 ground studs, because the lower brick was put at the origin, below the ground, where its studs meet the lattice).

## A part joined on two lines gives no hinge axis · 0.6.0 (held.py)

Pins made the case common: a beam on two pins in two holes has two hinge pairs, each a turn about its own pin, and `placing.hinge_of` took the first, so the dial turned the beam about one pin and tore it off the other.
`CONNECTIONS.md` "Turning a part on a pin or an axle" says a placement turns about an axis only when every hinge axis it is joined on lies on that one line; `hinge_axes` now answers nothing otherwise, which also covers a part on two hinges whose lines differ, so `part.pivot` falls back to the centre and its X, Y and Z.
Several axes on one line stay (a pin through two beams, an axle through two holes of one part, the two halves of one hinge), and pairs that are not hinges (studs, an axle locked in a cross hole) are not looked at, as before.
The test is in `held.py` because both callers, `part.pivot` and the turn's check of a hinge, read `hinge_axes`; the window and the commands are unchanged.
Checked through an engine on port 9220: a `32524.dat` on two `3673.dat` in two holes of another `32524.dat` answers the centre; one of the pins, joined to both beams on its one line, answers its hinge; the beams on one pin of Example 10 still answer theirs.

## Axles and axle holes: sections joined, crosses compared · 0.6.0 (kinds/axle.py, kinds/axle.json)

`axle.py` registers `axle` and `axle_hole` from one base class over the two tables of `axle.json`; both claim 1 LDU sections scaled along their length and join pieces on one line either way round, an axle into a segment from one end, a hole into its middle with its depth.
The axle declares both its partners, `axle_hole` and `pin_hole`, so the pin module names nothing of axles and the registry turns the axle's mate round for either hole.
The mate reuses the clip's slide along a bar (`_shaft.slide_place`, the same arithmetic as `clip.place_on_bar`): grid steps from the axle's middle while proposing, the hole's own projection while counting, so every hole an axle passes through counts.
For an axle hole the two refs, each projected at right angles to the axle, must be a whole number of quarter turns apart within `cross_degrees`; a missing ref (an override that gives none) is not compared. The freedom is a slide there and a hinge in a round hole, so `hinge_axes` reports an axle turning in a beam and never one locked in a wheel.
`axleend2.dat` counts as a 2.5 LDU end piece from the axle's nominal end, its own y = 0, though its faces start at 0.5, so `3704.dat` is 40 long, the length its name gives, and `4519.dat` 60.
An axle under 4 LDU is dropped (`least_axle`): the walk meets short axle stubs inside axle pins' ends that hold nothing.
Checked with `./formblocks cli run part.connectors`: `3704.dat` one axle of 40 from (20, 0, 0), `3705.dat` 80, `43093.dat` a friction pin and an axle of 20, `3713.dat` one axle hole at the origin along z, 20 deep, `32054.dat` its stop bush's axle hole, `2825.dat` two axle holes 10 deep; and through an engine on port 9220, an Axle 4 through two stacked `32524.dat` and a `3713.dat` onto it, which a 45 degree turn keeps off.

## Pins and pin holes: pieces by name, faces paired into holes · 0.6.0 (kinds/pin.py, kinds/pin.json, kinds/_shaft.py)

`pin.py` registers `pin` and `pin_friction` from one class, each claiming the files whose `kind` in `pin.json` is its own, and `pin_hole`, which claims the `peghole` face files.
The walk merges connectors of one kind that share a point before any `settle` runs, and `merge` folds two connectors with a length when their lengths agree and their axes are parallel either way.
So a raw piece is made with its middle as `position` (`_shaft.piece`): the two halves of `3673.dat` share their collar point and run opposite ways, and as pieces their middles are 20 apart, where by the collar they would have been folded into one.
For the same reason a raw face is the stretch from the face to the counterbore's floor, not the face point: two holes back to back share a face plane but not their counterbores.
`settle` then joins pin pieces one way round only (`join(aligned=True)`), so `6558.dat` gets its 40 long side as one pin, and pairs faces nearest first, so a fork's lugs pair within themselves.
A pin's `position` is its tip and its axis points to the collar, because the finished pins of one part may share a collar point too and must not be merged by `derive`'s second `merge`.
The mate is the pin's (`PinKind.mate`); `pin_hole` declares no partner and the registry turns the pin's mate round, as for a bar, so the place along the shaft is worked out in one place (`_shaft.collar_place`, `_shaft.seat`).
Pins do not take the grid step (`takes_step` false): a pin goes in until its collar stops it.
Checked with `./formblocks cli run part.connectors` on the 2026-10 library: `3673.dat` two pins, `2780.dat` two friction pins, `6558.dat` friction pins of 20 and 40, `4274.dat` a pin and its stud, `32524.dat` seven holes 20 deep, `3700.dat` one hole at (0, 10, 0) along z, `2825.dat` two holes 10 deep, `32054.dat` a friction pin of 40.

## Derivation time for 300 parts, before and after · 0.6.0 (kinds/stud.py)

Every 83rd file of the 2026-10 `parts` folder (302 parts), derived with no cache in one process each, processor seconds, three code versions run in turn three times over so the machine's load (15 to 36 on two processors, a dozen agents) falls on each alike: 0.5.0's code, unpacked with `git archive`; this version as first written; and this version with the early exit below.
A profile of the first version put the extra time in two places: `body_footprint` scanning every vertex of parts whose studs' rectangle is the outline itself (baseplates, parts with solid bottoms), where rule G on the body can only repeat what the outline gave, and the bars' side probes. The first is now skipped before the scan, and `CONNECTIONS.md` step 2 says a body as wide as the outline is not tried; the second runs only for bars that were found and was left as it is.

| Run | 0.5.0 | 0.6.0 first | 0.6.0 with the early exit |
| --- | --- | --- | --- |
| 1 | 9.84 | 10.15 | 10.55 |
| 2 | 9.90 | 10.70 | 9.93 |
| 3 | 9.32 | 10.27 | 9.92 |
| median | 9.84 | 10.27 | 9.93 |

An earlier round, before the early exit, alternating only the first two: 9.60, 10.07, 12.76 against 10.39, 11.57, 15.66 while the load climbed. All three versions find the same 791 anti-studs on the sample (715 before 0.6.0), 56 bars, 2 clips, 7 hinge halves and 2,214 studs.

## A clip mates on a bar only with its body away from the bar's part · 0.6.0 (kinds/clip.py, kinds/clip.json)

0.5.0's fault: the mate put the clip's centre on the bar's line and never asked which side of the bar the clip's own part went, so a 6019 held unturned over a 2540 seated at (0, 0, 0) with its plate inside the handle's plate; with the overlap check on it was blocked at 8 LDU, with it off it went in.
The rule is in the connectors, not in the overlap check, so it holds with the check off, the snap stays a pure function of connectors, and `joined`, `hinge_axes` and the count of pairs all agree, since each asks the same `mate`.
A clip's `ref` already gave its opening, so its body is `-ref`; the bar was missing the other half, so `BarKind._side` probes the eight directions again from 7.75 to `side_reach` (12) over each found bar's run and keeps the normalised sum of those that meet the part as the bar's `ref`.
The probe runs only for bars that were found, with its own `Slices` at the longer reach, so the free-length test and its cost are as before. `clear` takes the clip's `-ref` across the bar's axis and refuses the pair when it is less than `clear_degrees` (85, a right angle less the mate's 5 degrees) from the bar's ref; `place_on_bar` asks it first, for both kinds' mates.
The clip module's version goes to 2, so cached bars are derived again with their side.
The task offered a second reading, letting the snap pick a free turn of the clip about the bar; it was not taken, because the part would then land in a rotation the person did not give, against `SPEC.md` 7.3. `CONNECTIONS.md` "Snapping never turns a part" says how the person turns it instead.
Checked with a scratch script on the 2026-10 library, 0.5.0's code against this: 2540's three bars face +z, its plate; 60478's and 18649's end handles face back along x to theirs; 87994 has no side.
The 6019 over the 2540 unturned, overlap check off: 0.5.0 seated it on the handle at (0, 0, 0); now the clip pair is not offered and it takes the next seat as held, its stud in the 2540's anti-stud at (10, 8, 0), with its clip against the handle, which the check, when on, refuses at 5 LDU.
Turned a half turn: seated on the handle at (0, 0, -40) with the check off and on, no overlap, as before; at the two end stretches at (-16, 0, -40) and (16, 0, -40); a quarter turn about x either way, body up or down, at (0, -18, -22) and (0, 22, -18), no overlap. A 4085c on a 87994 seats as in the clip-height table.

## Worked examples 5 to 8 and the worked snaps, old and new · 0.6.0 (kinds/stud.py, grid.py)

Recomputed by hand from the part files and checked with a scratch script that ran 0.5.0's code (unpacked with `git archive`) and this version's on the same 2026-10 library, overlap check off and then on.

| What | 0.5.0 | 0.6.0 |
| --- | --- | --- |
| Example 5, 4085c | clip (0, 4, -20), stud (0, 0, 0); no anti-stud, outline z -24 to 10 | the same and anti-stud (0, 8, 0), body x and z -10 to 10, bottom 8 |
| Example 6, 2540 | three bars, two studs; no anti-stud, outline z -26 to 10 | the same and anti-studs (-10, 8, 0), (10, 8, 0) |
| Example 7, 44301a and 44302a | one hinge half, two studs each | the same and anti-studs (-10, 8, 0), (10, 8, 0) each |
| Example 8, 4275b and 4276b | one hinge half, two studs each | the same and the same two anti-studs |
| Second 4085c held at -50 by one at -50 | refused, the bar's stretch taken | seated, two pairs, clip at -42, hung under the first |
| Second 4085c held at -37 | seated at -30, one pair | seated at -42, two pairs, as above |
| 44301a unturned at (2, -101, 1) over 44302a | not seated | seated at (0, -108, 0) on its studs, 2 pairs, no overlap |
| 4275b turned over 4275b | not seated, grid (54, -104, 10) | not seated, grid (60, -104, 10) |
| Examples 1 to 4, brick-on-brick table, clip-height table, hinge rows 1, 3, 4 | as written | identical, every number |

The two seats that changed are real seats: a plate hung under another by its stud and two plates stacked; neither is an overlap with the check on.

## The grid fallback rounds a side-featured part by its body · 0.6.0 (grid.py)

The cache keeps a part's measures and connectors, not its body footprint, and the shape record belongs to the overlap lane; but the body's cells are already in the connectors as the rule G anti-studs, and for a part whose outline is not whole cells every one of those came from the body.
So `reference_point` takes the first anti-stud of source `grid`, turns it with the part and steps 10 back in x and z to a cell corner; rounding that corner puts every body cell on the pitch. Only upright parts whose outline is not whole cells take this path, so a regular part is rounded as before.
Checked with a scratch script, 0.5.0's code against this, a raw pose at (3.3, -7, 5.2) unturned and a quarter turn, Stud and Plate steps: 4085c, 6019, 2540, 44301a, 4275b and 78256 had their studs at z = 4, 6, 5.35, 14 or 14.03 and now at 10 + 20k (Stud) and 10k (Plate); 3001 and 3023 answer exactly as before.

## Rule G runs again on the body the studs stand on · 0.6.0 (kinds/stud.py, kinds/stud.json)

0.5.0 built this and took it out because it changed worked examples 5 and 6; this version changes them on purpose.
`open_cells` keeps rule G on the outline exactly as it was and returns its answer whenever it finds one anti-stud or more, so nothing that had a grid can change.
Only when it finds none and the part has upward studs does `body_footprint` make the rectangle round those studs, take the body's own bottom plane from the vertices strictly inside it and check that the body's walls reach its edges, and `grid_cells` (the old loop, unchanged) runs on that.
The studs come to `from_mesh` in the settled connectors it was already given, so the walk and the kind interface are unchanged; the stud kind's name is a module constant so the anti-stud kind can pick its partner's connectors without a literal.
A body equal to the outline is not tried twice. `body_inset` (0.5) joins the grid data, and the stud module's version goes to 2 so every cached part is derived again.
Checked with a scratch script on the 2026-10 library: 4085c and 6019 gain an anti-stud at (0, 8, 0), 2540, 44301a, 44302a, 4275b, 4276b, 78256, 11476, 60470a and 63868 gain two at (-10, 8, 0) and (10, 8, 0); 6019's bottom plane for the body is 8 although its clip reaches 10.
3001, 3023, 3068b and 3039 give the same connectors, cells and footprints as the code before this change, and the brick-on-brick table gives the same mated and blocked counts row by row (8, 6, 4, 4, 4 seated; 3 with 5 blocked, 2 with 4; no candidate at (10, 0); 2 on 3023; 3 with 1 blocked on 3710).

## A fitted pair whose solids cut into each other is still an overlap · 0.5.0 (overlap.py)

The clip and bar mate puts the clip's centre on the bar's line and does not ask which side of the bar the clip's own part lies on. So in the window a Plate 1 x 1 with Clip Horizontal (`6019.dat`) held over a Plate 1 x 2 with Handle (`2540.dat`) seated with its plate inside the other plate, and because a joined pair was skipped by the overlap check, even with the check on nothing refused it or reported it. Joined pairs are now measured by their solids too: `check` and `check_model` report a joined pair whose solids share more than 1 LDU, and never report one as nested.
The test is safe for real joints because a seated stud stands in the hollow it fits, hinge fingers interleave and a clip's jaws close round the bar, so their solids do not cut into each other: measured on the sample car, the pyramid, a 2,013 placement set of 33 cars and a 2,000 placement stack (the overlap check's own test models, kept outside the repository), and a model of a clip seated on a Bar 3L and two seated hinge pairs, no joined pair's solids overlapped, and every count stayed as it was (car 0 overlaps and 19 nested, 33 cars 0 and 627, 2,000 stack 0 and 0). Where a solid is missing (a part the library lacks) a joined pair is still skipped, as before, since the outline alone would flag every seated stud. With the check on, `part.fit` of the 6019 over the 2540 is now blocked at 8 LDU, and the 6019 turned a half turn in front of the handle seats with one pair.
Whole-model checks after a fresh open took 72, 10, 110 and 158 ms on those four models, against 136 ms for the 33 cars and 178 ms for the stack when the check was written.

## A clip on a bar is a fitted pair, not a nested one · 0.5.0 (overlap.py)

`joined` looked for two connectors within 0.5 LDU of each other before asking the kinds whether they mate. A bar is a line: its connector's position is one end, so a clip seated in the middle of a bar was never within reach of it, the pair was not joined, and the check listed it as nested. SPEC.md 8.2 says parts joined through seated connectors are never reported, nested or not. The reach is now the distance to the bar's segment whenever either connector is of a kind that spans (`Registry.spans`), the same distance the snapping index uses; point connectors keep the squared distance test. Checked on an engine on 9270 with the 2026-10 library: a Bar 3L at (0, -100, 0) with a Plate 1 x 1 with Clip seated on it at y -70 went from 1 nested pair to 0; the sample car stays at 0 overlaps and 19 nested pairs, the pyramid at 0 and 0.
SPEC.md 8.2 now calls such a pair fitted and says nested means a pair whose outlines meet, whose solids do not, and which no seated connector joins. Question for the owner, unchanged in substance: should a part that sits in another's hollow with no connector holding it there (a rim in its tyre, a pin in a hole) be reported as an overlap, or only counted apart unless asked, as the proposed default does?

## What the check finds in the library's models, and the rule chosen from it · 0.5.0 (overlap.py, solid.py)

The owner has not decided what counts as an overlap.
Proposed default, awaiting that decision: a pair is an overlap only when the parts' real solids share a region more than 1 LDU thick; a pair whose outlines meet without that is nested, is never counted, never blocks, and is reported apart (`nested_count` always, the pairs themselves when `overlap_nested` or the command's `nested` asks).
The question for the owner: should a part that sits inside another's hollow without cutting into it (a rim in its tyre, a pin in its hole, two hinge halves) be reported as an overlap, or only counted apart unless asked?

The library's models folder holds two models, `car.ldr` and `pyramid.ldr` (`car.dat` and `pyramid.dat` are one-line pointers to them).
The pyramid's 13 bricks give no pair under any rule below.
The car's 20 pairs of 0.4.0, measured on the 2026-10 library with `overlap.check nested=true` and the grids of `solid.py`; box and slabs are the 0.3.0 and 0.4.0 depths, real depth is the intersection's thickness and real volume its size:

| Pairs | Parts | Box | Slabs | Real depth | Real volume | A person would say |
| --- | --- | --- | --- | --- | --- | --- |
| p2 and p56, p57; p4 and p54, p55 | 4600 wheel holder, 4624 rim | 11 | 5.5 | 1 | 40 | not a fault: the holder's pin in the rim's hole, faces touching |
| p2 and p60, p61; p4 and p58, p59 | 4600, 3641 tyre | 11 | 5.5 | 0 | 0 | not a fault: the pin passes through the tyre's open middle |
| p54 and p58, p55 and p59, p56 and p60, p57 and p61 | 4624 rim, 3641 tyre | 15 | 4 | 1 | 85 | not a fault: the rim seated in its tyre, faces touching |
| p19 and p60, p61; p20 and p58, p59 | 3788 mudguard, 3641 | 3 | 3 | 0 | 0 | not a fault: the tyre turns under the arch with room to spare |
| p23 and p24 | 3937 hinge base, 3938 hinge top | 13 | 4 | 0 | 0 | not a fault: the two halves interlock as made; joined since lane B2's hinge kinds |
| p50 and p52 | 4214 roof holder, 4213 roof | 7 | 3.5 | 0 | 0 | not a fault: the holder's lugs in the roof's slots |
| p15 and p50 | 4079 seat, 4214 | 4 | 4 | 0 | 0 | not a fault: the seat's back under the holder's frame, not touching |
| p18 and p49 | 3829c01 steering wheel, 3823 windscreen | 13.7 | 7.5 | 0 | 0 | not a fault: the wheel in the hollow under the windscreen |

None of the 20 is a fault; 8 touch (depth 1, a sheet one cell thick where two faces meet), 12 do not touch at all. Since the slab test sees only outlines, every one of them was a hollow it could not see.

Two models are too few to choose a rule from, so the library itself was used as a second set of parts put together by design: its shortcut files that place two or more whole parts (5,056 of them), every 25th taken from two starting points, 405 assemblies, of which 314 have parts whose whole bounds meet, 1,200 such pairs not joined through connectors.
And a set of faults was constructed (`faults.ldr`, kept in the lane's scratch folder, not here): a 2 by 4 brick pushed half way into another along x, down and along z, with both turned and with one turned against the other, at 0, 15, 30, 45, 60, 90 and 135 degrees about y, x, z, (1, 1, 1) and (1, 2, 3), 140 pairs;
a brick sunk 1, 2, 3, 4 and 12 LDU into the top of another; a 1 by 1 plate pushed 1, 2, 4 and 10 LDU into a brick's side; a tyre half into a brick; a rim moved 3 LDU across inside its tyre;
a brick on its side with its studs pushed 4 LDU into another's wall; a brick and a 1 by 1 plate clipping a brick's corner by 2, 3 and 4 LDU both ways; 158 pairs. What each candidate did:

| Candidate | Car's 20 | 1,200 assembly pairs | 158 faults found |
| --- | --- | --- | --- |
| Body box, 0.3.0 | 20 | 1,182 | 155: misses the 1 LDU pushes and the studs pushed into a wall |
| Slabs, 0.4.0 | 20 | 1,102 | 155, the same three missed |
| Real solids, any shared cell | 8 | 298 | 158 |
| Real solids, thicker than 1 LDU (chosen) | 0 | 53 | 156: misses only the two 1 LDU pushes |
| Real solids, thicker than 2 LDU | 0 | 23 | 152: also misses the 2 LDU sink, push and both 2 LDU corner clips |
| Real solids, thicker than 3 LDU | 0 | 19 | 149 |
| Thicker than 1 LDU and at least 1 percent of the smaller part's volume | 0 | 29 | 153: misses the 2, 3 and 4 LDU corner clips between two bricks |
| Joined through connectors, on top of any of these | drops the hinge pair, 1 | already left out | none of the faults is joined |

Every half-way brick is found at every turn tried, the shallowest at 5 LDU deep (one brick turned 90 degrees about (1, 1, 1) against the other), well above the tolerance.
The tolerance of 1 LDU is the smallest the 1 LDU cells can honour: two faces that touch fill one cell on each side at most, and the car's 8 nested pairs (the wheel holder's pins in their rims and the rims in their tyres) all measure exactly 1: they do not touch, the library draws them 1 LDU into each other (corrected in 0.6.0).
A larger tolerance lets real 2 LDU faults through for 30 fewer assembly pairs; a volume share drops corner clips that a person would call faults, so neither was taken.
A convex decomposition was not tried: a tyre's convex hull is a solid disc, so the rim in it would still overlap unless the tyre were cut into many pieces, which needs a decomposition library the engine does not have, and the cells already follow the hollow exactly.
The 53 assembly pairs left over are parts drawn into each other in the library itself: the inside parts of electric housings (IR remote, pole reverser, distance sensor), a rim's pinhole insert, figure parts, a gearbox's halves, a few rims and tyres modelled 2 or 3 LDU into each other; `SPEC.md` 8.3 says such parts can show an overlap that is there by design.

## The check on 2,000 placements, before and after · 0.5.0 (overlap.py)

A model repeats itself: every wheel sits in its tyre the same way, every brick on the one below it the same way.
The answers of `measure` and of `joined` are therefore kept by the two part names and the second placement's pose seen from the first (rounded to a millionth, with the first's determinant for a scaled placement), not by the two poses in the model, so 33 copies of a car cost one car, and a ghost moved along a wall meets the same relative poses again.
The joined memo also keys on the parts' connector tuples, so an overrides edit that moves a connector is not answered from before.

Measured with `check_model` over every placement, nested pairs included, best of three, in processor time of one engine process (the machine runs a dozen agents on two processors, so wall time swung by a factor of three between runs; the processor times below repeated within 10 percent), on the 2026-10 library with all grids already in the disk cache, and each memo emptied before every "new" run:

| Model | Placements | Pairs found | 0.4.0 slabs | 0.5.0 solids | 0.5.0 asked again |
| --- | --- | --- | --- | --- | --- |
| a wall of 2 by 4 bricks, ten courses of 200 in running bond | 2,000 | 0 | 301 ms | 178 ms | 165 ms |
| 33 sample cars side by side | 2,013 | 627 (0.4.0: overlaps; 0.5.0: 0 overlaps, 627 nested) | 396 ms | 136 ms | 129 ms |
| the sample car | 61 | 19 | 10 ms | 12 ms | 3 ms |

The pairs are 19 and not 20 per car because lane B2's hinge kinds, registered this turn, join the hinge 3937 to 3938, and joined pairs are never reported.
Filling the grids is the cost the table leaves out: the car's 26 distinct parts take 0.6 s the first time a library is used (their meshes already flattened) and are read from `cache/solids` after that, 2 ms each. Through the command line against an engine, `overlap.check` reports its own time as `ms`: 30 ms for the car once warm.

## Probing bars no longer doubles the derivation time · 0.5.0 (kinds/_probe.py, kinds/clip.py)

Measured on 300 parts (every 83rd file of the 2026-10 `parts` folder, no cache, the code before this lane's work unpacked beside it with `git archive` and run in turn with the current code): before the change 7.6 and 8.9 s, with the bar probes 18.5 and 16.8 s. A profile put half of it in `Slices`, which projected every triangle of the part onto every candidate line, though most candidates are the 4 LDU solid bars under 1 x N plates and the short pins of round parts. Two cuts: a stretch shorter than the least free length (6) is not probed at all, since it can never give a bar, and `Slices` drops triangles whose box lies outside the stretch's box grown by the probe's reach before projecting anything. After: 11.6 and 8.9 s against 13.0 and 8.9 s for the old code in the same runs, so within the machine's noise, with the same 56 bars, 2 clips and 7 hinge halves on the sample, and the bars of 87994, 2540, 60478 and 18649 and the stud examples unchanged.

## An override matches a line either way round · 0.5.0 (overrides.py, kinds)

A matcher with an axis removed a connector only when the two axes agreed within 5 degrees. For a clip, a bar or a hinge half the axis is a line whose sign the derivation picks from the primitive (the two halves of a dual click finger even give opposite signs), so an author writing `[0, -1, 0]` for a bar the walk wrote as `[0, 1, 0]` would see the entry reported stale for no reason. Kinds now say whether their axis is a line (`Kind.line`), and a matcher accepts the opposite axis for those kinds only; studs and anti-studs match as before. The reader looks the kind up in the registry when it matches, so it still names no kind. Checked: a throwaway overrides file removing 87994's bar with the axis written downward leaves the part with no connectors and no stale matcher.

## The hinge axes a placement is joined on, for the rotation lane · 0.5.0 (held.py, __init__.py)

Lane B3's turn by the pointer and the fine angle needs, for a placement, the lines it may turn about. The interface was agreed in writing before it was built (`hinge_axes`, `HingeAxis`, `hinge_motion`, `turn_about`) and is kept as written. `hinge_axes` never names a kind: it asks each paired connector's mate for its freedom and keeps the joined pairs whose freedom is a hinge, so a clip on a bar is reported as well as the hinge halves, and a later hinge kind is reported with no change. The point is the half's own point, or for a segment kind the partner's (a clip on a bar turns about the clip's centre on the bar's line). The axis goes out in the scene's axes through `app.mesh.scene.to_scene`, imported only when the function runs, so the conversion stays in its one place and the package still imports without the array library.
`angle` is signed about the placement's own axis, from the partner's ref to its own, so the lane can show the opening and limit it later. `hinge_motion` is a turn about a line through the axis point (Rodrigues' formula); composed before a pose it moves the placement and anything moved with it rigidly, and the joined point stays where it was. Checked on a scratch model built from the 2026-10 library: 44301a joined to 44302a reports one axis at scene (30, 98, 0) along z, opening 180; turned by 90, -45 and 30.5 degrees it is still joined, reading -90, 135 and -149.5; a 4085c on a 87994 reports the bar's line and stays joined after the same turns.

## A part held by a clip or a hinge half is anchored by it · 0.5.0 (held.py)

A bar is seen from the side, so the face the pointer meets on it looks sideways, where the raw pose used the centre of the part's bottom face: a 1 x 1 plate with a clip then had its clip 20 LDU or more from the bar and never came within reach. "The anchor" in `CONNECTIONS.md` adds the case: a connector of a kind that does not rest on a face (neither the ground's kind nor a partner of it, so the rule names no kind) is the anchor when the person holds the part by it, whatever the face, and, for a part from the palette over a face looking sideways, its nearest such connector to the bottom centre is. `face_kinds` gives that set from the registry. A stud-only part has no such connector, so its anchor is what it was. The quarter turn of a part held by such a connector is about the vertical, since turning a clip about its own axis never lines it up with a bar.
Checked through the engine on port 9220: a 4085c pointed at the side of a standing 87994 at heights 50, 33 and 62 in the scene seats at y = -50, -30 and -70; a 3001 pointed at the same spot falls to the grid as before.

## The snap reaches to a bar's whole length and shares it between clips · 0.5.0 (snap.py, fit.py)

The snap's own index kept each connector in the 20 LDU cell of its `position`, and looked partners up by distance to that point; a bar's position is one end, so a clip held over the far end of a 60 LDU bar found nothing. Connectors of kinds that `spans` now live in a short list beside the cells, are found by their segment's box, and are measured by distance to the segment (`to_segment`), which is "Reach to a line". `around` asks the right question for either shape of the held connector too, so a part carrying a bar finds clips along it. Occupancy keeps a list of taken stretches per bar from each mate's `at` and `span` instead of taking the bar whole; a proposal or a pair whose stretch overlaps a taken one by more than the mating distance is dropped.
Proposals pass the grid step to the mate (`SnapSettings.slide_step`); counting pairs passes none, so a second clip of the same part that lies on the bar between two steps still counts as joined, as it physically is. `fit` fills `slide_step` from the grid step's across value when the caller left it at 0, so the window and `part.fit` slide in Stud, Plate or Fine steps without either knowing about bars. Checked through `./formblocks cli` on an engine on port 9220 with the 2026-10 library: a 87994 bar standing from y = -80 to -20 and a 4085c held with its clip near it at y = -55, -37, -26 and -73 seats at y = -50, -30, -30 and -70 (the middle of the bar and 20 either side); with one 4085c placed at -50 the same fit is refused, a turned one at -30 seats.

## Clips by name, bars by shape · 0.5.0 (kinds/clip.py, kinds/clip.json, kinds/_probe.py, connector.py)

Clips are found as studs are, by exact primitive name with the grip's centre, axis, opening and width per file in `clip.json`. Bars have no primitive, so `BarKind` claims the three whole-circle cylinders and makes one provisional piece per radius 4 reference (`source` `cylinder:<file>`, from its start along its run); claiming them is safe because a cylinder file holds no connectors, and it keeps the stud and tube walk exactly as it was. `settle` then joins pieces on one line and keeps only the runs where eight probes from radius 4.25 to 7.75 cross no triangle of the part, which is where the specification's free length is. The probes test only the triangles whose run along the bar covers the sample (`_probe.Slices`, binned per LDU) and that come within the probe's reach of the line, so a 60 LDU bar costs 480 probes against a handful of triangles each.
`_probe.py` starts with `_` so `kinds.load` does not import it as a kind. `merge` used to fold any two connectors of a kind closer than 0.5 LDU; two bar pieces that start at one point and run different ways are not the same bar, so connectors with a length now merge only when their lengths agree and their axes are parallel; for length 0, studs, anti-studs and hinge halves, nothing changed. The clip's mate is `place_on_bar`: the projection of the clip's centre on the bar, moved to the nearest grid step from the bar's middle inside the stretch the jaws fit in; the bar's mate is the same seen the other way round.
Checked on the 2026-10 library: 87994 gives one bar of 60, 2540 three (the 12 between the handle's legs and the 8 beyond each leg), 60478 one of 8 on the end, 4085c a clip at (0, 4, -20) and 63868 one at (30, 2, 0) along z; 15712, whose jaws are drawn from cylinders, gives none, as the specification says. 3001, 3023, 3068b, 3039 and 3003 give exactly the studs and anti-studs they gave before.

## Hinge halves: one class, six kinds, one data file · 0.5.0 (kinds/hinge.py, kinds/hinge.json)

`CONNECTIONS.md` "Hinges" makes each half of a joint its own kind so a half never seats on its twin, and keeps the click, plate and arm systems apart because their sizes differ. So `hinge.py` is one `HingeHalf` class registered six times from the `families` of `hinge.json`, each instance claiming only the files whose `kind` is its own; adding a family is a data change. The per-file point, axis and ref were measured in the 2026-10 library with a scratch script outside the repository (the pins, click positions, knuckles or discs give the axis; the middle of the knuckles the point; the side the file meets its part the ref) and are the numbers of the specification's table. A file in `halves` that names a kind no family has stops the engine, as a broken stud list does.
The refs must be 30 degrees apart for a mate; the check projects both into the plane at right angles to the first half's axis, so a slightly tilted partner is judged on its turn about the axis only. Checked against the library: 44301a and 44302a, the locking 1 x 2 hinge plates with one and two fingers, both give their half at (30, 2, 0) on the z axis with the ref pointing back along -x, so one turned half round about the vertical and moved 60 along x meets the other; 4275b and 4276b give (30, 4, 0); the arm pieces 3612 and 30015 give a two finger half at z = -12 and a three finger half at z = 12.

## A mate can say where along a bar it sits, and a kind can take the grid step · 0.5.0 (kinds/__init__.py)

A clip on a bar needs two things the stud's mate never did: the grid step, because `CONNECTIONS.md` "The mate of a clip on a bar" moves the clip in grid steps from the bar's middle, and a way to say which stretch of the bar it took, because "What a bar can still take" lets several clips share one bar. `Registry.mate` now takes an optional `step` and hands it only to kinds that set `takes_step`, so `stud.py` keeps its two-argument `mate` and its version, and `Mate` carries `at` (where along the sliding partner the mate sits) and `span` (half the stretch it takes), both kept when the mate is turned round. `spans` marks kinds whose connector is a segment from `position` along `axis` for `length`, so the snap can measure reach to a line without naming a kind. `parallel` and `line_mate` are the mate of two lines either way round with a hinge freedom, which the hinge kinds use. Checked with the selfcheck; the stud mate is unchanged.

## Depths and volumes are rounded to a millionth · 0.5.0 (solid.py)

A placement read from a file carries a turn written to nine places, whose determinant is 1 only to about 1e-10, and `meet` scales its cell size by the cube root of that determinant.
A one-cell intersection then measured 1.0000000002 LDU and passed the 1 LDU tolerance: five pairs of a palm tree's trunk segments and two curved track pieces in the library's own assemblies were reported as overlaps for that alone. Both answers are now rounded to six places, which is far below a cell.

## Overlap, nested, or neither: the rule the measurements chose · 0.5.0 (overlap.py)

`measure` decides a pair in four steps, cheapest first. The whole bounding boxes (studs included), shrunk by the 0.5 LDU margin and placed as oriented boxes, must meet, or there is nothing to say.
Pairs joined through mated connectors are dropped, as before, before anything costly. The two grids of `solid.py` are then compared: an intersection thicker than `TOLERANCE`, 1 LDU, is an overlap, with its depth and shared volume.
Otherwise, when the body slabs of 0.4.0 still meet, one part is inside the other's outline without cutting into it, and the pair is `nested`. Anything else is neither.
When either part has no grid (missing from the library, or no store installed, as for a caller that builds the package without the engine), the 0.4.0 slab test answers alone and every hit is an overlap, so nothing is lost where the real shape is not known.

The broad test takes the whole bounds and not the body box because studs are solid in the grids: the body box test let through a brick turned on its side with its studs pushed 4 LDU into another's wall (it found nothing, the grids find 4 LDU).
The cost is that a stacked pair now reaches the joined test; that test was rewritten without a function call per connector pair, and `check_model` now tests the placements' world boxes and skips the oriented test when both turns are whole quarter turns, where the two are the same.
Answers are kept by part names and poses in a memo of 50,000 pairs, so a second check over an unchanged model, and a ghost held still, cost almost nothing.

Nested pairs never block placing, moving or turning, whatever `overlap_nested` says: blocking them would make the sample car unbuildable with the check on, since every rim has to go into its tyre.
`check` (the fit) and `overlaps` therefore answer real overlaps only, and `check_model` hands nested pairs back only when asked. `Overlap` gained `kind` and `volume` with defaults, so the callers in other lanes that build one from three values keep working.

## A part's real shape as a grid of 1 LDU cells · 0.5.0 (solid.py, services/connect_host.py)

The boxes and slabs of 0.4.0 cannot see a hollow: a slab spans the walls on both sides of a tyre's hole, so whatever sits in the hole is inside the slab. The overlap check needs the part's own solid, and it needs it in a form two parts can be compared in quickly.
`solid.py` fills a grid of 1 LDU cells, in the part's own axes, with the inside of the part's triangles, from the mesh lane's flattened mesh (`app.mesh.part_mesh`, studs included, turned back into LDraw axes through `from_scene`, the one conversion).
A cell is inside when its centre is: rays are cast along x, y and z through the cell centres, each triangle crossed adds one when the ray enters the part through it and takes one away when it leaves (the mesh lane already turns every certified triangle to face out, through INVERTNEXT and mirrored placements), and a cell is inside for that axis when the sum is above zero;
a triangle with no certified winding toggles inside and outside instead.
The three axes vote and two of three wins, so a ray that grazes a shared edge, or a part whose surface is not quite closed, costs a few cells and not a streak. Cell centres are moved off the whole and half LDU by a few hundredths (`JITTER`), because LDraw coordinates sit on those values and a ray through a vertex would be counted twice.
Faces of zero thickness (a sticker, a flag) have no inside and give an empty grid.

The grid is the inside of the surface as LDraw draws it, so a closed body comes out right: 3001 gives 39,344 cubic LDU against about 39,600 worked by hand from its walls, top, three tubes and eight studs, 3024 gives 3,072 against 3,076, 3811 2,097,104.
A part with more than 24 million cells is filled at 2 LDU, then 4, and the step is kept with the grid.
Filling takes 20 to 200 ms for ordinary parts and 4 s for a 32 by 32 baseplate on this machine, so a grid is written once to `cache/solids/<library key>/v1/` in the data folder as packed, compressed bits (1.8 kB for a 2 by 4 brick, 7.4 kB for the 32 by 32 baseplate) and kept in memory for the last 512 parts.
The key is the mesh lane's library key, so a new library or a new flattener makes new grids. numpy was already the engine's dependency for meshes; `app.connect` imports it here, and the mesh lane only inside `for_library`, so the package still loads without a library.

`meet` compares two grids: the cells of the smaller part that fall inside the other part's box are turned into the other part's axes and looked up there, one numpy pass.
Its answer is the volume shared, in cubic LDU, and a depth: for every shared cell the length of the run of shared cells through it along each of the part's three axes, the least of the three taken, and the largest of those over the whole intersection.
That is how thick the intersection is at its thickest, across its thinnest direction, so a sheet one cell thick where two faces touch measures 1 whatever its area, and a brick sunk 12 LDU into another measures 12.
The store is installed once, when `connect_host` makes the connection service for a library, through `solid.use`, so every caller of the overlap check (the fit, a drag, a turn, the command) sees the same grids without passing anything.

## A held part rests on what is under its footprint · 0.4.0 (support.py, fit.py)

Seen in the 0.3.0 window: a plate held over the open top of a house fell to the floor, because the raw pose puts the anchor where the ray meets, and the ray met the floor between the walls; the wall studs, 96 LDU up, were far beyond the 15 LDU reach. `CONNECTIONS.md` now has "Resting on what is under the whole footprint", and `fit` follows it: the usual seat first, then, only when that pose cuts into another part, the slab tops under the footprint from the lowest up, each tried as a face looking up at the pointer's x and z, the first clear one taken, the first answer kept when none is. "Clear" is the overlap check's own slab test with the switch forced on and the seat's partners left out, so it agrees with what the person sees when they turn the check on. Only slabs, not studs, give levels: a stud's base and its part's top slab are the same plane.
The column is taken from the hash with a 960 LDU ceiling, 40 bricks, so a tall model is not walked whole on every pointer move, and at most six levels are tried. `FitOptions.rest` turns the search off for a caller that wants the old answer; nothing sets it yet. Checked on the 2026-10 library with the driving pack's house up to its fourth course: a 4 by 6 plate and a 6 by 6 plate pointed at the floor in the middle seat on the wall tops at y = -104 with 8 and 16 pairs (54 and 68 ms), a 2 by 4 brick pointed there stands on the floor, one pointed near the side wall goes onto the wall; on a lone brick, on top, one stud over, the ground beside it, its side face, a 1 x 2 plate on top and a 1 x 1 beside it answer as before.

## The overlap check tests slabs after boxes · 0.4.0 (overlap.py)

Why slopes were flagged: the body box is the one solid the check knew, and a slope's box is a whole brick, so anything near the open wedge over its face, or a part whose own sloped side leans over a neighbour, counted as inside it. `overlaps` now keeps the body box test as the fast first step (most pairs end there) and, only when two body boxes meet, tests every slab of one against every slab of the other with the same separating axis test; the depth is the deepest slab overlap, so a pair that really clashes reports a depth from the slab where it clashes. Slabs are shrunk by the margin across, and up and down only at the body's top and bottom, so stacked slabs of one part leave no gaps between them. A part with one slab uses its body box, which is the same box.
`check_model`, `check` and the snap's blocked-stud and ground-cover tests are unchanged: ground cover keeps the body box, since a slope's sloped front still stands on the lattice under its footprint. Before and after on the 2026-10 library, with `overlap.check`: the car 21 to 20 pairs (4079 and 3021 gone; 3829c01 against 3823 from 13.7 to 7.5 LDU; the mudguards from 3 to 3, the wheel holders from 11 to 5.5, the rims in tyres from 15 to 4); the driving pack's house 0 to 0; a 1 x 1 plate held over a 3039's face at z = -30 from 7 LDU to none, and one cutting into the face at z = -25 still 2. What is left on the car is hollows, which no stack of boxes sees; the 0.3.0 entry below lists them, and a finer stand-in for hollows is a decision for the owner.

## A part's body as a stack of slabs · 0.4.0 (geometry.py, shape.py, cache.py)

The body box of a slope fills the wedge above its sloped face, and that wedge is where the car's false overlaps came from. `Mesh.body_slabs` cuts the body's triangles (studs left out, as for the body box) into horizontal slabs 4 LDU thick, counted up from the bottom plane so that slab edges fall on plate heights, clips each triangle to each slab and keeps the x and z extent of what is left. Consecutive slabs with the same extent are merged, so a brick, a plate or a tile stays one box and only parts whose outline changes with height (slopes, windscreens, curved and round parts) get more. 4 LDU is half a plate: a 45 degree face is followed to within 4 LDU, and a 2 LDU step was tried and removed no further pair on the sample car while doubling the slabs.
The slabs are kept in `PartShape` beside the body box and written to the connectors cache, whose version is now 2 so that caches written by 0.3.0, which lack them, are derived again. Checked on the 2026-10 library: 3001, 3023 and 3068b give one slab equal to their body box, 3039 five slabs whose front edge steps from z = -30 at the bottom to z = -14 at the top, 3823 ten, and the cache record reads back equal.

## What the overlap check flags in the sample car, and why it stays · 0.3.0 (overlap.py)

Recorded at 0.2.0 as "the coarse overlap check flags slopes in the sample model". `overlap.check` on `models/car.ldr` of the 2026-10 library reports 21 pairs, and each was worked by hand from the two parts' body boxes and placements; every one is a case `CONNECTIONS.md` "Why it can be wrong" lists, and none comes from the code reading the rule wrongly. The space under a slope's face: the steering wheel 3829c01 (p18) leans into the hollow under the windscreen 3823 (p49), 13.7 LDU, which is the "slope" of the record; the backrest of the seat 4079 (p15) leans 5 LDU past its footprint at the top, over the plate 3021 beside it (p13, 4) and under the roof holder 4214 (p50, 4). Parts nested on purpose: each rim 4624 inside its tyre 3641 (p54 to p61, 15 each), and the wheel pins of the two 4600 holders inside the four rims and tyres (p2 and p4, 11 each).
Arches and hinges, kinds 0.x does not model: each mudguard 3788 over its tyres (p19 and p20, 3 each), the hinge base and top 3937 and 3938 (p23 and p24, 13), and the roof holder's hinge lugs inside the roof 4213 (p50 and p52, 7). The specification fixes the stand-in as one box per part, the bounding box of the triangles that are not studs, shrunk by 0.5 LDU, and only pairs joined through mated connectors are left out, so there is nothing to tighten within it: the boxes are already the smallest the rule allows (the triangles alone, conditional lines and edges never counted, stud triangles excluded) and the depths are the least penetrations over the fifteen axes. Making these pass needs a finer stand-in than one box, or the pin, axle and hinge kinds of `SPEC.md` 20.5; either is a change to the specification for the owner to decide, not a fix.
`SPEC.md` 8.3 already says the check is a guide and may refuse a place that fits. So that a person or an agent can see such a case for what it is without looking each id up, `overlap.check` (`backend/app/cmd/commands/connect.py`) now names the two parts of every pair beside their ids.

## Ground studs under a placement are covered · 0.3.0 (snap.py, ground.py)

The rule decided in `CONNECTIONS.md` "Inputs": a ground stud is taken when the point 2 LDU above it lies in a neighbour's body box, shrunk as the overlap check shrinks it. The test is made lazily, once per lattice point per snap, and only for the lattice points a held connector reaches, against the neighbours the snap already gathered: a placement whose box holds a point within reach of the held part always meets the held part's box grown by the reach, so no covering placement is missed. `covers` turns the point into the placement's own axes and tests the box there, which is the oriented test for one point. Hidden placements are not neighbours of the snap at all (`SPEC.md` 4.4), so they cover nothing.
Checked against an engine on the 2026-10 library: a 3001 fitted at (10, -10, 10) over a 3811 on the ground no longer seats on ground studs at y = -24 (it falls to the grid), one fitted at (33, -20, -47) seats on the baseplate with 8 pairs at y = -28, and a 3001 beside a 3001 on the ground, one on top, one stud over and at (10, 10) still give 4, 8, 6 and 8 pairs as before.

## The table also gives the counts, the body box and the footprint · 0.2.0 (report.py)

"Caching and inspection" says the connectors command is how an override's author checks an entry and how the worked examples can be checked once the engine exists. The examples state counts ("8 studs and 11 anti-studs"), body boxes and footprints as well as the connector tables, so the printed table now ends with the count of each kind, the body box the overlap check uses, and the footprint in cells with its bottom plane when it is whole cells. Checked on the full library: 3039 prints its seven connectors, "5 anti_stud, 2 stud", the body box x -20 to 20, y 0 to 24, z -30 to 10, and 2 by 2 cells at y = 24; a missing part prints only that it is not in the library.

## A mesh measures its bounds once · 0.2.0 (geometry.py)

The bottom plane, the footprint, the tube settling and the part's measures each asked the mesh for its bounding box, and each time it walked every triangle; on the 48 by 48 baseplate that was five passes over tens of thousands of triangles. The box is now kept until a triangle is added. Checked on the full library: the 500-part survey went from 12.2 s to 9.6 s with the same counts, and the four worked examples give the same connectors, body boxes and footprints.

## The service's status, an overrides file read again when it changes, and a steadier key · 0.2.0 (service.py)

`status` gathers what the command line and the engine's status need from this lane: the registered kinds with their versions and pairings, the overrides file's path, entry count and the reason it was refused if it was, the library key, and the cache folder. The overrides file is read again whenever its size or time changes, so a contributor editing it sees the effect on the next `connectors` call without restarting, and the cache's digests then recompute only the parts the change touches; the walk reads the snapshot the call started with, so one derivation never sees two versions of the file.
For a person's own folder the library key used the index's release when an index happened to be ready and `unknown` before, so the same folder got two keys and every part was derived twice; that key is now `folder-` and the hash of the folder's path and stamps alone, and the fetched library keeps its release and checksum. Checked: removing an entry from a throwaway overrides file changed 3001's count from 17 to 18 on the next call, a broken file gave 19 with the JSON error in the status, and a service with no library reports no key instead of raising.

## A pointer at the sky keeps the ghost where it was · 0.2.0 (fit.py)

`SPEC.md` 4.4: when the pointer points at the sky the ghost stays where it last was. `first_hit` answers none for a ray that meets no placement box and never reaches the ground plane (one pointing up), and `fit` now takes that none and answers the current pose, or else the last free one, with no seat, rather than raising. Checked: a ray pointing up from above the ground gives no hit, and `fit` returns the current pose unchanged.

## Marks for the connectors a seat joins · 0.2.0 (snap.py, fit.py)

`SPEC.md` 4.2 and 7.3 show small marks at the connectors a ghost would join. A seat now carries them as model positions, one per joined place (two pairs that meet at one place, as on the ground under a placement's edge, give one mark), rounded like the seat, so the window draws them without knowing anything about kinds. They are in `Seat.as_dict` and `Fit.as_dict` beside the pairs. Checked: a 3001 seated one stud over on a 3001 gives six marks at y = -24, crosswise four.

## Free connectors are worked out only near the held part · 0.2.0 (snap.py)

Finding which neighbour connectors are taken looked at every connector of every neighbour, so a part dragged over a 32 by 32 baseplate tested all 1,024 studs on every pointer move. Only connectors that a correction within reach can bring a held connector to matter: those in the held part's box grown by the reach and the mating distance. Occupancy is now worked out in that zone only. Checked on the full library: a 3001 over a 3811 baseplate with forty bricks on it snaps in 2.1 ms instead of 4.7 ms, and the snap table, the occupied cases, the twenty-brick wall, the 1,646-seat sweep and the hysteresis walk give the same answers as before.

## Which turns the anchor allows · 0.2.0 (held.py, __init__.py)

"Freedom" says the snap uses a mate's freedom only to decide which turns the person may make about the anchor. `turn_step` answers that in degrees: the spin step of the anchor's mate with the connector it sits on (90 for a stud), a quarter turn when the part is not seated or is held by no connector, and none when the mate is fixed or allows only sliding or a hinge, which a later kind's own turn command will handle. The window and the rotate command ask it before calling `turn`; with studs and anti-studs only, every answer is 90, so nothing changes for 0.x building. Checked: a 3001 seated on a 3001 and one held in the air both answer 90.

## A seat lands on numbers a file can hold · 0.2.0 (snap.py)

A seat's translation was the raw pose plus the exact correction, so a pointer at x = 3.7 gave seats at 1.8e-15 or 120.00000000000001 instead of 0 and 120: the pointer's own fraction cancelled only to the last bit. The seated translation is now rounded to 0.001 LDU, the precision connector positions already have, and the correction is given again from it, so a placement written to a file reads `120` and stays exactly on its partner. Checked on the full library: a wall of twenty 3001 bricks in running bond, built from pointer rays with the overlap check on, put every brick at its whole-number place with no overlap and every brick above the first row joined to bricks below; the snap table is unchanged.

## The public surface · 0.2.0 (__init__.py)

Other lanes import from `app.connect` and nothing deeper. It names the service (`ConnectService`), the typed records (`Connector`, `Pose`, `PartInfo`, `Placed`, `Seat`, `Fit`, `Overlap`, `Hit`), the settings (`SnapSettings`, `GridStep`, `OverlapSettings`, `FitOptions`), the spatial hash, the kind registry for later kind modules (`Kind`, `register`, `Mate`, `Freedom`, `axial_mate`), the overrides errors, and the functions: `connectors_for(service, part)`, `part_info`, `placed_connectors`, `snap`, `grid_snap`, `overlaps`, `check_model`, `fit`, `seat_on`, `raw_pose`, `first_hit`, `turn`, `table` and `recheck`. `snap` and `overlaps` here are thin typed wrappers with the defaults a caller wants (the overlap wrapper tests even when the switch is off, since a caller that asks wants the answer; `fit` honours the switch).
The package imports only the standard library, `app.ldraw` and `app.library`, so the command line and the MCP server can use it without the web framework or the mesh lane's array library.

## Fit: the snap, the grid and the overlap check in one answer · 0.2.0 (fit.py)

`fit` is what `part.fit` and a drag need from this lane in one call: the raw pose from the hit, the snap when snapping is on and the part has connectors, else the grid step, then the overlap check when it is on. With an overlap the answer is the caller's last free pose, marked blocked, with the overlapping pairs, so the ghost stays where it last fitted (`SPEC.md` 4.2); without a last free pose it is none. The parts being moved are passed as `exclude` and never seat on each other or block each other (5.1). Parts the held part seats on are not tested for overlap with it (8.2).

`seat_on` is `part.place --on`: seat a part on a placement without coordinates (4.5). "That placement's first free compatible connectors" is read as: the target's connectors that face up come first, nearest the middle of its top first, and the held part's compatible connector nearest its own footprint centre is put on each in turn and the snap left to find the best seat within reach; the seat that joins the most connectors with the target wins, and the search stops 16 tries after the first good seat. Taking the target's connectors in file order would start at a corner and leave a brick hanging off the edge, and trying every stud of a 32 by 32 baseplate took 7 s; middle first puts an agent's part where a person would put it, in 0.12 s on that baseplate.
Connectors that face down are tried only when no upward one gives a seat, so a plate is never seated under a brick standing on the ground. Checked on the full library on a 3001: 3001 seats squarely with 8 pairs (4 crosswise), 3020 with 8, 3023 with 2, 3068b with 4, 3039 with 4, and a 3001 on the 3811 baseplate with 8.

## Checking a whole model, or a few parts in it · 0.2.0 (overlap.py)

`check_model` is the engine side of "Turning the check on looks once over the whole model" (`SPEC.md` 8.2) and of `overlap.check` with a list of parts (8.4): each placement's body box is looked up in the spatial hash, each pair is tested once, pairs joined through a mated connector pair are dropped, and the answer is each overlapping pair of placement ids with its depth, sorted. `joined` decides "joined through seated connectors" from the placements' model connectors with the same mate test the snap uses, so a brick seated on another is never reported, whatever their boxes do. The whole-model pass costs one hash lookup per placement, not a test of every pair. Checked on the full library: two stacked 3001 bricks are not reported, a third sunk into both is reported against each with depths 7 and 15 LDU, and asking only for `p1` reports only its pair.

## The overlap check, and its switch · 0.2.0 (overlap.py)

Each part's body box (its triangles' box without the stud primitives' ones, from the walk) is shrunk by 0.5 LDU on every side and placed as an oriented box; two boxes overlap when no axis among the six face axes and the nine cross products separates them. The answer is the overlap depth: the least penetration over those axes, in LDU, which is what `SPEC.md` 8.4 asks `overlap.check` to report for each pair. A box thinner than 1 LDU on some axis is shrunk to its middle plane on that axis rather than turned inside out. Columns of a placement's matrix are normalised and their lengths scale the half sizes, so a scaled placement read from a file still gets a box of its real size. `OverlapSettings` is the switch, off by default as `SPEC.md` 8.2 says; with it off `check` tests nothing and answers no overlaps.
Parts joined through seated connectors are passed in as `joined` and never tested against each other. Checked on the full library: two 3001 bricks stacked, side by side along x or z, or one turned and touching end to side do not overlap; one sunk 10 LDU into another overlaps by 13 LDU; one turned in place by 23 LDU; one turned by 30 degrees into the end of another by 8.46 LDU.

## The grid fallback · 0.2.0 (grid.py)

The three steps carry the values of `SPEC.md` 7.2 and `CONNECTIONS.md`: Stud 20 across and 8 up, Plate 10 and 8, Fine 1 and 1, with Stud the default. Across, the least x and z of the turned footprint are rounded; up, the bottom plane; the rotation is never touched. The specification says the footprint is taken "after the part's rotation" as in rule G step 2, which would need the part's vertices; the cache keeps only measures, so for an upright part (turned only about the vertical) the footprint's four corners are turned, which is exact for the quarter turns the person makes, and for a tipped or rolled part, whose lowest 8 LDU are a different face, the turned bounding box's least x, greatest y and least z are used, the same fallback the specification gives a footprint that is not whole cells.
For a part that is not whole cells but upright, the bottom plane is still its own, so it rests on the ground at y = 0 like any other. The translation is computed as the rounded target less the turned reference point, so a part lands on exact numbers, never on 20.000000000000004. A part with no measures (not in the library) has its origin rounded. Checked on the full library at all three steps and both upright quarter turns: 3001, 3005, 3023 and 3062b put their studs on the lines 10 + 20k at the Stud step and their bottom on a multiple of 8.

## A held part turns about the connector it is held by · 0.2.0 (held.py)

`turn` makes "Rotation" exact: a whole number of quarter turns about the anchor's axis in model coordinates, through the anchor's point, so the anchor stays under the pointer; the snap then runs again on the turned pose, and the snap itself never turns anything. The axis is turned to point down (+y) when it has any vertical part, so a positive turn is clockwise seen from above, the R key of `SPEC.md` 5.2, whether the anchor is an anti-stud (axis down) or a stud (axis up). A part held by the centre of its bottom face, with no anchor connector, turns about the vertical through that point. Fine-angle turns are the rotate command's, outside this lane. Checked: a 3001 held by its corner receptacle over a 3001 keeps that point fixed through four quarter turns, comes back to the identity, and seats with 8, 2, 2 and 4 pairs on the way round.

## Only free connectors are offered · 0.2.0 (snap.py)

`SPEC.md` 4.2 says the ghost "seats on the nearest free compatible connectors", but "Candidate pairs" in `CONNECTIONS.md` does not say what free means, and without it a part dragged beside a brick that stands on the ground seats on the ground studs under that brick, inside it. A connector of a neighbour is now taken when it mates with a connector of another neighbour, and a ground stud is taken when a neighbour's connector mates with it; taken connectors are neither proposed nor counted. This is not the blocked test (a taken ground stud does not reject a seat, it is only not offered), so "ground studs are never counted as blocked" still holds. The parts being moved are left out of the neighbours by the caller, so a moved part's own pairs never make its old seat look taken.
Checked: the snap table and the plate cases are unchanged; a 3001 held at the ground beside one already there no longer seats inside it, and a ray at a brick's side face now seats the held brick half over that brick's free studs with 4 pairs.

## The raw pose, and a coarse ray hit until meshes exist · 0.2.0 (held.py)

`raw_pose` is "The raw pose": the anchor is chosen by the face's normal (within 45 degrees of up or down), the translation puts the anchor on the hit point, and the rotation is the one the person gave. The kinds are not named: a face that looks up offers the ground's kind, so the anchor is a connector whose kind pairs with `stud`; a face that looks down offers that kind's partners, so the anchor is a connector of a kind that pairs with those. An anchor must also face the surface (its turned axis against the normal), so a receptacle on a part's top is never chosen to rest on a floor. Without a grip point the target is the centre of the footprint at the bottom plane, which is "the anti-stud nearest the centre of its footprint" for a part from the palette. The fallback "centre of its bottom face" is the footprint's centre for an upright part, and for a tipped part the centre of the lowest face of its turned bounding box.

"Find the first face the ray meets" needs the placements' triangles, which belong to the mesh lane. Until that lane offers a ray test, `first_hit` meets each placement's bounding box as an oriented box (the slab test in the placement's own axes) and then the ground plane, and gives the box face's normal. A ray over studs therefore hits 4 LDU above the top surface, which the 15 LDU reach absorbs; `raw_pose` takes any `Hit`, so a mesh-exact hit can replace this one without touching the snap. Checked on the full library: a ray straight down onto a 3001 at (0, -24, 0) hits its box at y = -28 and the held 3001 seats squarely with 8 pairs at (0, -48, 0); a ray to the open ground seats a 3001 on the lattice with 8 pairs.

## The snap as pure functions · 0.2.0 (snap.py)

`candidates` and `choose` are "Candidate pairs" and "Choosing the seat" step by step, and `snap` joins them; none of them keeps state, so the preview and the drop give the same answer for the same input. Candidate pairs come from the registry's pairings, the 15 LDU reach and each kind's `mate`; the ground's studs join them when the held connector's kind pairs with `stud`. Counting, the blocked test and the tie-break run over every distinct correction.

The specification rounds each correction to 0.5 LDU. Applied as written, that would leave a part seated from an arbitrary pointer position up to 0.25 LDU off its partner, against "a seated part is exactly seated at any step" in `SPEC.md` 7.4. Rounding is therefore used only to tell corrections apart: corrections that round to the same 0.5 LDU are one candidate, and the correction applied is the exact `b - a` of that candidate's best-ranked pair (lowest placement order and connector index, the ground last). A seated part then lands exactly where its partner's connector is, whatever the pointer did.

The blocked test asks every kind's `blocks` for the neighbours' connectors against the held part and for the held part's connectors against each neighbour, leaving out connectors in a mated pair, and with strict seating a candidate with any blocked connector is rejected. Only connectors inside the held part's box grown by 6 LDU, and neighbours whose box comes that near, are asked, which is everything the 5.5 LDU growth can reach. The tie-break is the four keys of step 3 in order. The hysteresis of step 4 takes the current seat as a pose and keeps it while it is still an open candidate, unless another has more pairs or the same number and is at least 5 LDU nearer; it applies only when the rotation has not changed, since a turned part has no current seat.

Checked on the full library with a throwaway script: a 3001 over a 3001 gives 8, 6, 4, 4 and 4 pairs with no blocked stud at the five seated rows of the snap table, 3 pairs and 5 blocked studs at (10, 10), 2 and 4 crosswise at (10, 10), and no candidate at (10, 0); a 3001 moved by (10, -24, 0) seats on 3023 with 2 pairs and is refused on 3710 with 3 pairs and the end stud blocked, as the text after the table says.

## The ground's studs, made on demand · 0.2.0 (ground.py)

The ground is an endless plate: a `stud` at every `(10 + 20i, 0, 10 + 20k)` with axis `(0, -1, 0)`. `studs_near` makes only the lattice points within the reach of one point, in the plane's own circle of that reach, and none when the point is farther than the reach from y = 0; `nearest` gives the one lattice stud a moved connector could mate with, for counting. Ground studs carry the source `ground` and their lattice indices, are never stored, and are never given to a blocked test. The ground kind is fixed to `stud` here because the specification defines the ground as a plate of studs; a later kind that should seat on the ground has to be added to this module, which is the one place the ground is described.

## The spatial hash of a submodel's placements · 0.2.0 (spatial.py)

"Inputs" keeps every other placement's model connectors in a hash of 20 LDU cells, updated when a placement changes. `SpatialHash` holds one submodel's `Placed` records and two maps: connector cells to (placement, connector index), and the cells a placement's bounding box covers in model axes to placement ids, the second for the overlap check and for the blocked-stud test, which need placements and not single connectors. `put` replaces a placement wholesale, so a moved part is one call; answers are sorted by placement order and then connector index, so the snap's last tie-break sees them in a fixed order. The hash is the snap's input, not its owner: the document lane decides when a placement changes and calls `put` or `remove`.

## The connectors table and the entries to recheck · 0.2.0 (report.py)

`table` prints a part's connectors the way the worked examples lay them out (kind, position, axis, from), with `G` for the grid rule, `T` for a tube and the primitive's name for a stud, numbers written without trailing zeros. It is the text `./formblocks cli connectors <part>` and its read-only MCP tool will print; the command itself belongs to the command lane. `recheck` lists the entries the specification says to flag as "override to recheck": the library's file now has another first line, or an `UPDATE` later than `checked_against`, or the file is gone. It also reports the stale matchers of patch entries, found by deriving the file without its own entry (a whole part for a name with no folder, the sub-file's own connectors otherwise). The module is named `report` and not `inspect`, so it never shadows the standard library's module of that name.
Checked on the full library with a throwaway overrides file outside the repository: an entry for `s/3001s01.dat` removed the stud at (30, 0, 10) from 3001 through the sub-part, an entry for 3001 removed the tube at (0, 24, 0), and `recheck` flagged the 3001 entry for its changed first line, its older release and one matcher that removed nothing.

## One service object over the library · 0.2.0 (service.py)

`ConnectService` is what the engine holds: it takes the `LibraryService` and the data folder, loads the kinds and the overrides file, and answers `info(part)` and `connectors(part)` from the cache or a fresh derivation. A part may be named `3001`, `3001.dat` or `3001.DAT`; all become `3001.dat`. Files are found through the library resolver with `from_library=True`, and when the library is located again (a fetch, a new folder, another quality) the resolver object changes and the service starts a new walker and a new library key, so nothing read from the old library is used.
The library key is the fetched archive's release and SHA-256 when the manifest belongs to the folder in use, which is the key the specification names; for a person's own folder, which has no archive, it is the index's release with a hash of the folder's path and the times and sizes of `LDConfig.ldr` and the part and primitive folders, so a changed folder gets a new key. The resolver's quality is added, since low and high quality primitives give other triangles. A broken overrides file does not stop the service: it runs with no entries and `overrides_error` says why, for the status and the command line. Only the library's public surface and its name helpers are used. Checked on the full library: 3001 in 27 ms cold, the 32 by 32 baseplate 3811 with 1,024 studs in 0.31 s cold, 7 ms from the disk cache in a new service, and a missing part answers empty and not found.

## The cache, checked against what the walk met · 0.2.0 (cache.py)

"Caching and inspection" keys a part's connectors on the library update, the part, the digests of the override entries the walk met and the version of each kind. The entries a walk will meet are not known until it has run, so each cached part keeps the files it visited with the digest of each one's entry (empty when it had none), and a lookup is valid only when every one of those files still has the same digest and the kind versions are equal. An entry added for any file the part uses, changed, or removed therefore recomputes that part and no other. The connectors are kept with the part's measures in memory (20,000 parts at most, least recently used first out) and, when the service has a data folder, as one small JSON file per part under a folder named for the library update, written to a temporary name and moved into place. A cache file that cannot be read is treated as absent.
The specification puts the connectors in the mesh lane's cache beside the mesh; until both lanes share one walk this cache stands on its own, with its own folder name, so neither lane writes the other's files.

## One derivation from walk to sorted list · 0.2.0 (derive.py)

`derive` runs the steps in the order the specification sets them: the walk (with sub-file entries applied where met), each kind's `settle` on its own connectors, each kind's `from_mesh` on the whole part, one merge of everything closer than 0.5 LDU within a kind (walk results first, so a tube's receptacle is kept over a grid one at the same place), then the part's own entry, and last the sort and the removal of connectors whose kind is not registered. The part's own entry digest is added to `visited`, so the cache sees a change to it. A part the library does not have gives an empty answer marked not found rather than an error, so a model that names a missing part can still be dragged by the grid. Checked on the full library: 3001 gives the 8 studs and 11 anti-studs of Example 1 in the table's order, 3023 the 4 connectors of Example 2, 3068b the 5 of Example 3 and 3039 the 7 of Example 4, and the four body boxes of "The overlap check" come out exactly.

## The overrides file starts with no entries · 0.2.0 (overrides.json)

The four worked examples derive correctly (each was checked against the full library), so none of them needs an entry, and the specification's format example is marked as shape only. The file therefore holds the header and an empty list. Entries are added as parts are found that the derivation gets wrong, each with its own author, date and reason.

## Reading the overrides file strictly · 0.2.0 (overrides.py)

The loader checks every rule of "Checks when the file is read" and stops at the first broken one with a sentence naming the entry and the field: the format name, version 1 and no other, the licence, the copyright, entries sorted by `file` with at most one per file, every entry header field, `YYYY-RR` for `checked_against` and a real `YYYY-MM-DD` date, three numbers in every vector and no zero axis. An entry under any licence but Apache-2.0 is refused by name. Three checks are our own and stricter than the text: an unknown field anywhere is an error, so a misspelt `remvoe` cannot silently do nothing; a patch entry must remove or add something; and a patch may not carry `connectors` nor a replace `remove` or `add`, so an entry's meaning is never in doubt.
The whole file is refused on one bad entry because it lives in the repository and is reviewed like code; the service then runs with no overrides and reports why. A connector of a kind that is not registered is kept and left out only when connectors are handed out, as the specification asks. `Entry.check` applies a patch and returns the matchers that removed nothing, the stale ones. Each entry's digest is the SHA-256 of its canonical JSON, for the cache key.

## The blocked-stud test belongs to the stud kind · 0.2.0 (kinds/stud.py)

"Adding a kind" says the stud module's blocked-stud test is its optional `blocks(connector, other_part)` member, so the test lives here and the snap only asks every kind. A stud is blocked by a placement when, in that placement's coordinates, it lies within 0.5 LDU of the bottom plane and inside the footprint grown by 5.5 LDU. One condition is added that the specification does not state: the stud must also point up into the part (its axis within 5 degrees of `(0, -1, 0)` in the part's axes). Without it a stud on a side face, or a stud pointing down, that happened to lie at the height of a neighbour's bottom plane would refuse a seat although it cannot stand under a wall. Excluding mated pairs is the snap's work, since only the snap knows which pairs mate. Checked: with one 3001 moved by (10, -24, 10) over another, eight of the lower brick's studs pass the test, the three mated by tubes are then left out by the snap, and five stay blocked, as the snap table has it.

## Rule G as the anti-stud kind's mesh hook · 0.2.0 (kinds/stud.py)

`open_cells` follows the eight steps of "Rule G" in order and is the anti-stud kind's `from_mesh`; every number comes from the `grid` block of `stud.json`. A footprint narrower than one cell counts as not whole cells (`whole_cells` refuses 0), since a zero count would make no candidates anyway and a sliver could otherwise round to a cell. The covered test takes only triangles whose three corners lie within 0.05 of the bottom plane. The five probes run from 0.05 to 3.9 LDU above it, inclusive at both ends. The four rays start 2 LDU above the plane and count a hit only ahead of the start. Checked on the full library: the eight receptacles of 3001, the two of 3023, the four of 3068b and the four of 3039, at the positions the worked examples list, and the four of 3003 under its studs.

## Rule T, and a settle step the module list did not name · 0.2.0 (kinds/stud.py, kinds/__init__.py)

The anti-stud kind claims the tube files and, for each, records the tube's free end `M' (0, -4, 0)` with the axis `R' (0, -1, 0)` normalised, keeping it only when the first and third columns have length 1 within 0.01; the second may stretch, as `s\3001s01.dat`'s factor of -5 does. Rule T's last step, moving a free end that is 0.5 to 4 LDU above the bottom plane down onto it and dropping one higher than that, needs the bottom plane, which is known only after the walk, while `from_reference` runs during it. The table of module members has no place for that, so `Kind` gains an optional `settle(mesh, own)` the service calls after the walk with the kind's own connectors, before any `from_mesh`; its default changes nothing, so later kinds need not know of it. Only tube-made anti-studs whose axis is within 5 degrees of `(0, 1, 0)` are settled.
Checked on the full library: the three tubes of 3001 at y = 24, none for 3023, (0, 8, 0) for 3068b and (0, 24, -10) for 3039, each as the examples work them.

## The stud kind and its data file · 0.2.0 (kinds/stud.py, kinds/stud.json)

The counted stud files and the tube files are exact names in `stud.json` beside the module, copied from the two lists of "Which primitives count" and "Rule T", so a list can be corrected without touching code. The specification names the fillet tubes as "`stud4f1n.dat` and the other `stud4f*` files"; a list of exact names cannot hold a pattern, so the eleven `stud4f*` files the 2026-10 library has are written out, read from the primitive folder's file names and first lines only. The tolerances of the stud, tube, grid and blocked rules sit in the same file. A stud is kept only when all three columns of its transform have length 1 within 0.01; its position is the transform's translation, its axis the transform of `(0, -1, 0)`, its source the primitive's name. Its triangles are not body. Its mate is the round mate with a 90 degree spin.
Checked on the full library: 3001 gives the eight studs of Example 1, 3023 (through the moved-to line and `stug-1x2.dat`) and 3039 the two of Examples 2 and 4, and 3068b none.

## What the snap needs of a part, and of a placement · 0.2.0 (shape.py)

Snapping and the overlap check never need a part's triangles, only a few measures of them: the bounding box, the body box without studs, the footprint over the lowest 8 LDU with the bottom plane, and whether the footprint is whole cells. `PartShape` holds those, so the cache can keep them beside the connectors and a placement in a large model costs a few numbers, not a mesh. `PartInfo` is what the service answers for one part. `Placed` is one placement as the snap sees it: an id, its order in the submodel (the last tie-break), its pose and its connectors already in model coordinates, made once when the placement changes, as "Caching and inspection" asks.

## The walk of a part's sub-file tree · 0.2.0 (walk.py)

`Walker.walk` is "The walk" of the specification: from the part with the identity, `M' = M L` for each type 1 line, every registered kind asked whether it claims the reference's last name segment, and the claiming kinds' `from_reference` called with `M'`. A claimed file is not searched for more connectors, but its triangles are still added to the flattened part, because the underside rule needs a tube's end ring and walls, and they are marked as not body when a claiming kind says so. An override entry for a file met on the way replaces what the walk would have collected inside it: the walker collects that file's connectors in its own axes (`inside`), hands them to the entry and carries the answer up by `M'`.
Files are read through `app.ldraw` and found through `app.library`'s resolver with `from_library=True`, and each read file is kept in a bounded cache of 4,096 files, so the stud primitive is parsed once for all parts. A file that cannot be found is listed in `missing`, a file that references itself or an ancestor in `cycles`, and the walk goes on. `visited` records every file met while collecting, with the digest of its override entry or nothing, which is what the cache key needs. Checked on the full library: 3001 flattens to 700 triangles with x -40 to 40, y -4 to 24, z -20 to 20; 3023 to 172; 3068b to 178; 3039 to 352, each with the bounding box Examples 1 to 4 give.

## The flattened part and its probes · 0.2.0 (geometry.py)

The underside rule needs four questions of a part's triangles: is a point in the bottom plane covered, does a short vertical segment cross anything, does a horizontal ray meet anything, and what are the bottom plane and the footprint. `Mesh` answers them on plain tuples and keeps, per triangle, whether it belongs to the body (left out when it came from a stud primitive). The probes look only at triangles in 10 LDU buckets, by x and z for vertical tests, by z for rays along x and by x for rays along z, built on first use, so a baseplate with tens of thousands of triangles is tested in time proportional to its cells, not to cells times triangles. A point on a triangle's edge counts as inside, so a solid bottom drawn as a fan through a cell centre still covers it. Triangles that stand on edge in x and z are skipped by the vertical tests, since a vertical segment can only graze them.
This is our own flattening, kept inside the connection lane; the mesh lane's flattener is separate, and the two can share one walk once both exist.

## Kinds register themselves · 0.2.0 (kinds/__init__.py)

A kind is an object with the members of "What a module provides": `name`, `mates_with`, `claims`, `from_reference`, the optional `from_mesh`, `mate` and the optional `blocks`, plus two the specification implies without naming. `version` goes into the cache key, as "Caching and inspection" asks. `body` says whether the triangles of files the kind claims count in the overlap check's body box: false for studs, which the box must leave out, true for tubes, which are part of the body. `load` imports every module of the package in name order once, the way the engine finds its routers, and each module calls `register` at import; the service never names a kind. Pairing is symmetric whichever side lists the other, and `Registry.mate` asks the kind that lists the partner and turns its answer round when that is the second connector's kind.
`axial_mate` is the mate of round kinds: no rotation, the translation from `a` to `b`, the distance as residual, and a spin freedom. Registering a second module under a name already taken is refused; registering the same module's kind again (a reload) replaces it.

## The connector record · 0.2.0 (connector.py)

`Connector` holds the six fields of "What a connector is" and nothing else. `make` is the only way one is built, so the rounding the specification asks for (positions to 0.001 LDU, axes normalised) happens in one place; axes are also rounded to nine places so a turned axis reads `(0, 1, 0)` and not `(1e-17, 1, 0)`. The sort key is kind, then y, then z, then x, as written. `merge` drops a connector within 0.5 LDU of one of the same kind already kept, through a hash of 0.5 LDU cells so a 48 by 48 baseplate's 2,304 studs merge in linear time. `from_dict` is shared by the overrides file and the disk cache and says which field is wrong. `opposed` is the mating test on axes (`dot <= -cos 5 degrees`).

## Vectors and matrices as small tuples · 0.2.0 (vec.py, __init__.py)

The connection service works on 3 by 3 matrices and points, a few hundred at a time, so it uses tuples and plain functions instead of an array library; the package then imports nothing outside the standard library and can run in the command line and in the MCP server without the engine's mesh dependencies. Matrices are row-major in the order an LDraw type 1 line writes them (`a b c d e f g h i`), so a matrix read from a file goes in unchanged. `Pose` is a rotation and a translation, the 4 by 4 transform `P` of the specification without its constant last row. `rotation_about` makes a quarter turn with exact sines and cosines and snaps entries within 1e-9 of 0 or 1, so four quarter turns give the identity exactly and a turned part's connectors stay on whole LDU. A positive quarter turn about `(0, 1, 0)` maps `(x, z)` to `(z, -x)`, the turn the specification's snap table uses.
