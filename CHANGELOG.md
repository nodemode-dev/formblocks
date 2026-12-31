# Changelog

## v0.42.0 · 2026-12-30

The forty-second version finishes what 0.41.0 began: materials and places are sharp by themselves, a shiny floor mirrors the model, and the new words are in every language.

Added

- **The floor mirrors the model** in the 3D view, from about 50% **Shine** on, and in saved pictures and videos. It is blurred at first and clear towards 100%, and it looks as it does in Render Image.
- **Materials in building manuals:** the pages show oak as oak. The parts box and the parts list keep the parts' own colours, so the right brick is easy to find. **Materials on Parts** in the Manual workspace turns them off.

Changed

- **Materials are sharp and have relief with nothing to download**, on phones and tablets too. FormBlocks makes each one sharp by itself, a few seconds after you use it for the first time. The button at the foot of the panel is now **Make Your Own...**, for FormMaterials.
- **The 16 environments are eight times as wide**, 8,192 by 4,096 pixels, so the place behind the model is sharp. They take half the room they did.
- A shiny floor shines more when seen from above, in the view and in Render Image.
- A favourite in the parts palette has a small dot instead of a flame over its picture. The flame shows when you point at it.
- `.glb` exports carry a material's sharp picture and relief without FormMaterials.
- The words added since 0.40.0 are translated in all 29 languages; until now only Chinese had them.
- The installed app is about 11 MB smaller to download than 0.41.0.

Fixed

- A long word for studs, such as Noppen in German, no longer runs into the number beside it.

For agents

- `layout.picture.materials` in `manual.look_set` switches materials on manual pages.

Good to know

- The translations have not been read by native speakers.
- The downloads are still about 30 MB larger than 0.40.0, mostly for the pictures of the 2,978 materials.

## v0.41.0 · 2026-12-30

The forty-first version is about how a model looks: what its parts are made of, where it stands, and how it shines. Asked for in the replies to issue 51.

Added

- **Materials:** about 3,000 ready-made ones on 24 shelves, such as oak, brick, marble, copper, denim and moss, for any part. **Material** in Details, or **Materials...** in the Edit and right-click menus. Search or choose a shelf, press a picture, and it is on the selected parts. Set the size of the pattern and how much of the part's own colour is in it.
- **FormMaterials**, the material library the Form apps share: a free download, for a computer with a graphics card, that draws the materials sharp and with relief, changes their recipes and keeps presets of your own. Materials work without it, from their pictures.
- **Environments:** 16 photographed places, from studios to a beach at sunset, that light the model from all round with their own sun and shadows and stand behind it. Turn them, and make them brighter or darker.
- **Floors:** one colour, checkered in two colours, or any of the 3,000 materials, with a shine that Render Image mirrors the model in.
- **Glow colour:** a part can glow in another colour than its own.
- **Glowing parts** in the Scene workspace: how strongly they shine, how strong the soft light round them is and how far it reaches, and light on the parts nearby in the view.
- `.glb` exports carry the drawn pictures and relief of materials, or their average colour, and glow colours. `.obj` exports carry the average colour.
- For agents: `material.list`, `material.put`, `material.clear`, `scene.environments`, new settings in `scene.set` and `colour` in `part.glow`.

Changed

- The soft light round a glowing part fades over its neighbours and the floor instead of being cut off in a straight line.
- The downloads are about 40 MB larger, for the materials' pictures and the environments.

Good to know

- The 3D view does not mirror the model in a shiny floor. Render Image does.
- The environments are small photographs, so the place behind the model is soft.
- Building manuals show parts in their own colours, not in their materials.

## v0.40.0 · 2026-12-30

The fortieth version is about things that bend and move: hoses, bands and chains, linkages that close, and parts that move by keys. It also gives you more say over the pages of a manual, and over what an export looks like in another program. Asked for in issues 51 and 52.

Added

- **Flexible Parts** (Alt+F): smooth and ribbed hoses, flexible axles, strings, ropes, rubber bands, flat belts and an outline of your own. Drag their points and handles in the view. An end let go over a pin hole or a stud joins there. Tension, twist, hanging and a length to keep are in the panel.
- **Chains and treads** round the wheels you select, crossed belts, and a roller on the other side. The number of links is always whole and the loop always closes; the slack hangs. The links are ordinary parts, so the parts list counts them.
- **Repeat a Part** along a curve.
- **Align Hinges** (Alt+L): click the loose end of a linkage and the connector it should meet, and the hinges and pins between them turn until it does.
- **Movement** in Animate: record how parts move and turn, key by key, for stop motion, gears, linkages and machines. Drag the keys on the timeline, or type how far parts move and turn. The model goes back to how it was.
- **Parts by hand on a manual's page:** move, outline or hide single parts for one step, or show only some, on a submodel's pages as well. Draw your own arrows, or take over the automatic ones and change each.
- Every step of a manual turns and tilts by itself, a page can hold 1 to 6 steps whatever the others hold, and the lines in its pictures have a thickness.
- **Beam in the air** for a spot light. In Render Image, parts throw shadows through it.
- **Line thickness** of the edge lines, 100% to 800%, in the Display panel and in Preferences.
- A `.io` or `.zip` with an LDraw model in it opens, unless it has a password.
- The parts palette can hide the buttons, and the numbers and names, of its pictures, and has an **Undo** for hiding parts and favourites.
- Favourite colours fill as many rows as they need, and can be exported and imported.
- On a touch screen, the Steps tab has buttons that move a step or part up and down and that add to or take from the selection.
- For agents: `flex.*`, `part.hinge_align`, `anim.record_*`, `anim.move_key`, `manual.part_*`, `manual.arrow_*`, `manual.page_steps`, `colours.favourites_export` and `colours.favourites_import`.

Changed

- **Export Model** asks for the kind, the size and quads first. `.glb` and `.obj` files now start at 20 units for a brick, not at its true size in metres, which was so small that other programs bevelled and rendered it badly. Choose **Real** for the size of before. `.stl` stays in millimetres.
- An `.obj` has smoothing groups and quads, and corners are shared, so curves look round and faces can be bevelled.
- The arrow keys turn a part while you hold it or drag it out of the palette. Once it is placed they nudge, as before.

Fixed

- The orthographic view no longer cuts off what is close to the lower edge.

Good to know

- A flexible part does not follow when the parts it joins are moved, and one gear does not turn another by itself.
- The new words are in English, Traditional Chinese and Simplified Chinese. The other languages show them in English for now.
- Linux on 64-bit ARM, such as Debian on an ARM computer, is now among the systems FormBlocks is to be built for. No such build has been made or tried yet.
- Checked in Chrome on Linux with a small parts library made for the purpose, not on a real graphics card, a Mac, Windows, or a phone or tablet.

## v0.39.1 · 2026-12-25

A version of repairs: your files, your parts library and your undo history are safer, parts of your own work at once, and large models answer quickly again.

Added

- **Fetch a newer library from Preferences:** when Check now finds one, its address, size, licence and the Fetch button appear under it, with progress and Cancel. It is not offered for a library folder you set yourself.
- **Models made of several files:** an `.ldr` or `.mpd` that uses other model files in its folder opens with them, as submodels. The message names them, and a saved `.fblk` is complete.

Changed

- Where you type the path of a file to write, FormBlocks asks before it replaces a file that is already there: Save As, Export Model, Save Parts List, Export Favourites, Export Workspaces, Save Picture, Each Step and Render Image.
- Save no longer writes over a file that something else changed since you opened it. It says so and opens Save As.
- Opening a file that is already open shows its tab.
- Select All, Invert and the other select commands take only the parts of the steps shown.
- An agent program from outside makes the folders for frames and manuals in the agent folder only, no longer inside the open model's folder.
- The home page and the manual no longer say that a file can be dropped on the desktop window. It never worked.
- A file that holds shapes of its own says so when it opens. They are kept in the file, but not drawn, exported or counted.

Fixed

- A click in a large model no longer writes the whole undo history to disk again, which took a second and more.
- On Linux, a name typed without its ending in the save window no longer replaces the file with the ending without a question.
- On Android, the notice after a save that stayed inside the app has a Save As button.
- On Android, files that could not be copied to Documents are no longer deleted at the next start.
- A part of your own that you add later is drawn without a restart, and a corrected one gets its new studs and size.
- Parts shown as marked boxes turn into parts when the library arrives.
- A library update that fails keeps the library you had, and so does a wrong zip or a stopped fetch of the shadow library.
- A damaged zip, or one with a password, in Add Parts is named in one sentence.
- One part with a flat matrix no longer stops picking and placing in the whole model.
- The overlap check sees a change inside a submodel at once.
- A submodel named with a backslash and used with a slash is drawn.
- An empty last step is still there after saving a `.fblk`.
- Shift with comma or full stop moves each selected part one step from its own, in place of gathering them in one step.
- Insert and Make Independent keep step cameras and the pages of the building manual.
- Unpack keeps a submodel's comments and leaves one with shapes of its own as it is.
- Mirrored parts face outward in STL and OBJ files.
- Exporting a model with nothing to draw says so, in place of writing a file that other programs refuse.
- Keep FormShot in Sync can be turned off after a reload or a failed export.
- A shorter build video no longer ends with frames of the one before.
- The manual, the wiki and the README say that hidden parts are written to `.ldr` and `.mpd`; only which ones are hidden is not kept. The description of `part.rotate` names the point the turn goes about.

## v0.39.0 · 2026-12-27

The thirty-ninth version makes parts glow and closes what issue 47 asked for, with a way to Android 13 for whoever builds it.

Added

- **Glow:** any part can shine in its own colour, 0 to 100, with a slider in Details or Glow On or Off in the Edit and right-click menus. Parts of several colours each glow in their own. The view shows it with a soft halo, and Render Image lets it light the parts and the ground around.
- The library's glow in the dark colours shine by themselves, as their `LUMINANCE` says.
- `.fblk`, `.ldr` and `.mpd` files keep the glow, copies and the Build Tools hand it on, and `.glb` and `.obj` exports carry it. For agents: `part.glow`.
- `setup/build_android --android13` builds the Android app for Android 13. Releases stay on Android 14 and newer, and the Android 13 app is untested.
- The words of 0.37.0 to 0.39.0 in every language.

Changed

- The Android app says so when Android System WebView is older than 113, instead of opening a window that may be drawn wrong.

## v0.38.0 · 2026-12-27

The thirty-eighth version lets you freeze parts, asked for in issue 47: they stay in view, and clicks go past them.

Added

- **Freeze Selection** (U): frozen parts keep their place in the view in an icy colour, other parts still stand on them and join them, and a click, a box, Select All and every other way of selecting goes past them to what is in front or behind.
- **Unfreeze All** (Shift+U, or the button at the top right of the view with the number frozen). One part alone: right click it, Unfreeze This Part, or press the snowflake in its row of the model tree.
- A project file keeps which parts are frozen, and undo takes a freeze back. Pictures and LDraw files show the parts as they are.
- For agents: `part.freeze`, `part.unfreeze` and `part.frozen`.

## v0.37.0 · 2026-12-27

The thirty-seventh version repairs what issue 47 found in 0.36.0: the wheel, the pivot, a pinch that ran off the view, and taps at other interface sizes.

Added

- **Pivot Tool** (N, Pivot in the tool rail): moves the point a part turns around and nothing else. Click or tap a stud or any point on a part, or drag the dot or one of its arrows. A sign says where the pivot is and has Reset Pivot.
- **Full Screen on Android:** the View menu hides Android's status bar and navigation bar and brings them back, and Preferences, Appearance has a switch for each.
- Preferences, Touch and handles: two fingers on a trackpad turn the view or zoom, for a mouse that is taken for a trackpad.

Fixed

- The wheel of a mouse zooms at every display scale. At 125% or 150%, and with a wheel that turns freely, it turned the view.
- After a pinch that ran over Android's bars or a panel, the window works on. It stayed in the pinch and took no other touch until the app was started again.
- On Android a tap lands where the finger is at every interface size. Below 100% it was off to the upper left, above 100% the other way.
- Reset Pivot on a part whose pivot was never moved says so and names the tool that moves it, in place of an error.
- A click beside every part with the Turn Tool no longer fixes the pivot at the part's own middle.

## v0.36.0 · 2026-12-25

The thirty-sixth version brings FormBlocks to iPhone and iPad for people who build it themselves, speaks every language again, and has a user manual that answers what you want to do. It is the one release that carries everything since 0.30.0.

Added

- **iPhone and iPad:** an app you build with a Mac, Xcode and your own Apple Account, from this repository. `./formblocks ios` puts it together and `docs/ios/BUILD.md` explains every step. The engine runs on the device, keys go into the Keychain, exports show in the Files app, and videos are saved as MP4. It is not signed, not in the App Store, and it has not been compiled or run on a device yet.
- **A user manual by task:** pages for building, workspaces, animations, light and cameras, building manuals, phones and tablets, with today's names and places. The developer pages in the wiki cover the same ground from the inside.
- **Every language again:** all texts since 0.30.0 in the 29 translations, with the names of animation types, presets and manual styles.
- **Agent skill packs:** the driving, manual and harness packs cover workspaces, light, cameras, animations, camera paths, manual pages and the panel system.

Changed

- The menus start with what is used most: Undo and the clipboard in Edit, New and Open in File. Move, Turn, Build Tools, Display, Grid, Cameras and other long families unfold under one row.
- An agent program from outside can write pictures, videos and manuals only as new files, in the open model's folder, the agent folder or a folder you granted. Installing manual templates asks every time.
- `play.start` and `workspace.show` say so when no window is open, in place of doing nothing.
- The screen of an iPhone or iPad stays on while a video is recorded or a picture is rendered.

Fixed

- A tablet or phone whose screen also takes a pen gets the stick, the round keys and the finger sized controls. Until now it was taken for a computer with a mouse.
- With the agent dock open, the field you type in no longer lies behind it when the keyboard of a tablet comes up.
- An Android device whose WebView was never updated shows the colours, the model tree, the steps, the parts list and Details. They were empty there, and page pictures were cut off.
- Android keeps the letters of a file name in any script.
- A phone held sideways has a 3D view in every workspace, and the cube, the selection bar and Play Build's bar stand clear of each other.
- Delete and the arrow keys no longer reach the model while buttons are being arranged.
- A model with a damaged manual line opens, and an animation type with a damaged id is refused in words.
- On a tablet or phone every button, tab, colour, list row and field is at least 36 pixels, and none covers another; only the model tabs and the status bar are a little lower on a phone held sideways. Share and Building Rules no longer print their rows over each other on Android.
- The manual's styles and the animation library no longer push what is under them when they arrive.

## v0.35.0 · 2026-12-24

The thirty-fifth version makes FormBlocks easier to start with and yours to arrange: a first build guide, a bar for what is selected, panels and workspaces of your own, and buttons over the view that you can move.

Added

- **First Build Guide:** five short steps from an empty grid to a model that builds itself. Each step points at the control to use, moves on when you have done it, or does it for you.
- **A bar for what is selected** at the top of the view: Colour, Turn, Tip, Up, Down, Duplicate, Join, Hide, Group, Delete and More. While you hold a part, the same place tells you what to do next and says when there is no room.
- **Arrange View Buttons:** drag the view cube, the selection bar, the stick, the touch keys and the other buttons over the view to where they suit your hands. They snap to the edges and to each other and never overlap. Set their size and opacity, or hide what you do not use. Computers, tablets and phones each remember their own places, also for upright and sideways.
- **Panels of your own:** New Panel makes a panel with buttons for any command, favourite parts, colours and a note. A right click on a command adds it to a panel or to the tool rail.
- **Your tool rail:** choose its tools and their order, the side it stands on, and whether names show.
- **Saved workspaces:** keep the panels, the tool rail and what shows on the view under a name, and carry them to another computer in a file.
- **What Shows on the View:** a switch each for the tool rail, selection bar, view cube, layout buttons, touch keys and the rest, for each workspace.
- **Help where you are:** What Can I Do Here (F1) offers four things to try in the open workspace and shows where they are. Keys and Gestures (?) has every key on one page.
- **Share:** one menu for pictures, videos, manuals, 3D files, parts lists and sending to FormShot.
- **For agents:** new commands `workspace.export` and `workspace.import`, and the settings `my_panels`, `tool_rail`, `view_shows`, `view_buttons` and `my_workspaces`.

Changed

- On a tablet the selection bar has the top row of the view to itself and the view cube stands below it. On a phone the view buttons stand under the cube, and Parts and Colours are at the top left.
- The touch keys stand low beside the stick, off the model, and are away while nothing is selected or held.
- On narrow windows the side panels are drawers in every workspace. On a phone they rise from the bottom.
- The status bar holds Snap, Grid, Angle and one Building Rules menu, with a sentence for each rule, in place of ten switches.
- New, Open and Save show their names where there is room, and Undo and Redo stand beside them.
- Details shows units and explains each row. Categories have pictures, and empty panels say what to do next.
- Plainer names: Paint has one name everywhere, and Transform Space is now Move Along the Part. Keys and command names for agents are as they were.
- The tool rail is hidden at first in Animate and Manual, where its tools have no use.

Fixed

- A tap with a held part puts it where you tap. It did nothing before, or used the last place your finger had slid to.
- A model opened without a saved camera is shown whole. It could open close up and cropped.
- Muted and accent text is easier to read in the FORM-DARK, Dark and Light themes.
- The top bar no longer runs past the edge of a narrow window.

## v0.34.0 · 2026-12-24

The thirty-fourth version turns building manuals into a workspace: see every page as it will print, move and size anything on it, call out details, and open the result in FormDesign.

Added

- **The Manual workspace** (Ctrl+4 or Ctrl+Shift+M) shows the finished manual page by page as soon as you open it, with nothing to set first.
- **Move and size anything on a page:** the picture, parts box, step number, sub-assembly, details, notes, page number and title. They hold to nine places with guide lines, or stand anywhere with Ctrl held, for every step or for this one only.
- **Detail callouts and notes:** press Add Detail or Add Note and click a spot on the model. A detail is a magnified round or square picture with a line to its place; a note is a line of text with an arrow. With Show small parts larger, which five of the styles have on, small parts get a detail by themselves.
- **Any view:** front, back, left, right, top or corner, a small cube to turn to any angle, and a view and zoom of its own for a single step.
- **Save as My Style,** and a Reset for each group of settings. The manual's look is kept in the model file.
- **FormDesign:** FormBlocks finds the installed FormDesign app, makes the PDF with it and opens the manual there as an editable document, with real text, named styles and layers. A document you have edited is never overwritten.
- **For agents:** new commands `manual.preview`, `manual.preview_cancel`, `manual.pick`, `manual.look`, `manual.look_set`, `manual.step_layout`, `manual.step_view`, `manual.layout_options`, `manual.detail_add`, `manual.detail_set`, `manual.detail_remove`, `manual.note_add`, `manual.note_set`, `manual.note_remove`, `manual.formdesign_status` and `manual.open_in_formdesign`.

Changed

- All 14 styles fill their pages: each picture is fitted to the model, and no box covers it.
- Front, back and side views show the studs and some depth instead of a flat strip. Flat gives the straight view.
- The dialog Make Building Manual is gone; everything it did is in the workspace.
- `manual.html` has a list of its pages and prints one page to a sheet.

Fixed

- The outline of new parts can be seen on parts of the same colour, with a pale edge round it.
- FormDesign was only found as a folder of source code. The installed app has no such folder, so the connection could not work.

## v0.33.0 · 2026-12-24

The thirty-third version fills the Scene workspace: lights that really light the model, cameras with a lens and a frame, and ready-made lighting in one click (issue 45).

Added

- **Ready-made lighting:** Built-in, Three point, Soft studio, Window, Sunset, Top light, Night and Stage. One click lights the model, whatever its size, and Undo brings your own lights back.
- **Lights of your own:** bulbs, spots and suns with brightness, colour, cone width, softness and shadow. Each stands in the 3D view as a round mark in its own colour that you drag, move with arrows or aim at a part, or place it on a pad seen from above.
- **Cameras:** keep any view as a camera, look through it, and let it follow the view while you move. Each has a lens (wide, normal, close-up or in millimetres), a tilt, a picture shape with a frame over the view, and a blurred background with the part in focus that you choose. Small pictures of all cameras stand along the bottom.
- **Scene settings:** the built-in light, light all around, overall brightness, shadows in three qualities, and a background of its own such as a sky.
- Save Picture, Render Image and Play Build frames and videos can be taken through a camera, in its shape and with its blur.
- **For agents:** new commands `scene.get`, `scene.set`, `scene.state`, `lights.aim`, `lights.duplicate`, `lights.setup`, `cameras.list`, `cameras.add`, `cameras.set`, `cameras.aim` and `cameras.duplicate`, and more fields on `lights.add`, `lights.set` and `camera.set`.

Changed

- Saved views are called cameras now, and hold the lens, tilt, blur and shape. Views you saved before are there as before.

Fixed

- Lights of a model were kept in its file but never drawn. They now light the 3D view, the Realistic Viewport, pictures, videos and Render Image, with shadows (issue 45).

## v0.32.0 · 2026-12-24

The thirty-second version fills the Animate workspace: chain animations on a timeline, make types of your own, fly the camera along a path and save the result as a preset (issue 45).

Added

- **Chained animations:** put several animation types one after another on a timeline. Each clip has its own length, speed and waits, plays forwards or backwards, moves all parts, some steps, some colours or the parts you choose, and follows the clip before it with a cut, a fade or an overlap.
- **A library of 26 types,** each with a small moving picture: the 15 of Play Build and 11 new ones, among them Domino and Whirl.
- **Types of your own:** copy a type or start a new one, then set where parts come from, in which order, how they move and how they look, in plain words, with the result playing on your model as you change it. Surprise Me makes one for you. Your types are there for every model.
- **Presets:** nine ready-made animations, and Save as Preset for your own. A preset fits any model and can be exported and imported as one file.
- **Camera moves:** a camera track under the clips, with orbits, saved views, follow the build and paths of your own.
- **Camera paths:** turn the view and press Add Point Here, and again, and the camera flies through your points. Or take a ready-made path (ring, fly over, low sweep, spiral up, zoom in, my cameras), or record your own moves. Points and what they look at can be dragged in the 3D view, and a small window shows what the camera sees.
- **Build It for Me** makes a whole animation that suits the model in one click.
- **Save Video** from the timeline, as WebM of the view, as MP4 at a size you choose, or as numbered pictures.
- **For agents:** 19 commands in the areas `anim` and `path`, and `play.start`, `play.frame`, `play.frames` and `manual.make` take a saved animation by name.

Changed

- Animations and camera paths are saved in the model (`.fblk`, `.ldr` and `.mpd`), with undo. Other LDraw programs ignore them.
- The Play Build bar has Open in Animate, which takes the type you chose along.

## v0.31.0 · 2026-12-24

The thirty-first version gives the window four workspaces, panels you arrange yourself and a new set of icons, and redraws the Play Build animations of issue 45.

Added

- **Workspaces:** Build, Scene, Animate and Manual, switched in the middle of the top bar or with Ctrl+1 to Ctrl+4 (Cmd on a Mac). The camera, the selection and every scroll position stay as they are.
- **Panels you arrange:** drag a panel by its heading to move it up, down or to the other side, drop it on another panel to put both in tabs, or drop it over the 3D view to let it float. The menu in each heading does the same without dragging, and Alt with the arrow keys moves a panel from the keyboard.
- **Room for the view:** shrink a side column to a strip of icons, each of which opens its panel over the view, and open it again with one click. The Window menu shows and hides each panel, Lock Panels keeps them where they are, and Reset Panels puts them back. Each workspace keeps its own arrangement.
- **New icons:** 213 icons drawn as one set, so every tool, menu row and switch has a picture of its own that says what it does.
- **Hold and Length in Play Build:** how long the finished model stays at the end, 0 to 5 seconds, and how long the building takes, 5 to 120 seconds. Agents have both as `hold` and `length` (issue 45).

Changed

- Favourites have a flame in place of the star, and texts that said "starred" say "favourite".
- Step by Step, Exploded View, Manual Flipbook, Layer Sweep, Wireframe to Solid, Colour Sort, Rewind and Pop In are redone (issue 45).

Fixed

- The finished model stays on screen for two seconds at the end of an animation, at any speed, in recordings too. Before, a recording at 4x cut it off almost at once (issue 45).
- Parts fade in and out truly see-through on any background, their edges with them, instead of turning grey (issue 45).
- Colour Sort no longer leaves parts floating in the air: colours still to come show as thin outlines. Rewind ends on the first step instead of an empty view (issue 45).
- Selection colours, turn rings and move handles no longer show in recordings (issue 45).

## v0.30.0 · 2026-12-24

The thirtieth version makes FormBlocks work on Android tablets and phones: exports arrive where you put them, the keyboard stays open, the window keeps up with the engine, and the building tools and touch keys have room of their own (issues 42 and 43).

Added

- **Tool rail:** Select, Move, Turn, Join, Paint, Stamp, Pick Colour, Hide and Build Tools stand beside the 3D view at every window size, each with its icon and name. Hold Select, or right-click it, to choose what a click selects. View, Tool Rail hides it (issue 43).
- **Nine touch keys** in two groups: Up, Down, Duplicate, Delete and Cancel on one side, four arrows on the other. Preferences sets their side and size, or hides them (issue 43).
- **Height of Up and Down:** the grid step, one plate (8 LDU), 10 LDU or one brick (24 LDU) (issue 43).
- **Stick speed and handle size:** the on-screen stick turns at the speed you set, also with a mouse if you want it, and the move handles can be drawn from half to two and a half times their size (issue 43).
- **Export to a folder on Android:** exports that make several files ask for a folder once and put every file there (issue 42).

Changed

- After every export and save, FormBlocks says the name of the file and where it is.
- Theme, accent, density, language and panel layout stay as you left them after Android closes the app, from the first frame.

Fixed

- On Android, recordings, pictures, renders, manuals, parts lists and favourites are written through Android's own save sheet. Before, some of them went to a folder no file manager could open, and nothing said so (issue 42).
- Typing in the right column no longer closes the keyboard. The section you type in stays open and in view while the keyboard is up (issue 43).
- New tabs and dropped parts show at once after the app was in the background. A live link that has died without a word is found and replaced in about three seconds (issue 43).
- Touch keys, view buttons, the step strip and the Play Build bar no longer cover each other (issue 43).
- Each touch key ran its command twice; it now runs once.
- The stick turned the view faster on screens with a higher refresh rate; it now turns alike on all of them.

## v0.29.1 · 2026-12-23

A small fix: right-click belongs to FormBlocks, not to the browser underneath it.

Fixed

- Right-clicking the window no longer opens the browser's menu (Back, Refresh, Save as, Print). Text fields and the terminal keep Cut, Copy and Paste, and FormBlocks' own right-click menus work as before.

## v0.29.0 · 2026-12-21

The twenty-ninth version makes FormBlocks look and work like the rest of the Form family: the same menus, Preferences, themes, Home and splash, and one command that starts its MCP server.

Added

- **Menus from the keyboard:** on Linux and Windows, Alt goes to the menu bar, F10 opens the first menu, Alt with a menu's first letter opens that menu (Alt+H still hides parts), and typing in an open menu jumps to a row.
- **Cocoa:** all 26 of the family's themes are in Preferences, Appearance. FormBlocks Dark follows under More looks, and the theme you chose stays chosen.
- **Home's side panel:** an arrow on its edge hides and shows it. Drag the edge to resize it, or double-click it for the first width.
- **Show agent dock tour again:** in Preferences, General. The tour now shows by itself only once, even if you skip it.
- **One MCP command:** `./formblocks run mcp` starts the MCP server, as in every Form app, and `--check` starts it, counts its tools and ends. `mcp` still works, and `./formblocks agents install` moves an older registration to the new command.

Changed

- Menus are grouped, scroll inside three quarters of the window with a small arrow when there is more below, and never open off the window or under the pointer.
- The search box at the top of every menu is gone. Search Commands (Ctrl+K) finds the same commands.
- Preferences can be moved by its heading and stays where you put it.
- The Settings gear and the splash are the family's.

Fixed

- Opening Preferences no longer makes your system ask for a password for each saved provider key. Keys saved before this version stay saved; their last four characters show once they are used.
- Your theme, panel sizes and other window settings are kept even when FormBlocks has to start on another port.
- On Windows, two ways a start could hang are closed. The engine no longer asks a system service (WMI) that may never answer, and nothing it loads or starts can wait on the pipe to its window, which stopped FormWav on one PC. Neither was reported for FormBlocks. A slow start writes what it was waiting for to the log.

## v0.28.0 · 2026-12-17

The twenty-eighth version follows up issue 37: on Android the library can live in a folder a file manager can reach.

Added

- **Library in Documents/FormBlocks (Android):** Preferences, Library, Keep the library in Documents/FormBlocks copies the parts library, your own parts and the shadow library to Documents/FormBlocks, where a file manager can open, add and change files, and FormBlocks uses that folder from its next start. Android first asks you to allow All files access for FormBlocks, which it needs to read files a file manager put there; without it nothing changes and Add Parts and Choose Zip keep working. Turning it off copies everything back to FormBlocks' own folder and leaves Documents/FormBlocks for you to keep or delete. Settings, keys and caches always stay private, and saving still goes through Android's save sheet (issue 37).

## v0.27.0 · 2026-12-17

The twenty-seventh version answers issue 37: FormBlocks on a tablet or phone, parts of your own on Android, a grid for Nanoblock, and the interface in 30 languages.

Added

- **Languages:** Preferences, General, Language sets the interface language at the next start: English, Spanish (Spain and Mexico), Portuguese (Brazil), French (France and Canada), German, Italian, Dutch, Danish, Finnish, Norwegian, Swedish, Russian, Polish, Czech, Hungarian, Ukrainian, Turkish, Greek, Serbian (Latin), Simplified Chinese, Traditional Chinese, Japanese, Korean, Indonesian, Thai, Vietnamese, Arabic (right to left) and Hindi. With no choice, FormBlocks uses your device's language when it has it (issue 37).
- **Touch:** pinch with two fingers to zoom and drag with two fingers to pan the 3D view. On a touch screen an on-screen stick at the lower left turns the view, and round touch keys at the lower right run Turn, Tip Up, Duplicate, Delete and Step Back, so you can build without a keyboard (issue 37).
- **Parts of your own:** Preferences, Library, Add Parts takes .dat, .ldr or .zip files through the system file picker and files each part where its header says. They show in the Parts panel beside the library's and are kept with your settings, so they work on Android, where the library folder cannot be reached without root. Remove Parts takes them out again (issue 37).
- **Shadow library from a zip:** Choose Zip adds a shadow library you downloaded, the way to add one on Android (issue 37).
- **Quarter grid step:** 5 LDU across and 4 up, a quarter of a stud, for Nanoblock building (issue 37).

Fixed

- A model saved on the Free grid step read its snap line back as an error; it now reads back as Free.
- The interface's development tools move to Vite 8.3.8, so the dependency check reports no known vulnerabilities again.

## v0.26.0 · 2026-12-16

The twenty-sixth version answers the 0.24 reports (issue 33) and the .dat file report (issue 35): custom parts with texture numbers draw their faces, the centre point moves along one axis and is kept in every file, ball joints turn freely with their limits off, outlines stay steady in Play Build, Favourites get folders and travel between computers, building manuals can be laid out by hand, and a realistic viewport and Render Image bring global illumination.

Added

- **Manual layout** in Make Building Manual: a Layout section switches a submodel's manual between Automatic (the model's own steps, as before) and Manual. Manual starts from the model's steps and never changes them. Drag parts between the manual's steps, move them to a step or a new step, and move steps up and down; Start Again goes back to the model's steps (issue 33).
- **Pull Out** draws chosen parts, or a whole submodel, out of place along a direction and distance you choose, with an arrow and a dashed guide line to where they go in; In Place puts them back (issue 33).
- **Submodel pages**: a submodel can get its own run of pages, labelled with its name, before the step where it goes into the main model, and that step shows the finished submodel ready to put in (issue 33).
- **Page choices** for each step: start a new page, how many steps share a page from it on, and whether its parts box shows. The manual layout is saved in the model (`.fblk`, `.ldr` and `.mpd`) and opens again as you left it; other LDraw programs ignore it.
- **Realistic Viewport** (View menu, the Display panel and Preferences, 3D space): soft contact shadows, light from a built-in studio environment, a soft shadow on the ground and plastic, transparent, chrome, metallic, pearl and rubber surfaces, in low, medium or high quality; off by default for building speed (issue 33).
- **Render Image** (File menu and top bar): a path traced PNG with light bouncing between parts and soft shadows, at the size and samples you choose; it renders in the background with progress and Cancel, and further renders wait their turn (issue 33).
- **Pivot along one axis**: with the pivot tool on, three arrows at the pivot dot move it along X, up or Z alone, in the grid step; press G while dragging to change the step. A Pivot row in Details takes the pivot's X, Y and Z in LDU (issue 33).
- **Limits** switch in the status bar beside Floor, so a ball joint can be turned freely with Floor, Overlap and Limits off; a stopped turn says which switch stopped it (issue 33).
- **Favourite folders**: make, rename, reorder, open and close folders, and move a favourite into one by its right-click menu or by dragging. Export Favourites and Import Favourites take your favourites and folders to another computer without listing a part twice (issue 33).
- For agents and the command line: `manual.layout` and seven `manual.layout_*` commands, `picture.render`, `view.realistic_toggle`, `parts.favourites_export` and `parts.favourites_import`, and `realistic`, `realistic_quality`, `render_width`, `render_height` and `render_samples` in `view.display`.

Fixed

- Custom parts from other LDraw editors whose triangle or quad lines carry texture coordinates after the points show their faces instead of only their edges, and keep those numbers when written back (issue 35).
- Custom parts whose file starts with a `0 FILE` line are no longer filed under a "FILE" category; they take the title on the next line, and the parts index is rebuilt once to move them (issue 35).
- A pivot you moved is kept when you save as `.ldr` or `.mpd` and reopen, not only in `.fblk`; the pivot dot moves in the grid step shown in the status bar (issue 33).
- Outlines no longer flicker or vanish during Play Build, including in orthographic view and in kinds that move the camera, and a part appearing no longer flashes at its finished place for one frame (issue 33).
- The parts palette no longer draws one frame of squeezed tiles the first time a list of parts is shown.

Not checked

- Render Image and the realistic viewport were run on a software renderer only; a real graphics card, the desktop apps and Android are not checked yet. Transparent parts stay noisy at 256 samples.
- Callouts in a manual layout go one level deep, and earlier steps are not faded in manual layout pictures.

## v0.25.0 · 2026-12-15

The twenty-fifth version brings FormBlocks to Android, adds language model providers and an Assistant that builds through FormBlocks' own commands, puts OpenCode, Grok Build and Ollama in the agent dock, and gives the window its own titlebar on Linux and Windows.

Added

- **FormBlocks for Android** (Android 14 or newer, 64-bit Arm): the same window and engine on tablets, Samsung DeX, Chromebooks and phones. The desktop layout on a wide window with a mouse, touch-sized menus and buttons on tablets and phones, and every menu in one row that scrolls sideways when narrow. Open `.fblk` and LDraw files shared from other apps, and open and save through Android's own sheets. The parts library is fetched in the app after your consent, as on a computer.
- **Providers** in Preferences (also Edit, Providers...): OpenCode, OpenCode Go, Anthropic, OpenAI, xAI, Google, OpenRouter, Ollama, LM Studio, or a provider of your own with its address, key and model, typed or loaded from its model list. OpenCode uses its current address and picks the right endpoint for each model.
- **The Assistant**, a tab in the agent dock (Window, Assistant): the model you chose changes your model through FormBlocks' own commands, each one an undo step. It is off until you turn it on in Providers.
- **OpenCode** and **Ollama** in the agent dock, its More agents menu and the Install commands; `./formblocks agents install opencode` registers FormBlocks with OpenCode. Ollama runs the model chosen for its provider, and the dock says when an Ollama server answers at that address.
- **FormBlocks' own titlebar** on Linux and Windows, with the menus, the model's name, minimise, maximise or restore and close, and resize edges all round. On Linux, View, **Use the Desktop's Titlebar** puts your desktop's titlebar back, with the menus in a row under it.
- On Android the dock has the Assistant, Ollama by its address, and Claude Code, Codex, OpenCode or Grok Build when Termux has them, or Termux's two setup steps when it is not ready.

Changed

- Grok is shown as **Grok Build**, xAI's coding agent, everywhere FormBlocks names it.
- Send to FormShot also finds a FormShot that FormPortal installed, in a custom apps folder too.
- Keys are kept by the Form family's shared key store: the system keychain, or where none answers an encrypted file only you can read with its key kept apart from it; on Android, sealed with a key from the Android Keystore.
- On macOS the menus are only ever in the menu bar at the top of the screen, and the window's frame is chosen before it first draws on every system.

Not on Android

- Terminal tabs and agent programs in the dock, Chat with Claude Code, Send to FormShot and laying out a manual with FormDesign each say they are not available on Android. The build movie is saved as its PNG frames there.

- Run for this version: the engine's selfcheck and tests (47 passed), the engine started on a port of its own and stopped, the provider and Assistant routes with and without the window key, a provider key saved where no keychain answers (sealed file, key in the config folder), the Android engine entry started and stopped on this computer with the Android answers checked, the MCP server's `initialize` and `tools/list` over stdio (179 tools), the type check and the window build, `cargo check` for the desktop shell, `./formblocks agents sync` and `agents check`, the skill packs' format gate, and the Android project's Gradle `help` and Kotlin compile.
- Not run: the APK (built by formcompiler; this workspace builds only the family's proof APKs); the desktop app and its titlebar on Linux, Windows and macOS; the window on an Android device; a real provider or Termux; numpy 1.26.2 with the engine on Android (numpy 1.26 has no wheel for this computer's Python 3.13).

## v0.24.0 · 2026-12-14

The twenty-fourth version makes building manuals look like printed instructions, lets you make manual styles of your own, and fixes the editing problems reported in issue 31.

Added

- **Manual pictures** (issue 30): orthographic by default, so a part in a step looks as it does in its callout; the parts a step adds outlined in red; parts that go in from the side or from below pulled out along their joins with a red insertion arrow; sub-assemblies whose parts join sideways built first in a callout panel; the step's parts as pictures with their counts in a box sized to them (at most about a quarter of the step); and a **finished model** page from the front corner, the back corner and above. Earlier steps fade toward the page's paper, not the window's dark background.
- **Instruction**, a 14th manual style and the new default: white landscape pages, a large step number, a light blue parts box, flat pictures, red outlines and arrows.
- **Customise** in Make Building Manual: start from any style, change its name, colours, page, steps a page, step number, parts callout, pictures and switches, and Save Style; **From FormDesign** starts a style from a FormDesign Brand or template, whose eight colour roles are the manual's. Custom styles are listed with the others and go into FormDesign's templates too. For agents: `manual.style_save`, `manual.style_delete`, `manual.style_from_formdesign`, `manual.formdesign_sources`, and `manual.make` gains `projection`, `outline`, `explode` and `final_views`.
- **Kept pivots** (issue 31): a pivot you drag or set with the pivot tool stays with the last selected part through other selections, moves, turns, undo, saving and its copies, including copies of groups. Reset Pivot (Shift+J) forgets it. With several parts selected, turns are about the last one.
- **Absolute or Relative** axes (Shift+M, in the status bar): Relative turns and moves along the last part's own axes, rings and move handles alike.
- **Floor** switch in the status bar: off, a turn is never lifted onto the ground, so the pivot no longer bounces while you turn, and the ground never stops a hinge or ball turn.
- **Grid** switch in the status bar to hide the ground grid, also in Play Build and pictures; and a **Free** grid step with no rounding, nudges of 1 LDU.
- **Mirror Copy** in the part menu: copies mirrored across the last part's pivot, with Left parts swapped for their Right counterparts from the library's names; parts with no counterpart are named.
- In the Steps tab, drop a part on another part's row to put it before it, and Alt with the arrows moves it row by row; Play Build and manuals follow this order.

Fixed

- Outlines of the newest copies of a part disappeared, in the view and in pictures, until the file was reopened.
- Parts did not snap onto groups (uses of a submodel), so snapping seemed to stop after making groups.
- Choosing a colour for a group changed nothing when its bricks had colours of their own; now the parts inside change, and the status bar says how many other uses changed with them.
- A part moved to another step in the Steps tab went to the bottom of it, and Play Build ignored the order within a step.
- With the overlap check off, the ground still stopped ball and hinge turns, turning the rings yellow.

- Run for this version: the engine's selfcheck and tests (47 passed), the type check, the window build, `./formblocks agents sync --check`, the skill packs' format gate.
  - In-process checks against stand-in parts of our own: kept pivots through turn, move, copy, paste, undo, save and reopen; a 2 by 2 seats with 8 joins on one, two and three groups; group recolour; the floor off gives no lift; Free keeps 13.37, -2.5, 4.123; parts reorder within a step; Mirror Copy swaps a Left wedge for its Right and every copy's turn has determinant 1; a side brick is planned out along its stud with one arrow; custom styles saved, refused, made from a FormDesign Brand, listed and deleted.
  - In headless Chrome: no layout shift on load under 4x CPU and a slow network, after building, or with Customise open; twelve copies of a brick placed after loading all keep their outlines; a manual in Instruction with outlined new parts, a side part pulled out with its arrow, picture callouts and the finished model page.
- Not run: the desktop app; the real LDraw library (never fetched by an agent); ball joints and Left and Right counterparts with real parts; FormDesign laying out a manual with the new pictures; the MCP smoke script's write step, which needs a running window and fails the same way on 0.23.0.

## v0.23.0 · 2026-12-13

The twenty-third version adds the density setting left out of 0.22.0.

Added

- **Density** in Preferences, Appearance: Compact, Regular or Roomy. Compact makes the bars, buttons and list rows smaller so more rows show; Roomy makes them larger and easier to hit. The lists, the right column and the top bar follow at once, and the choice is in place before the window first draws. The colour and details sections keep their heights.

Fixed

- The top bar's tool row now decides whether to fold from the button size in use, not the size when the window opened.

- Run for this version: the engine's tests, the type check, the window build, `./formblocks agents check`.
  - In headless Chrome under 4x CPU on the car example: model tree rows 28, 24 and 32 pixels at Regular, Compact and Roomy, each spaced by its own height; the top bar 40, 36 and 44 pixels; no button or tab overflowing; Roomy kept through a reload; no console errors.
- Not run: the desktop app.

## v0.22.0 · 2026-12-13

The twenty-second version lets you shape the 3D space and the window, and makes the window's controls look alike.

Added

- A **3D space** page in Preferences, also opened by **More settings** in the Display panel or **3D Space Settings** in the View menu. It holds every Display choice and adds:
  - the gradient's bottom colour;
  - the edge lines' colour (each part's own, black, grey or white);
  - light strength from 50% to 200%;
  - the grid's colour, strength, and its stronger lines every 4, 8, 10, 16, 32 or 48 studs;
  - a solid ground in a colour of your choice;
  - the view cube on or off;
  - the open model's projection and field of view.
  Sliders show the change as you drag.
- On the Appearance page: **Interface font** (Inter, System or Rounded), **Corners** (Square, Soft or Round) and **Reduce motion**. They are in place before the window first draws.
- For agents: `view.display` takes `colour2`, `brightness`, `edges`, `grid_colour`, `grid_strength`, `grid_major`, `ground`, `ground_colour` and `cube`.

Changed

- The chosen tab in the parts palette (Categories, Favourites and the rest) and in the colour row (Recent, In this model, Starred) now looks like every other choice in the window: the accent tint with an accent line.
- The Display panel has a close button, and Build Tools' close button is the same icon as the other panels'.
- The window follows the system's reduce-motion setting for its transitions, as the camera already did.

- Run for this version: the engine's tests, the type check, the window build, `./formblocks agents check`.
  - Engine: the new fields are kept, and wrong values are refused with a sentence (a 12 stud spacing, a colour word for the gradient).
  - In headless Chrome under 4x CPU: the 3D space settings on the car example (gradient, white edges, a blue grid every 16 studs, a solid ground with the wheels still in view, the cube hidden); the page opened from More settings with the panel closing; orthographic and back from the page; font and corners kept through a reload; both palettes' tabs switched; no console errors and no layout shift.
- Not run: the desktop app.

## v0.21.0 · 2026-12-13

The twenty-first version opens several models at once in tabs and adds a home page like the other Form apps have.

Added

- Tabs: a row under the top bar with one tab for each open model, up to 24, each with its own undo and unsaved state. **+** or Ctrl+T opens a new tab, Ctrl+Alt+Right and Left move between tabs, and Ctrl+Shift+W closes the one shown. Closing a tab with unsaved changes shows it and asks to save, discard or cancel. Open tabs come back when FormBlocks starts again.
- Opening a file puts it in a new tab, unless the tab shown is empty, so nothing open is replaced.
- A home page (the house button at the left of the tabs, or Ctrl+Shift+H): open a file, start a new model, your recent models with a picture of each, starters (an empty model, a 32 x 32 green baseplate, a 48 x 48 grey baseplate, a 16 x 16 plate), the example models that come with the parts library, and the models open now. It can open when FormBlocks starts (Show at launch). In the desktop app, model files dropped on the window open in tabs.
- For agents: `tabs.list`, `tabs.new`, `tabs.switch`, `tabs.close`, `tabs.next`, `tabs.prev` and `model.examples`, described in the driving skill's files guide.

Changed

- An unsaved model is named after its tab (Untitled, Untitled 2) in the tab, the top bar, the window title and the unsaved prompt.
- The recent files list belongs to the app, not to one model, so every tab shares it.

- Run for this version: the engine's tests, the type check, the window build, `./formblocks agents check`.
  - In headless Chrome under 4x CPU: the home page at launch, a starter baseplate, a new tab, switching tabs, Ctrl+Shift+H, an example opening in a new tab, its picture appearing in Recent models, Esc and the house button closing home, and closing an unsaved tab (Cancel and Discard); no console errors, and layout shift under 0.0001 across the run.
- Not run: the desktop app, so dropping files on the window was not seen working.

## v0.20.0 · 2026-12-13

The twentieth version gives FormBlocks the Form family's window: real menus, its own window buttons, and a Settings gear.

Added

- A menu bar: File, Edit, View, Select, Model, Step, Window and Help, in place of the menu button. Every menu opens with a search box that finds any command, the window's and the engine's, and Enter runs the first match.
- On a Mac, in the desktop app, the menus are in the system menu bar with their keys, and the window draws no menu row.
- On Windows and Linux, the desktop app draws its own minimize, maximize and close buttons at the right of the top bar, and the window is dragged from the top bar, as the other Form apps do.
- A Settings gear at the right end of the top bar opens Preferences. Its pages are on a rail beside the dialog, joined to it by a wire that follows the page you are on.
- **Overlap marks** switch (Marks in the status bar, Overlap Marks in the View menu): hides the outlines on overlapping parts and keeps the overlap check.

Fixed

- On a Mac, the window's red, yellow and green buttons no longer cover the menu and the FormBlocks mark.
- The overlap outlines no longer come back a moment after you edit the model, once their switch is off.
- The top bar's tools no longer overlap one another when the window is narrow; they fold into the Tools button when they do not fit.

- Run for this version: the engine's tests, the type check, the window build, `./formblocks agents check`, `cargo check` of the desktop shell.
  - In headless Chrome under 4x CPU: the menu bar, moving between menus, the command search, the gear and the Preferences rail and wire, and the Marks switch; no console errors; the only layout shift was the search results reflowing as the box is filled by a script.
  - The macOS layout checked by setting its classes in the browser.
- Not run: the desktop app on any system, so the system menu bar on a Mac and the window buttons on Windows and Linux were not seen working.

## v0.19.0 · 2026-12-13

The nineteenth version brings the building features of 0.13.0 to 0.18.0 together.

Added

- Play Build and Make Building Manual on the step strip, at its right end, and in the top bar's tools beside Build Tools; Play Build's button is lit while it plays.
- The start card lists what to do once there are parts: Join parts (L), Build Tools (Shift+B), Play Build (Shift+P) and Manual (Ctrl+Shift+M).
- A manual can carry its build video: the Make Building Manual dialog's Build video choice (or `animation` on `manual.make`) adds a Play Build video to the manual's folder, shown at the top of the manual page and left out when printing.
- For agents: a presenting-a-build skill, from checking that a model holds together to its instructions and video.

Fixed

- The model tree's rows no longer move sideways when the list first needs a scroll bar.
- The top bar no longer lit buttons other than the pick mode when the pick mode changed.

- Run for this version: the engine's tests, the type check, the window build, `./formblocks agents check`.
  - In headless Chrome: the start card's four buttons, Play Build from the step strip lighting its top bar button, and a Classic manual with a Pop In video of 128 frames shown at the top of its page; under 4x CPU while building a model, layout shift 0 and no console errors.
- Not run: Windows, macOS, the desktop app.

## v0.18.0 · 2026-12-13

The eighteenth version plays the build.

Added

- Play Build (Shift+P, or View in the menu): your model's build as an animation, every part arriving in building order without changing the model.
  - 15 animations: Rain Down, Step by Step, Exploded View, Macro Assembly, Manual Flipbook, Layer Sweep, Spiral In, Grow, Scatter and Gather, Wireframe to Solid, Orbit Cinematic, Colour Sort, Rewind, Conveyor Slide and Pop In.
  - A bar with play and pause, start again, a scrubber, speed from 0.25 to 4 times, and loop. Esc closes it and the view is as it was.
  - Record saves one run as a WebM video.
- For agents: `play.kinds`, `play.start`, `play.stop`, `play.frame` (one frame as a PNG) and `play.frames` (every frame and, with ffmpeg, an MP4), and a play-build skill.

- Run for this version: the engine's tests, the type check, the window build, `./formblocks agents check`.
  - In headless Chrome with a model of 13 parts in 3 steps: three frames of each of the 15 kinds looked at; `play.frames` made a 3 second MP4 from 73 frames in 5.4 seconds; `play.start` from the engine opened the bar; Record downloaded a WebM.
  - The bar under 4x CPU: it kept its size while playing, changing kind, scrubbing and closing, with layout shift 0, no console errors, and no other button under it.
- Not run: Windows, macOS, the desktop app's save dialog for Record, a model of hundreds of parts.

## v0.17.0 · 2026-12-13

The seventeenth version makes building manuals.

Added

- Make Building Manual (Ctrl+Shift+M, or File in the menu): step by step building instructions for the submodel you are editing, with a cover, one picture per step with the earlier steps faded and that step's parts beside it, and a parts list.
  - 13 styles: Classic Booklet, Blueprint, Minimal, Playful, Technical Sheet, Night, Editorial, Retro Print, Widescreen, Pocket, Overview Sheet, High Contrast and Ink Saver. Choose one from a gallery, or make all 13 at once.
  - Every manual is a page that any browser shows and prints. With FormDesign installed it is also laid out as a FormDesign document you can edit, and a PDF.
  - Preferences, Building: the FormDesign folder.
- For agents: `manual.styles`, `manual.make`, `manual.install_templates` (the 13 styles in FormDesign's template gallery), and a building-manuals skill.

- Run for this version: the engine's tests, the type check, the window build, `./formblocks agents check`.
  - FormDesign's template check on all 13 styles: every one passes with no text too long for its frame.
  - In headless Chrome with a model of 4 steps and 7 parts: all 13 manuals made in 34 seconds, each as HTML, `.fdes` and PDF with the cover and every step picture placed; the PDFs and the HTML pages looked at.
  - The dialog under 4x CPU: it kept its size when a style was picked, made the Blueprint manual and closed, with layout shift 0 and no console errors.
- Not run: Windows, macOS, the desktop app, a model with submodels or more than 4 steps.

## v0.16.0 · 2026-12-13

The sixteenth version builds many parts at once.

Added

- Build Tools (Shift+B, the top bar, or Array, Stack and Chain in a part's right-click menu): a panel that shows every copy as a ghost before you build, the blocked ones in the warning colour, and builds them as one undo step.
  - Array repeats the selection in a row, a grid, or a ring round an axis.
  - Stack seats copies on each other's studs.
  - Chain joins copies one after another by a pair of the part's own connectors: staircases from studs, hinge chains from hinge halves, curled by Bend.
  - Wall lays a running or stacked bond wall of one brick.
  - Check counts the groups that hold together and selects the floating parts.
- For agents: `build.array`, `build.stack`, `build.chain`, `build.wall`, each with a `_fit` preview, `build.chain_pairs`, `model.connections`, `part.free_connectors` and `select.floating`, and a building-in-bulk skill.

- Run for this version: the engine's tests, the type check, the window build, `./formblocks agents check`.
  - In the engine with the 2026 library: a line of 4, a grid refused and then built leaving 2 blocked copies out, a stack of 3, a ring of 6, a staircase chain of 3, a 12 by 4 running bond wall of 10 bricks standing on the ground, and a brick in the air found floating.
  - In headless Chrome: every tab previewed, a ring built, the floating part selected from the Check tab, and Esc closing the panel; under 4x CPU the panel kept its width on every tab with layout shift 0.
- Not run: Windows, macOS, the desktop app.

## v0.15.0 · 2026-12-12

The fifteenth version closes issue 17: every tow ball socket in the library seats, and a ball in a friction socket turns only as far as the socket allows.

Added

- The tow ball sockets of the locking hinges `30396` and `51482`, the plate `3779` and both ends of the steering arm `6571` seat on a tow ball. Their sockets are clips and cages rather than cups, which is why 0.14.0's search missed them; each centre sits on the axis of the holes the part's lips or walls are drawn with.
- Ball socket limits: in a friction socket (the sockets of `14418`, `14419`, `14704` and the like) a ball swings 35 degrees either way while level, turns through the socket's slot to upright, and upright leans at most 5 degrees, as the library's socket notes give. A turn past that is refused with a sentence in the status bar. The join tool offers allowed ways first, with the ball level. Preferences, Building, Ball socket limits switches them off. `joint.ball_limits` and `part.ball_leans` for agents.

- Run for this version: the engine's tests, the type check, the window build, `./formblocks agents check`; in the engine, a 3731 joined to every tow ball socket (30396, 51482, both ends of 6571, 3779, 3183a, 3730, 3491, 3613), a 14419 in a 14418 swinging 30 degrees and refused at 40, in a 14704 raised 40 degrees refused a 30 degree swing, and the same turns allowed with the limits off; in headless Chrome, the four new sockets seen holding their balls, R on a ball refused with the sentence in the status bar, and the Preferences row.
- Not run: Windows, macOS, the desktop app.

## v0.14.0 · 2026-12-12

The fourteenth version answers the follow-up to issue 17: wider side panels, smooth shading, a duplicate that stays on the original until moved, and the turntables 0.13.0 left out.

Added

- Side panel widths: drag the inner edge of the parts palette or the right column to make it wider or narrower (200 to 800 pixels), or use Left and Right on a focused edge; a double-click puts it back. A wider parts palette shows more part pictures in a row (3 at the first width, 5 at 432 pixels). Kept as your setting and in place before the window first draws. Reset Panel Widths in Search Commands; `view.panel_widths` and `view.panel_widths_get` for agents.
- Smooth shading, on by default: curved surfaces (studs, round bricks, cones, arches, curved slopes) are shaded smoothly instead of showing their facets, while corners the parts mark with edge lines stay sharp. The Display panel's new Surfaces row, Smooth Shading in Search Commands, and `view.display` `smooth` switch it; the part pictures follow.
- Duplicate in Place (Ctrl+Shift+D, and the right-click menu): copies the selection exactly where it stands and selects the copies, ready to drag, nudge, type a place for, or join with the join tool (L). `part.duplicate` with no `delta` for agents.
- The dimpled and round 4 x 4 turntables seat and turn: bases `3404c` and `3404e`, tops `3404b` and `3404d` and their tops with a connector (`3404bc01`, `3404bc02`, `3404dc01`, `3404dc02`).

Changed

- With the overlap check on, a part that already overlaps another may move or turn so long as it cuts no deeper into it and into nothing new, so an in-place copy can be moved off its original; moving into any other part, or back onto the original once clear, is still refused.

Fixed

- The 0.13.0 notes named the dimpled and round turntable parts the wrong way round (`3404c` and `3404e` are the bases).

- Run for this version: the engine's tests, the type check, the window build, `./formblocks agents check`; the MCP server listing 137 tools with `cmd_view_panel_widths`, `cmd_view_panel_widths_get` and `view.display` `smooth`, answering them against the running window; in headless Chrome with the 2026 parts library: six curved and square parts with smooth shading on and off, Ctrl+Shift+D making a copy on its original, the copy moved 20 LDU while still on it, refused into another brick and refused back onto the original once clear, Duplicate in Place in the right-click menu, both panel edges dragged, kept over a reload, set by `view.panel_widths`, reset by a double-click, a width of 50 refused, the Brick category going from 3 to 5 pictures a row, and a reload with stored widths under 4x CPU and a slow network showing the stored width from the first frame with layout shift 0; in the engine, `3404bc01` on `3404c`, `3404dc01` on `3404e` and `3404b` on `3404e` seated on the turntable joint.
- Not run: Windows, macOS, the desktop app, and an agent's model changes through MCP against the running window, which need the person to allow them in the window.
- Not built: the tow ball sockets of 3779, 30396, 51482 and 6571 (searched: their shapes have no place a tow ball fits), and limits on how far a ball turns in its socket (the library gives two example positions, not the limit's shape).

## v0.13.0 · 2026-12-12

The thirteenth version answers issue 17: turning sits where the part stands, connectors can be joined by two clicks, and ball joints connect.

Added

- Join tool: press L, or its button in the top bar, and point at a part to see its connectors ringed, green when free, grey when taken. Click the one to move, and pointing at a matching connector on another part shows the part, see-through, where it would go (in the warning colour when the overlap check would refuse it); click and the part, or the selection holding it, turns as little as it must and moves so the two meet. One undo step. Esc picks again, and Esc once more ends the tool. It is in the right-click menu too. `part.join`, `part.join_fit` and `part.connector_at` do the same from the command line and for agents, with a new joining-parts skill.
- Show Connection Points (Shift+L, Search Commands, the right-click menu or the Building page of Preferences): ring the connectors of any part you point at, without the join tool. Kept as your setting.
- Ways round: while the join tool previews, Left and Right go through the ways the pair can join (a brick on a stud four ways, a hinge either end round, a ball 24 ways), the clear and least-turned way first.
- Placing joined: with the join tool on, pick a part in the palette and click connectors to place new copies straight onto them, Up and Down choosing which of its connectors joins; L while holding a part does the same. `part.place_joined` and `part.place_joined_fit` for the command line and agents.
- Turntables: the tops `3404`, `30658` and `3679` and the round plate `60474` seat on their bases (`3403`, `30516`, `3680`, `4508`, `61485`) and turn on them about the middle, measured from the library's assembled turntables.
- Engine commands for every new key and switch, so agents reach them as MCP tools: `grid.prev`, `angle.prev`, `view.connectors`, `view.connectors_toggle`, with the joining-parts, turning, placing, clips-and-hinges and window-keys skills brought up to date.
- Ball joints: joint-8 balls and sockets connect, so 14419, 14417, 14418, 14704, 3170, 22484, 63082 and 38 more parts join one another. A part hanging on a ball turns about the ball's centre on all three rings. A shadow library's sphere snaps map to the same joints.
- Tow ball sockets: the plates and arm drawn without the library's socket pieces, `3183a`, `3183b`, `3183c`, `3730`, `3491` and `3613`, seat on a tow ball such as `3731`, their socket centres measured by hand from each part's edge lines and surface.
- The pivot dot: a dot in the middle of the pivot dial. Drag it with the left or middle button to move the point a turn goes about, in steps of 10 LDU across and 4 up, or single LDU with Shift. With the pivot tool on, a middle click on a part sets the pivot there.
- The grid step and angle step in the status bar open a list to choose from. Shift+G and Shift+A go back one step; G and A still go forward.
- Arrow Keys Turn Parts is now a command in the command palette as well as the switch on the Keys page.

Changed

- The pivot of parts that stand on studs is over those studs, so the rings sit on a 1 x 1 brick with a clip and a turn about the up axis keeps it on its stud. R, T and Y turn about the same point.
- Ctrl+Shift with an arrow (Shift with an arrow when the arrows turn parts) turns by the angle step instead of a fixed 45 degrees: a quarter turn until you choose a finer step.
- Snapping squares up a part that is up to 12 degrees off square when it would not seat as held, keeping any turn about the up axis.
- The shadow library's folder field shows the folder in use.
- The manual, the README and the agents' turning and placing skills describe all of the above.

Fixed

- A part tipped on the ground no longer jumps while the dial turns it: the lift that keeps a turn above the ground was measured on the part upside down, up to its whole height at half a turn.
- A middle click in the viewport on Linux no longer pastes the selection clipboard and says there are no parts to paste.

- Run for this version: the engine's tests, the type check, the window build, `./formblocks agents check`; the window in headless Chrome with the 2026 parts library: the dial on a 1 x 1 brick with a clip, the pivot dot dragged with the middle button, a round brick turned on the dial, the step lists and their keys, a tipped brick joined onto a stud with the join tool and its preview, rings on hover, both right-click menus, two 14419s joined ball to socket with the dial on the ball, two 3005s placed in a row onto a 2 x 4 from the palette with a way chosen by arrow, a 3404 seated and turned on a 3403, the Preferences row, the MCP server listing every new command as a tool and answering its read and settings calls, no console error, layout shift 0 under 4x CPU and a slow network; in the engine, 14418 joined to 14419's ball, turned bricks seated on a 1 x 1 plate, squared seats at 5, 8 and 11 degrees and none at 20, and the turn lift from 0 to 180 degrees.
- Not run: Windows, macOS, the desktop app, a real shadow library (the sphere mapping was checked on a test file of our own), a real mouse's middle button outside headless Chrome, and an agent's changes through MCP against the running window, which need the person to allow them in the window.
- Not built: the other tow ball sockets drawn without the library's socket pieces (3779, 30396, 51482 and kin; a wrong centre would seat a ball in the wrong place, so each waits for its own measurement), limits on how far a ball turns in its socket, and the dimpled and round 4 x 4 turntable tops.

## v0.12.1 · 2026-12-11

Fixed

- On Windows, a Codex that is a plain batch file at a path with a space, on a drive without short names, opens in the agent dock again. Its tab instructions could not go on the command interpreter's line, so that tab now starts in its own folder in FormBlocks' data folder, where Codex reads them from `AGENTS.md` beside the driving and manual skill packs. Every other Codex start is unchanged.
- The shared agent dock is module 2.3.1: its Install buttons carry the base button class as well as the primary one.

## v0.12.0 · 2026-12-11

The twelfth version brings FormBlocks up to the Form family's suite release: a fifth agent program, safer starts on Windows, themes, interface size and a Linux menu entry.

Added

- Grok (xAI's `grok`, Grok Build) is the fifth agent program: a tab in the agent dock with its own `.mcp.json` and token, reported in the dock's status, and `./formblocks grok` outside the window.
- Install buttons: a program that is not on the computer gets an Install button in the dock (and Claude Code's note has one), which runs the maker's own installer in a dock tab where you see the command, then opens the program. The command palette has Install Claude Code, Codex, Cursor, Antigravity and Grok. Nothing is installed until you click.
- The shared agent dock 2.3.0: Grok, the Install buttons, and Claude Code as the tab the dock opens on.
- 26 themes in Preferences, Appearance, six of them light, among them FORM-DARK (the family's black theme) and AMOLED Black, now black on every surface; an accent colour (FormBlocks orange, Classic violet, six more or your own), with text on it turning black or white, whichever reads better. New people start on FORM-DARK with the orange accent. If you used FormBlocks before, you keep the dark theme and violet accent you had and can switch at any time.
- Interface size: 75, 90, 100, 110, 125 or 150%, or your own from 50 to 200%, in Preferences, Appearance, and Interface Zoom In, Interface Zoom Out and Actual Size in the View menu and the command palette. Ctrl with plus and minus stay with the model view's camera. The desktop app applies it as the window's own zoom before the first frame.
- Linux AppImage: FormBlocks adds itself to your applications menu with its icon the first time it starts; a notice says so with a Remove button, and Preferences, General has the switch that turns it off at any time.
- The start card opens with the FormBlocks mark, its name and "by nodemode.ai".

Changed

- The engine now listens on 8410, was 8330, and the window from source on 5410 and its preview on 5411, were 5330 and 5331, so FormBlocks and FormCite can run at the same time. Agent setups need nothing: the `formblocks` server they name is `./formblocks mcp`, which finds the engine itself.
- The family finder is 1.2.0 (it was 1.0.1). On Windows a program that is a `.cmd` or `.bat` file is no longer handed to the command interpreter unchecked: an npm, pnpm or bun shim starts its own script or program, any other batch file goes through the interpreter only with words it cannot change, and spaced paths fall back to their short names.
- Claude Code's connection settings are passed as a private file (readable by you alone) instead of inline text, in the dock, in Chat and from `./formblocks claude`; on Windows the tab's instructions go into such a file too when the command interpreter would refuse them, and a first message it would refuse is typed into the tab once Claude Code is ready. Messages typed into a tab arrive as one paste, so a message with line breaks is sent once. Chat already sends your messages on standard input.
- A shell tab on Windows starts your shell (COMSPEC, else PowerShell) in its folder with no words for cmd.exe to read.
- The README carries the family's Live status badge and says FormBlocks is built and released for macOS, Windows and Linux.

Fixed

- The Windows installer stops a running `formblocks-engine.exe` before it replaces or removes files, so an install no longer stops with a file in use.
- Linux AppImage no longer crashes at start on Wayland desktops; it uses the system's Wayland libraries when present; FORMBLOCKS_BUNDLED_WAYLAND=1 keeps the AppImage's own copies; deb, rpm and Flatpak are not affected.
- The harness pack and the dock audit named four programs and launch helpers that are gone.

- Run for this version: the engine's self-check, its tests (also with short Windows names stood in), the type check, the window build, `./formblocks agents check`, `cargo check` of the shell, the shell syntax and long dash checks; a Grok stand-in's tab with its `.mcp.json` (0600) written and emptied again; the real Claude Code 2.1.345 started from Chat and from a dock tab with the settings file; the Windows routes taken on Linux with a plain `claude.cmd` in a folder with a space; the window in Chrome at 75, 100 and 150% and with FORM-DARK, AMOLED Black, Paper and Light.
- Not run: Windows, macOS, a real Wayland desktop, the AppImage menu entry in a real desktop session, the real installers of the five programs, signed builds.

## v0.11.0 · 2026-12-08

The eleventh version takes models out of FormBlocks: to other 3D programs, to printers and to FormShot. It is the release that brings 0.9.0 and 0.10.0 with it.

- Export Model (Ctrl+E, `model.export`): GLB with submodels as groups, one material per LDraw colour (transparency and finish kept), saved views and step cameras as cameras, and lights, at real size in metres; OBJ with its MTL; STL in millimetres with Z up for printing. Hidden parts are left out.
- Lights kept with the model: point, spot and sun, with a place, a target, a colour and a strength (`lights.add`, `lights.set`, `lights.remove`, `lights.list`), written as `0 !FORMBLOCKS LIGHT` lines.
- Saved views and lights are now written into `.ldr` and `.mpd` files as well as `.fblk`, for other programs that read them.
- Send to FormShot (Ctrl+Shift+E, `formshot.send`): exports the model into the Form apps' GoF hand-off folder, writes its entry for FormShot beside other apps' entries, and starts FormShot with it. Keep FormShot in Sync sends every change a moment later until turned off; `formshot.status` says where things are.
- Run for this version: the 108-part test cottage exported to GLB, OBJ and STL; the GLB read by another glTF reader at true size (12.8 cm across) with its two cameras and two lights, drawn from its saved camera; views and lights through an `.ldr` and back; Send to FormShot into a GoF folder that already held another app's entry, which was kept; Keep in Sync re-sending once after a run of changes and stopping when off; Export and Send from the window under a 4x slower processor and a slow network, layout shift 0; the engine's self-check, the type check, the window build and `./formblocks agents check`.
- Not run: a real FormShot (not installed here), the official parts library, the real shadow library, Windows, macOS, a desktop build.

## v0.10.0 · 2026-12-08

The tenth version is about building with an agent: agreeing what to build, gathering the parts, and a booklet a builder can follow.

- A building plan kept in the model: what it is and for whom, its size, colours, sections, sub-assemblies and step outline, and whether you agreed to it. Shown on the Info tab under Plan; agents use `plan.get`, `plan.set` and `plan.clear`, and must ask you before marking it agreed. Kept in `.fblk` files.
- A parts bin: the parts and colours gathered for the model, with counts. The parts palette's new This build tab lists only those parts. `bin.list` says how many of each are gathered, used and left, and which are short; `bin.add`, `bin.remove`, `bin.fill` and `bin.clear` change it. Kept in `.fblk` files.
- Booklets (the `formblocks-manual` pack): landscape pages with steps side by side (`--portrait` for the old layout), every step in full colour, earlier parts that hide a join drawn see-through (`step.covering`), each step drawn from its own camera with turn callouts worked out from the camera changes, sub-assemblies drawn alone in the open model, pictures cropped to the model, a page of parts to gather, and the plan's goal on the cover. Two new sub-skills: a planning session and the parts bin.
- Show Submodel Alone now shows one use of the submodel, and pictures of it fill the frame.
- An optional shadow library of connection data. Nothing is read until you fetch it, with the consent shown, or choose a folder of yours, both in Preferences, Library and agents. When it is in use, a part it covers gains the pins, pin holes, axles, axle holes, bars and clips it describes; other parts connect as before. It is a third party's work: it may lag behind the parts library, may or may not be maintained, and a change on its side may break or change how parts connect, which is on them, not FormBlocks. Agents can read `shadow.status` but cannot fetch, choose or remove it.
- Run for this version: the window in headless Chrome under a 4x slower processor and a slow network, a 108-part test cottage built from new certified test parts, solid from six sides, together with test parts for every BFC case (mirrored subfile, INVERTNEXT, uncertified mixed winding, no BFC line); the cottage's 13-page booklet collected and composed; the This build tab, the Info plan and the shadow library rows, layout shift 0; plan and bin `.fblk` round trip; `step.covering` from the corner and from below; the shadow library from test files of our own (pin holes, bar, clip, axle by include, clear), off and on, an agent's fetch refused; the engine's self-check, the type check, the window build and `./formblocks agents check`.
- Not run: the official parts library, the real shadow library (its address and licence on the card were not fetched or checked here), Windows, macOS, a desktop build, a real graphics card.

## v0.9.0 · 2026-12-08

The ninth version is about how the viewport draws and where each step is seen from.

- Display: a panel (the half-filled circle above the view menu button, or D) sets the style (shaded with edges, shaded, flat like printed instructions, wireframe with each part's edges in its own colour, or see-through), the background (the theme's, white, a solid colour or a gradient), how the selection is shown (tinted, outlined or not at all), the lighting (studio, bright, dramatic) and the ground grid and axes. W, X and E switch wireframe, see-through and the edge lines. The choice is yours, kept between starts, the same for every model, and agents read and change it with `view.display`.
- Step cameras: Shift+C keeps the camera for the step shown; showing that step again, in the window or by an agent, moves the view there. Saved in `.fblk`, `.ldr` and `.mpd` as a `0 !FORMBLOCKS STEPCAMERA` line beside the step's name, and `step.camera_set` and `step.camera_clear` for agents.
- Show Submodel Alone: Shift+O while editing a submodel hides the rest of the model.
- Pictures take `alone`, `see` (parts drawn see-through, for instruction booklets) and `view: "step"` (each step from its own camera).
- Run for this version: the window in headless Chrome under a 4x slower processor and a slow network on a test library made for the walk, every style, highlight, background and option, step cameras through the window and through agents' commands, the pictures, layout shift 0; the engine's self-check, the type check, the window build and `./formblocks agents check`.
- Not run: the official parts library, Windows, macOS, a desktop build, a real graphics card.

## v0.8.0 · 2026-12-08

The eighth version answers the first round of feedback from people building with FormBlocks: a second start on Windows no longer refuses, the start card's New model button works, the arrow keys can turn parts, the move handles move in planes and turn, the viewport gains a view cube and four layouts, parts held against a side face seat on side studs, and a new skill pack makes real building instruction booklets.

- Windows: the second start of FormBlocks refused with "already running" until `engine.lock` was deleted by hand. The one-engine lock is now a lock the system holds for as long as the engine runs, so it ends with the process however the process ends; a leftover file never blocks a start.
- Start card: New model did nothing visible, because the card shows for an empty model and New made the same empty model again. It now puts the card away and puts the cursor in the parts search.
- Arrow keys: Ctrl (Cmd) with Left or Right turns the selection or the held part a quarter turn about the up axis, with Up or Down tips it a quarter turn away from you or towards you, and Ctrl+Shift with an arrow does the same by 45 degrees. "Arrow keys turn parts" on the Keys page of Preferences gives the plain arrows to turning (Shift for 45 degrees) and moves the nudges to Ctrl and Ctrl+Shift; it writes ordinary keys, so each can still be changed alone.
- Move handles: M now shows three squares between the arrows, for moving the selection in the planes X and up, Z and up, and X and Z, each axis in its own grid step, and the pivot dial's three rings for turning about X, Y and Z.
- View cube: a small cube at the top right of the view turns with the camera; clicking the middle of a face looks straight at it, an edge along it, a corner at it.
- Layouts: Single View (Alt+7), Quad View (Alt+8), Split Horizontal (Alt+9) and Split Vertical, from four buttons beside the view menu and from the view menu. The extra views are drawn flat from Top, Front and Right; clicking one makes it the view worked in, with its own cube. The layout is kept for the next start.
- Snapping on side faces: a part held against a side face is now held by its own stud or anti-stud that faces that face, so a plate turned onto its side seats on a brick's side stud wherever the pointer is on the face, where before it seated only when its bottom centre happened to land near the stud. Derived from each part's own shape, as every connection in FormBlocks is.
- Instruction booklets: the new `formblocks-manual` skill pack lets an agent make a printable booklet from a model's steps: a parts box for each step with counts, part numbers, colour names and part pictures, sub-assemblies built in callouts marked with how many to build, rotate callouts, a bill of materials whose counts the steps must add up to, and pages as HTML and PDF on A4 or Letter. It also walks a person through the steps while they build, and can rebuild the model from the booklet alone to prove it. The agent dock gives the pack to its tabs beside the driving pack.
- Run for this version: the window in headless Chrome at 1440 by 900 under a 4x slower processor and a slow network, on a small test library of boxes made for the walk (no parts library was fetched): the start card, every arrow turn and the preset with the parts' turns read from the engine, a drag of a plane square, the cube's front face, all four layouts and switching the view worked in, with layout shift 0 from these changes and no console error; side-face seating through `part.fit` against the engine before and after the change; the lock with a hard-killed engine; the manual pack end to end on a model of three steps and a sub-assembly used twice (5 pages on A4 and on Letter, one question in the window); `./formblocks doctor`, the type check, the window build, the engine's self-check, `./formblocks agents check` and the skill format gate.
- Not run for this version: Windows (the lock's Windows branch was read, not run), macOS, a desktop build, the official parts library, a real graphics card, and any agent program signed in.
- Known: the extra views of a layout cannot be switched to perspective until clicked; a submodel cannot be drawn by itself in the window, so the manual pack draws sub-assemblies in a scratch model saved in the booklet's folder; adding a submodel moves the model tree's submodel list by a fraction of a pixel (seen as a layout shift of 0.0004, older than this version); cameras and lights kept in the model file and photoreal rendering wait on the owner's decision.

## v0.7.0 · 2026-11-28

FormBlocks is an open brick building app for Linux, macOS and Windows. You find parts in the open LDraw parts library (fetched only after you agree), place them in a 3D view where they snap onto studs, clips, bars, hinges, pins and axles, colour them, build in steps, count what the model needs and save LDraw files and pictures. The window, a command line and an MCP server all run the same commands, so an agent program can build beside you. The seventh version is the one submitted to formanything-registry. It adds a hide tool, a right-click menu in the viewport, a View menu with saved views, a row of tool buttons and keys you can change, and it tightens how files open and how the desktop app starts.

- Hide tool: press K, then click parts or drag a box to hide what it touches; a sign at the top of the viewport says the tool is on and Esc stops it. Show All counts every hidden part in the model, in every submodel. Hidden parts are still counted in the parts list, are kept in a `.fblk` project and are left out of `.ldr` and `.mpd` files.
- Right-click menu: a right click in the viewport opens the actions for the part under the pointer, for the selection, or for empty space (copy, cut, paste here, duplicate, delete, hide, hide others, select attached, select same part and colour, take its colour, details). The menu key and Shift+F10 open the same menu. A right drag still moves the view and opens no menu.
- View menu and saved views: a button at the viewport's bottom right holds the corner and six preset views, fit, perspective or orthographic, and the snap, overlap and fade switches. Save This View names the present camera; saved views can be gone to, renamed, reordered and deleted, and a `.fblk` project keeps them. A model comes back with the camera it was saved with, and a reload keeps the camera. A project saved by 0.6.0 opens and saves unchanged.
- Tool buttons: a quiet row in the top bar for the stamp, brush, sampler, move handles, pivot tool, hide tool and the next pick mode, each shown pressed while it is on. Below 1152 pixels of width the row folds into one Tools button.
- Changing keys: the Keys page of Preferences changes a command's key, asks Swap or Cancel when the key is in use, refuses a key it cannot use with a sentence, and has a reset for each key and for all. Tooltips and menus show the key now in use.
- Mac keys: on a Mac, Command stands where Ctrl does and the labels use the Mac's words and order. The other system's modifier runs nothing: before, Control+S on a Mac and Super+S elsewhere switched the snap.
- Details: type a turn in degrees about X, Y or Z and choose a colour from a list, each one undo step. A selection whose parts turn differently reads "Several turns". The row keeps one height, so nothing moves.
- Recent: a button, or P, pins a part to the top of Recent; pins are kept in the settings.
- The angle readout and the status bar say whether a part turns on a pin, an axle, a bar or a hinge; they said "the hinge" for all four.
- The Parts tab, its copy, the saved CSV, the command line and `model.info` follow one order made by the engine, with colours by name. Before, a saved list grouped colours by number while the table sorted them by name.
- Files: a file over 64 MB is refused at once; a model of more than 25,000 part lines asks Open Anyway or Cancel before it is read; every saved model has a title line; opening reports a submodel that uses itself, a file in code page 1252 and the first thing the file left open; each refusal says what to do next. A failed Save offers Save As, and a settings file that cannot be read is said so. A path typed straight after Ctrl+O is no longer lost.
- Keyboard: Enter and Space on a focused button press that button and nothing else. The status bar's cells show their whole text as a tooltip when cut short.
- Desktop: the installers carry the licence texts of what they ship; the engine refuses to listen on any address but this computer's and says why; the desktop app keeps its port from one start to the next, so the dock's first-run guide and what the window remembers survive a restart.
- Agents: `camera.get`, `camera.set`, `camera.view`, `camera.fit`, `camera.orbit`, `camera.pan`, `camera.zoom` and `camera.projection` move the view and never ask; `views.save`, `views.list`, `views.goto`, `views.rename`, `views.move` and `views.delete` keep named views; `part.hidden` lists hidden parts; `keys.list`, `keys.set` and `keys.reset` read and change keys; `picture.save` and `picture.steps` can draw from a saved view; `model.open` takes `large` for a very large file. The specification now states one rule for when an outside agent's call waits for the person: a change to the model or to a file asks, a change to a setting or to the view does not. The driving pack gains pages for the camera and views and for the window's keys.
- Run for this version: the engine and the built window with the official library's sample car (61 placements, 26 different parts, 7 colours, 8 steps, 0 overlaps) in headless Chrome at 1440 by 900 and 1024 by 700, both themes, under a 4x slower processor and a slow network, by pointer and keyboard, with every feature above and no layout shift without input; the Keys page with a Mac told to the browser and without; every new command through the command line and the camera and view commands through the MCP server, with an outside agent's hide waiting for the person; round trips of the library's models and of fifteen awkward files; the engine's routes probed with no key, a wrong key and a dock tab's token.
- Also run for this version: `./formblocks doctor`, the type check, the window build, `./formblocks agents check`, the engine freeze with its self-check, the Form App Contract checker (0 MUST failed) and the registry's eight checks on a clean clone of the branch before the version moved, all passing; the Linux desktop build as formcompiler runs it (a deb, an rpm and an AppImage, unsigned), started under a virtual display with the sample car drawn, a brick placed by clicks and a shell tab in the dock; Claude Code, Codex, Cursor and Antigravity as real programs, none signed in, each found and started from the dock with a token that opens `/mcp` and nothing else.
- Not run for this version: a signed-in agent turn in any program, any `.bat` script, Windows, macOS (the Command and Option keys were checked only by telling a browser on Linux that it is a Mac), the workflow on GitHub, and a frame time on a real graphics card.
- Known: what counts as an overlap is still the owner's decision, and the check cannot tell a part pushed in by exactly 1 LDU from one that sits there by design; Save As keeps `untitled.ldr` as the name inside a model that was never renamed; the model tree's rows show no pictures of their parts (too slow on the renderer it was measured on); `model.insert` does not ask before a very large file as Open does; on a Mac the Delete key is labelled Forward Delete; ball joints, gears, flexible parts and limits on how far a hinge or a beam turns are not built; Preferences has no setting for strict seating, edge lines or the ground; a picture still cannot be drawn with no window open.

## v0.6.0 · 2026-11-27

The sixth version adds pins and axles as joins, lets plates with a clip, a handle or a hinge finger sit on studs, brings the clipboard and more editing tools, and makes the panels fit short windows. The repository is private until 13 December 2026.

- Pins and axles: a pin seats in a pin hole and an axle slides through axle holes in grid steps, found from each part's own shape; 2,458 parts of the official library gain such a join. A part held on one pin or one axle turns about it with the pivot tool. A seated pin counts as fitted in the overlap check.
- Plates with a side piece sit on studs: a plate that carries a clip, a handle or a hinge finger now seats on studs from above with its side piece over the edge, and takes a plate on its own studs. 1,095 parts gain the hollows that make this work; no part lost one. Worked examples 5 to 8 of the connection specification are recomputed on purpose; examples 1 to 4 and every brick-on-brick number are unchanged.
- A clip keeps its own body clear: a clip seats on a bar only when it is held with its body pointing away from the bar's part. Held the wrong way it is not offered the bar; turn it and it seats. Snapping still never turns a part.
- Copy, cut and paste (Ctrl+C, Ctrl+X, Ctrl+V): pasted parts are held on the pointer and seat by the snap. Also new: a stamp (C) and a brush (B) that place the held part again by click or by stroke, a sampler (I) that takes a part and colour from the model, move handles (M), an orthographic view (P), Select Attached, Select Same Part and Colour, and an Add option on the select-by-kind commands. A part dragged from the palette is placed where it is dropped.
- Typing an angle: with the pivot tool on, type degrees and press Enter to turn by exactly that.
- With the overlap check on, a nudge or a typed position can no longer push a part into another. Pressing a status-bar switch twice quickly now always counts twice, and Ctrl+Z during a drag cancels the drag instead of undoing an earlier change.
- The right column on short windows: the colour palette shows whole rows of swatches, Details is never cut through a row, and the tab in use keeps at least four rows; all three sections fit at 1024 by 700. Recent, used and starred colours share one row, and S or a right click stars a colour.
- Model tree and steps: a row menu (right click, the menu key or Shift+F10) packs parts into a submodel, renames, makes independent, unpacks, hides and deletes; Ctrl+G and Ctrl+Shift+G pack and unpack. Parts and steps can be dragged to another place or moved with Alt+Up and Alt+Down; F2 renames a step.
- The Info tab says, quietly, when the model inside a file has a different name from the file. Nothing is renamed for you.
- Preferences has a Building page with the angle step and how much earlier steps fade. A parts list sorted by colour is saved grouped by colour.
- Keyboard: Ctrl+A, Ctrl+C, Ctrl+X and the other editing keys stay with a text field while you type in it. Lists, the palette grids and groups of choices are one Tab stop each and move with the arrow keys, and every control shows where the focus is.
- Without WebGL 2 the viewport says so in a sentence instead of staying blank.
- The desktop app: every start-up failure now ends in a sentence you can act on (the engine missing, a data folder that cannot be written, a second copy already open, an engine that does not answer); before, a missing engine left no window at all. The Linux build makes a deb, an rpm and an AppImage.
- Agents: `clipboard.copy`, `clipboard.cut`, `clipboard.paste`, `select.attached`, `select.by_part_colour`, `step.reorder`, `step.move_to_new`, `colours.favourite`, and the switches `snap.toggle`, `overlap.toggle`, `overlap.nested_toggle`, `grid.next` and `angle.next`. `part.connectors` lists pins, axles and their holes. Two new sub-skills in the driving pack: the clipboard, and pins and axles. The manual has a new chapter, "A first model".
- Run for this version: `./formblocks doctor`, the type check, the window build, the engine freeze with its self-check, `./formblocks agents check`, the Form App Contract checker (0 MUST, 0 SHOULD, 83 clauses checked) and the registry's eight checks, all passing; the Linux desktop build as formcompiler runs it (deb, rpm, AppImage, unsigned), each started under a virtual display with the sample car drawn and a brick placed; headless Chrome walks with real pointer and key events (a clip plate on a handle the right way and the wrong way, a pin in a beam, a second beam turned a typed 180 degrees about the pin, an axle through both, copy and paste, the brush, steps dragged, a submodel packed and entered, save and reopen) with layout shift 0 on a hard reload and without recent input under a 4x slower processor and a slow network. Claude Code 2.1.332 was a real program, not signed in.
- Not run for this version: a signed-in agent turn, any `.bat` script, Windows, macOS, a desktop build after the last window fixes, the workflow on GitHub, and a frame time on a real graphics card.
- Known: what counts as an overlap is still the owner's decision, and the check still cannot tell a part pushed in by exactly 1 LDU from one that sits there by design; a hide tool, a right-click menu in the viewport, saved camera views and changing a key are not built; a saved parts list groups colours by number while the table sorts them by name; a picture still cannot be drawn with no window open.

## v0.5.0 · 2026-11-27

The fifth version turns parts with the pointer, adds clips, bars and hinges as joins, makes the overlap check quiet on real models, gives the right column room and a model information tab, and was built and started as a desktop app for the first time, on Linux. The repository is private until 13 December 2026.

- Turning with the pointer: press J for the pivot tool and three rings appear about the selection; drag a ring to turn it, in steps of the angle setting, or hold Shift for whole degrees. The turn is previewed in place, sent on release, and is one undo step; Esc puts everything back. The angle step is 90, 45, 22.5, 15, 5 or 1 degree, shown in the status bar beside the grid step, and A moves to the next. Alt+R, Alt+T and Alt+Y turn by the step, with Shift the other way. A turn that would end below the ground is lifted onto it, and with the overlap check on a turn into another part is refused. With the pivot tool on, a click on a part sets the pivot there. Four quarter turns leave a saved file byte for byte as it was.
- Clips, bars and hinges: a clip grips a bar and can sit anywhere along its free length in grid steps, and two hinge halves seat when their axes meet. Both are found from each part's own shape; 1,795 parts of the official library gain such a join. A part joined by a hinge turns about the hinge when you turn it. Snapping still never turns a part, so a hinge half must be the right way up before it seats.
- The overlap check judges real shapes: two parts overlap when their solids share a region thicker than 1 LDU, studs included, so the library's sample car now reports 0 overlaps where 0.4.0 reported 20. A part that sits in another's hollow without cutting into it is counted apart as nested and listed only when asked, with a Nested switch in the status bar and a row in Preferences; a pair joined by a clip or a hinge counts as fitted unless the shapes really cut into each other. Overlapping parts are drawn in the warning colour while the check is on. This rule is a proposed default: what counts as an overlap is the owner's decision.
- The right column: the colour palette, the tabs and Details are three sections with dividers you can drag, each folding to its header, and the sizes are remembered. The tab you work in takes the room left over; at 1440 by 900 the Parts tab shows about six rows where it showed three. Reset Right Column in the command palette puts the sizes back.
- An Info tab, the fourth tab of the right column: the model's name, description, author and licence, each editable and one undo step, and counts of placements, different parts, colours, submodels and steps, the model's size, the file and the library update it was saved with, parts the library lacks, and overlaps. `model.info` returns the same.
- T, Y and the arrow keys follow the screen's axes, as the specification says. After choosing a part from the search field with Enter, R, T, Y and Esc reach the held part. Save As to `.fblk` shows the library update it was saved with at once.
- Windows: a first message to Claude Code, Codex, Cursor or Antigravity, from the launcher or a dock tab, no longer passes through the command interpreter, and the server an agent program starts is the engine's own Python instead of the `.bat` launcher. None of this could be run here: this version was built on Linux and no `.bat` script was run.
- The desktop build ran for the first time, on Linux: `./formblocks desktop build` made a deb and an AppImage, unsigned; the app started with its engine, drew the viewport and the sample car, and stopped with nothing left running. What the first build turned up is fixed: the engine's self-check imports every module and names its data files, the frozen engine carries the clip and hinge data, the Linux package no longer carries numpy's libraries twice, the package has its own description and category, the Tauri packages match the crates (`@tauri-apps/api` and `@tauri-apps/cli` 2.12.5), and `./formblocks doctor` lists what a Linux desktop build needs.
- Agents: `part.rotate` takes an angle and an axis, `part.pivot` and `angle.step` are new, `part.connectors` filters by kind, `overlap.check` lists nested pairs when asked and `overlap.nested` sets the default. Three new sub-skills in the driving pack: turning parts, clips and hinges, model information. The manual, the wiki, the README and both packs are brought up to this version through the skill creator's gates, and `assets/screenshot.png` is a new picture of this version's window.
- Run for this version: `./formblocks doctor`, the type check, the window build, the engine's self-check from source and frozen, `./formblocks agents check`, the Form App Contract checker (0 MUST, 0 SHOULD, 83 clauses checked) and the registry's eight checks, all passing; the Linux desktop build and a start of the built app under a virtual display; headless Chrome walks with real pointer events (a brick turned by each step about each axis, a clip plate seated on a bar, a hinge half folded with the pivot dial, a brick turned 45 degrees into another and reported, the right column dragged and folded, the Info tab edited, saved and reopened) with layout shift 0 on a hard reload and without recent input under a 4x slower processor and a slow network. Claude Code 2.1.332, Codex 0.172.0, Cursor 2026.11.22 and Antigravity 1.5.18 were all real programs this time, none signed in; stand-in scripts were used only to record exactly what a program was given.
- Not run for this version: a signed-in agent turn in any program, any `.bat` script, Windows, macOS, an rpm, a desktop build after the last change to the Tauri packages, the workflow on GitHub, and a frame time on a real graphics card.
- Known: a plate that carries a clip, a handle or a hinge finger does not seat on studs from above, because its side piece widens its footprint; with the overlap check off a clip plate can seat on a bar with its plate inside another part; a new model saved under a file name keeps `untitled.ldr` as its model name until you change it on the Info tab; at 1280 by 720 the palette's solid colours sit below the fold until scrolled; typing an angle on the pivot dial is not built; a picture still cannot be drawn with no window open.

## v0.4.0 · 2026-11-26

The fourth version makes the mouse enough to build with, adds the parts list and pictures, and proves the agent dock for Claude Code, Codex, Cursor and Antigravity. The repository is private until 13 December 2026.

- Moving parts with the pointer: press on a placed part and drag to move it, or the whole selection, through the same snapping as placing, with a ghost while you drag and the originals faded. A drop is one undo step and Esc puts everything back. Alt copies, Ctrl drags without snapping, a press of a few pixels is still a click. Shift adds to the selection and Ctrl toggles; a drag on empty space draws a selection box.
- Placing across a gap: a part held over an open space now rests on whatever is under its whole footprint, so a plate laid across the tops of four walls lands on their studs instead of dropping to the floor.
- The Parts tab in the right column: one row per part and colour with its picture, LDraw number, description, colour and count, a total, sorting, a filter, and a choice of the whole model, this submodel, up to the step shown or this step only. A row selects its parts. Save writes a CSV with LDraw part and colour numbers and names that a spreadsheet opens directly; `model.info`, the command line and the window all write the same file. A part that has moved in the library counts under its new number, and a part the library lacks is listed and marked.
- Save Picture, from the File menu or Ctrl+Shift+P: the view's own size, 2x, 4x or a typed size, the scene's background, white or transparent, the grid and axes on or off, the step shown or the whole model, and one picture per step into a folder. The picture is drawn off screen at the size asked for. Agents have `picture.save` and `picture.steps`; both need the window open and say so when it is not.
- Steps: walking a model dims the earlier steps so the current one reads, with a switch for plain; `step.goto` also takes first, previous, next and last. Shift+F fits the selection. A part with no mesh is drawn as a marked box.
- The agent dock for four programs, at the bottom or the right. Each program has a button and a row under More agents that says whether it is on this computer and how to install it. A tab hands its program FormBlocks' address and a token of its own by environment or a file only you can read, never on a command line; the token stops working when the tab closes, and a shell tab gets none. An Outside agents tab lists what agents outside the dock asked for, and a settings dialog holds the standing answer. `./formblocks claude|codex|cursor|antigravity` starts each program outside the window with FormBlocks registered, and `./formblocks agents status` says per program what is found. `docs/AGENT_DOCK.md` records what was proven for each program and how.
- Asking you: a question from an agent now shows the command and the path it would write, bad arguments are refused before anything is asked, and with no window open a gated command is refused at once instead of waiting two minutes. A picture or a CSV written outside the model's folder asks first.
- Faster and steadier: edge drawing went from 141 to 31 ms a frame on this machine's software renderer, hovering no longer allocates per part, lists of 2,000 rows scroll one frame per wheel step, the model tree's top row is no longer cut off, black parts keep their colour in thumbnails, entering a submodel works from the tree and by double-click, and the engine no longer restarts on every source edit unless reload is asked for.
- The overlap check no longer flags the empty space over a slope's face.
- Documents: `docs/MANUAL.md` written from the running window, a wiki under `.docs/wiki/`, `assets/screenshot.png`, and both skill packs brought up to this version through the skill creator's gates (`formblocks-driving` 18 sub-skills, `formblocks-harness` 14).
- Run for this version: `./formblocks doctor`, the type check, the window build, the engine's self-check, `./formblocks agents check`, the Form App Contract checker (0 MUST, 0 SHOULD) and the registry's eight checks, all passing; headless Chrome walks with real pointer events (a house built with the mouse only, a brick dragged, three box-selected and moved, each undone, the Parts tab sorted and saved, a picture saved and read back, the dock at both sides) with layout shift 0 under a 4x slower processor and a slow network. Claude Code 2.1.332 and Codex 0.172.0 were the real programs, neither signed in; Cursor and Antigravity were stand-in scripts that recorded what they were given.
- Not run for this version: a signed-in agent turn in any program, the real Cursor and Antigravity, any `.bat` script, macOS, Windows, a desktop build, the workflow on GitHub, and a frame time on a real graphics card.
- Known: the overlap check still reports 20 pairs in the library's sample car, mostly hollow parts that sit inside one another by design (rims in tyres, pins, hinges); a picture cannot be drawn with no window open; the library's own sample set has only two models, so larger files were checked with models written for the purpose; in a narrow right-hand dock the dock's tabs are crowded, which is the shared dock module's to fix.

## v0.3.0 · 2026-11-26

The third version is the window: a 3D view of the model, the parts and colour palettes, and the panels around them, so a model can now be built with the mouse and the keyboard as well as from the command line and by agents. The app has its icons, drawn by the owner. The repository is private until 13 December 2026.

- The first start: with no parts library the viewport shows the library card, where you type the folder of a library you already have or fetch the official one after reading its address, size, licence and authors; nothing is downloaded until you press Fetch. Once a library is in use the palettes fill and a start card offers a new model, open and your recent files.
- The 3D view (`frontend/src/view/`): the model drawn from the engine's meshes, one batch per part and colour, with edge and optional lines, a ground grid of studs, orbit, pan and zoom with the mouse or a trackpad, seven preset views and fit, picking and box selection, earlier steps faded and later ones hidden, and the parts outside a submodel you are editing dimmed.
- The parts palette: search on every keystroke with part 3001 first for "brick 2 x 4", categories in your own order with stars, Favourites, Recent (the parts you placed) and Hidden, three thumbnail sizes drawn once, printed parts on a switch, and a details line for the part you point at. The colour palette: the current colour, recent and favourite colours, every colour of the library by finish with a hue row and a name search; the current and recent colours are kept by the engine.
- Placing: click a part, and a half-transparent ghost follows the pointer and seats on studs as the engine works it out, with small marks on the studs it would join; R, T and Y turn it, a click or Space drops it, another copy waits until Esc. Placed parts are selected, recoloured from the palette, nudged with the arrows, turned, hidden and shown, copied one grid step aside with Ctrl+D, deleted, undone and redone.
- Around the view: the step strip with a chip per step and New Step, the Model and Steps tabs (the tree in step order with its submodels, and each step's parts), the details panel with typed positions, the status bar with the selection, the step, the ghost's place in LDU and the Snap, grid and Overlap switches, a menu and command palette listing every command with its key, preferences, the About box with the library's attribution, and the right column's panels resized by dragging. Files: new, open, save and save as `.fblk`, `.ldr` or `.mpd`, asking before unsaved changes are lost.
- The engine for the window: `POST /api/place/preview`, `/drag` and `/pick` (reads that need the window key and never change the model), `part.place_at_ray`, `part.move_at_ray`, `part.duplicate_at_ray` and `part.pick`, picking on real triangles, the model tree, model information and the parts list as CSV (`model.info`, `model.set_info`, `parts.list`, `parts.list_save`, `cli parts list`), `snap.set`, `grid.step`, `overlap.set`, `colours.used` and `colours.current`, each placement's matrix in the view's axes, an empty search in a list answering that list, and the settings, selection and step announced on the live channel. A dragged selection now seats by its lowest part and never ends below the ground. The frozen engine carries the data files it reads.
- The specification was brought in line with what was built, one decision each: pointer rays in the view's +Y-up axes, `parts.list` and `parts.list_save` kept as named, the hue families of `colours.list`, outside agents asked before each change unless always allowed, `part.connectors` in place of a `cli connectors` command, no toolbar row, Ctrl+D one grid step aside until the window drags, quarter turns only with the fine angle later, the parts palette without a colour, and the drag rule above.
- Not in this version: dragging placed parts with the pointer (the engine answers it, the window does not use it yet), the stamp, pivot, brush and sampler tools, turns finer than a quarter turn, the "used in this model" colour row, the model information panel and the parts list in the window, a picture of the view, the sizes of the side columns by dragging, and keys you can change.
- Run for this version, on Linux with the official 2026-10 library unpacked by hand: `./formblocks doctor`; the engine on 8346 and the window on 5346 in headless Chrome; the first start without a library, then the library chosen on its card; a house of 25 parts built with the pointer (three courses of 2 by 4 and 2 by 2 bricks with overlapping joints and a door, a 6 by 8 plate and a roof of slopes), recoloured, four steps walked, saved as `.fblk`, a new model, the file reopened with the same 25 parts and 4 steps, and the sample car opened, each looked at from two or three views; layout shift recorded at 0 with the CPU slowed 4 times and a slow network over a hard reload and every interaction; a freeze of the engine with its self-check; the MCP smoke script; `agents sync` and `agents check`; the skill gate on both packs (no failure and no warning); the Form App Contract check (0 MUST failures); and the registry's eight checks.
- Not run: a desktop build (the desktop toolkit is missing here, and no Tauri build ran), anything on a graphics card (frame times seen here are a software renderer's), the real download of the library (only the person may consent to it), any `.bat` script, anything on macOS or Windows, and the check workflow.

## v0.2.0 · 2026-11-26

The second version is the engine: the parts library, part meshes, connections and snapping, and a model you can build, change, undo and save, from the command line and from agents over MCP. The window is still the starter's shell. The repository is private until 13 December 2026.

- The scaffold from FormAnything's template, committed as it came out and then made FormBlocks': ports 5330, 5331 and 8330, the identifier `ai.nodemode.formblocks`, the launcher, the setup scripts and their twins, the desktop shell's configuration, the agent dock, the agents kit and the two skill packs, `formblocks-harness` for working on the code and `formblocks-driving` for building models through MCP.
- Reading and writing LDraw (`backend/app/ldraw/`): `.ldr`, `.mpd` and `.dat`, headers, colours, steps, back-face culling and multi-part documents, with lines it does not use kept and written back in place. Step names and the `.fblk` project state are written as FormBlocks' own lines, as `spec/LDRAW.md` defines them.
- The parts library (`backend/app/library/`): a library folder you already have is found in the usual places or chosen by you, or the official library is fetched from library.ldraw.org only after you agree to the address, size and licence shown, with resume, a safe unpack and a record of what was fetched. An index of every part with search on every keystroke (part 3001 comes first for "brick 2 x 4"), categories, moved numbers followed, printed parts kept apart, and the library's own colour table.
- Part meshes (`backend/app/mesh/`): a part flattened into one mesh of triangles and edges, turned once into the window's +Y-up axes, and kept in a cache on disk by library update and quality, so a second call answers in about a millisecond.
- The connection model in the engine (`backend/app/connect/`): studs and anti-studs derived from each part's own geometry, an overrides file of our own, snapping onto other parts and onto the ground's stud lattice, the Stud, Plate and Fine grid steps, and the coarse overlap check, each behind its switch in the settings.
- The model and its 48 commands (`backend/app/doc/`, `backend/app/cmd/`): new, open, save and save as (`.fblk`, or an `.ldr` or `.mpd` export), insert, place (seated by snapping, or on another placement with `on`), fit, move, rotate, recolour, duplicate, delete, hide and show, selection, steps, submodels, the model tree, overlap check, and reads of parts, colours and the library. Every change is one undo step with a label; a thousand are kept, and they survive a restart.
- The library routes, settings and the command line: `/api/library`, `/api/parts`, `/api/colours`, `/api/settings` and `/api/doc`, every one behind the window key on 127.0.0.1; `./formblocks cli` runs any command (`cli run part.place part=3001 colour=4 position=[0,-24,0]`) and prints JSON, with `parts search`, `part-mesh`, `library` and `colours` of its own.
- MCP tools: one `cmd_` tool per command and six fixed tools. A change or file command from an outside agent waits for you in the window; writing a file outside the open model's folder asks every time; an agent can never start the library fetch.
- The specification was brought in line with what was built, each difference settled in its own commit: colour codes above 511, step names in a plain `.ldr`, where a library is looked for, what a printed part is, the primitive quality, where the +Y-up turn happens, the snap's rounding, free connectors, a kind's settle step, the eleven fillet tubes, the blocked-stud test, the grid for tipped parts, the command ids, kinds and MCP tool names, and JSON as the command line's default. Ground studs under a baseplate are recorded as an open question.
- Not in this version: the window still shows the starter's shell, with a plain list of the parts of the model in place of the viewport; there are no palettes, no 3D view, no picking or dragging. There is no app icon yet, and no desktop build was made.
- Run for this version, on Linux with the official 2026-10 library unpacked by hand: install, doctor, the engine and window booted on 8330 and 5330, parts search, part meshes twice, a wall of ten bricks built through the command line with snapping on and no overlap, saved as `.fblk` and `.ldr` and both reopened, the sample car opened (61 placements), the MCP smoke script, `agents sync` and `agents check`, the Form App Contract check (0 MUST failures) and the registry's eight checks. Not run: the real download of the library (only the person may consent to it), a desktop build (the desktop toolkit is missing here), the window in a browser, and anything on macOS or Windows, including every `.bat` script.

## v0.1.0 · 2026-11-26

The first version holds the clean-room specification and no code. The repository is private until 13 December 2026.

- `spec/SPEC.md`: what a person can do with FormBlocks and what they see, feature area by feature area, from the window's regions to saving a picture of the view. Every rule names a public source or says it is our own design, and every feature says how it is reached from the command line and the MCP tools. A closing section describes what later plans will build: instruction pages, photoreal rendering, stability analysis, a part designer, further connection kinds and flexible parts.
- `spec/LDRAW.md`: how FormBlocks reads and writes the LDraw format and uses the LDraw parts library, each statement checked on ldraw.org on 26 November 2026, with what could not be confirmed listed apart. It also defines the few lines FormBlocks adds to its own files: step names and the `.fblk` project state.
- `spec/CONNECTIONS.md`: FormBlocks' own connection model. Studs and anti-studs are derived from a part's own geometry; the snapping rule, the Stud, Plate and Fine grid steps, the overrides file and the overlap check are defined; three official parts are worked through the rules by hand.
- `spec/NAMES.md`: the names FormBlocks uses for its own features. `spec/PROVENANCE.md`: the clean-room statement and the 61 public sources the specification was written from.
- No brick building program, its files, source code, help text, artwork, part data or connection data was opened or copied to write any of it.
- Not in this version: the app. Its scaffold comes from FormAnything's template in 0.2.0.
