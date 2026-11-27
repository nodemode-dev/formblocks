# FormBlocks viewport · HASHOUT log

Why the 3D view is the way it is. Newest entry first.

## Each part's mesh is asked for once per window · 0.3.0 (shapes.ts)

The store keys parts by their lower-cased name, as LDraw names are case-insensitive, and keeps one promise per part in flight, so a model with two hundred uses of one brick asks the engine once, and a thumbnail and a placement of the same part share the answer. A part the engine could not give (missing from the library, a bad buffer) is remembered with its reason and not asked for again in this window, so a model with a missing part does not retry on every change; its placements are simply not drawn. Meshes are kept for the life of the viewport: a model of a few hundred distinct parts holds a few tens of megabytes, which the engine's own cache sets as the expected size.

## One batch per part and colour, patched slot by slot · 0.3.0 (batch.ts)

A batch is one `InstancedMesh` for the faces and one `LineSegments` over an instanced geometry for the edges, both reading the same instance matrix attribute, plus two tint attributes. Its arrays live on the CPU side and are created before the part's mesh arrives, so placements can be added to a batch whose shape is still loading and appear together when it lands. Adding a placement writes one slot at the end; removing one moves the last slot into the hole, so the drawn range stays dense and the draw count is the live count; moving one rewrites its 16 floats. Each write marks only its own range of the attribute (`addUpdateRange`), so placing one part uploads 96 bytes, not the batch. When a batch is full its arrays double and its two objects take the new attributes; this is the only time a batch is touched as a whole, and it happens about log2 of its size times. Frustum culling is off for batches because three's instanced bounding sphere is cached and goes stale as slots move; the near and far planes follow the model instead.

## One part's shape, coloured per batch over shared arrays · 0.3.0 (part-shape.ts)

A part's positions, normals and edge ends are three buffer attributes made once from the decoded views and shared by every colour the part is used in, so three uploads them to the GPU once per part. A batch for one colour adds only what depends on the colour: an RGBA colour per vertex and an index that orders the triangles into the four material groups (solid, solid two-sided, transparent, transparent two-sided). Whether a triangle is transparent depends on the colour it resolves to, so a clear brick with a printed solid pattern draws its print in the opaque pass. The index uses 16 bits when the part has fewer than 65,536 corners. Bounds come from the mesh header, which is what picking and fitting test first.

## Four face materials and one line material, shared by every batch · 0.3.0 (materials.ts)

Every part batch draws with the same materials, so three compiles a handful of programs however many parts a model has. Faces are split four ways by geometry groups: solid or transparent, one-sided or two-sided (the mesh's two-sided flag, drawn without culling, where three turns the normal toward the viewer as `spec/LDRAW.md` asks). Transparent faces write no depth, so three's transparent pass draws them after every opaque face, sorted by distance. Faces sit back by a polygon offset so the edge lines on them never fight for depth. Colour is per vertex in RGBA, so one batch can hold a part's own colour beside its printed fixed colours. Each material is patched once to read an instanced `vec4` tint and mix it into the base colour by its alpha: that one attribute carries the fade of earlier steps and of the parent around an entered submodel, the selection and the hover, without a second material per state. Edge lines are `LineBasicMaterial` with `USE_INSTANCING` defined, which makes three's own line shader read the batch's instance matrices from a shared attribute; three has no instanced line object, and this keeps lines in the same draw count as faces. The ghost has its own half transparent copies so its state never touches a placed part's material.

## Part colours come from the engine's table, 16 and 24 from the placement · 0.3.0 (colours.ts)

The table is `GET /api/colours` as the shell hands it: code, value, edge and alpha. A triangle in 16 takes the placement's colour and one in 24 the placement's edge colour; any other code is its own colour, and a code from `0x2000000` to `0x2FFFFFF` is a direct colour read from its low 24 bits (`spec/LDRAW.md`, "Direct colours"). An edge line in a fixed colour is drawn in that colour's value, since that is what the line names. A code the table does not hold, blended codes included, takes the table's own 16, which is the fallback `spec/LDRAW.md` gives; the two hex values written in the file are that same 16 and 24 from today's `LDConfig.ldr`, used only before the table arrives, and are part data, not interface colours. Alpha is the table's 0 to 255 scaled to 0 to 1; anything under 1 is drawn in the transparent pass.

## A placement's scene matrix, until the engine sends it · 0.3.0 (axes.ts)

`spec/LDRAW.md` puts the one conversion between LDraw's axes and the scene's in `backend/app/mesh/scene.py`, which maps each placement by `M' = C M C` with `C` the half turn about X. The meshes arrive converted, but at 0.3.0 the document's placements (and a ghost from `part.fit`) still carry LDraw positions and matrices, and no route gives the scene matrix. So `sceneMatrix` writes out `C M C` and `C t` element by element, and takes a placement's own `matrix` (16 numbers, row-major, scene axes, as `placement_to_scene` makes it) whenever the engine sends one, so the window's copy goes the moment the engine lane adds that field to `placement_json`. This is a deviation from the specification's "nowhere else" and is reported to the lead. Rays sent back through `onPointer` stay in scene axes, as the specification says, and the engine turns them back.

## The viewport reads the document in its own narrow shapes · 0.3.0 (doc-types.ts)

The viewport takes the answers of `GET /api/doc` and `GET /api/doc/changes` as the engine sends them, but types only the fields it draws from: each placement's id, part, colour, position, rotation, hidden flag, use flag, submodel and step; each submodel's key, name and placements; the state's `submodel` and `editing`; and the change lists. Its types are its own rather than the shell's `io/api.ts`, because that file belongs to another lane and its `Placement` lacks `use`, which the viewport needs to expand a use of a submodel. Any object with these fields is accepted, so the shell can pass the engine's JSON straight through.

## The scene's colours are read from tokens, through a 1 pixel canvas · 0.3.0 (tokens.ts)

The background, the ground's two line weights, the selection, the hover, the ghost's outline and the blocked ghost come from `--view-bg`, `--view-grid`, `--view-grid-strong`, `--view-select`, `--view-hover`, `--view-ghost` and `--view-blocked`, so a theme can set the 3D view apart from the panels. None of these exists in `tokens.css` at 0.3.0, so each falls back to the nearest token there is (`--bg-primary`, `--line-2`, `--text-muted`, `--accent-color`, `--accent-line`, `--text-secondary`, `--warn`) and its name is kept in `missingTokens` for the shell lane to add. A hidden probe in the host takes `color: var(...)`, and the computed colour is painted on a 1 by 1 canvas and read back, because the tokens file uses `color-mix()` and alpha hex, whose computed forms differ by browser; the canvas reads every form the browser can paint. The colours are taken as sRGB and kept in three's linear working space.

## The mesh bytes become views, not copies · 0.3.0 (mesh-format.ts)

`decodeMesh` reads layout version 1 of `backend/app/mesh/FORMAT.md` and refuses the whole buffer on any failed check (magic, version, header length, the total at offset 60 against the buffer and against the sum of the sections), never reading a part of it. Every section starts on a multiple of 4, so each array is a typed-array view on the fetched buffer with no copy. Those views use the machine's byte order; every machine the desktop shell runs on is little-endian, which is the layout's order, so no swap is written. The optional lines and their control points are decoded even though the first viewport does not draw them, so the decoder is the whole layout and nothing else has to read the bytes again. Checked with Node on the engine's mesh of 4315: 800 triangles, bounds -40, -8, -10 to 40, 4, 18, and a buffer cut by 4 bytes is refused.

## The 3D library's types at FormCAD's version · 0.3.0 (package.json, package-lock.json)

`@types/three` 0.186.0, MIT, as FormCAD has it: the type package lags the library by its patch number, and 0.186.0 is the one written for the 0.186 line. A development dependency only, since the types are erased by the build.

## The 3D library at FormCAD's version · 0.3.0 (package.json, package-lock.json)

The viewport draws with `three` 0.186.1, MIT, the exact version FormCAD pins, so the family's two 3D windows share one library and one set of examples (the orbit controls and the line helpers live under `three/examples/jsm`). It is a runtime dependency because the built window ships it.
