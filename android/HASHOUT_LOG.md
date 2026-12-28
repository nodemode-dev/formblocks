# HASHOUT_LOG · Android shell (android/)

Living record of decisions for FormBlocks for Android, newest first. Read before editing.

## Android 13 for whoever builds it · 0.39.0 (issue 47: app/build.gradle.kts, setup/build_android, MainActivity.kt)

- The floor of 34 was a choice and not a need. The shell, `androidx`, Chaquopy (24) and the wheels (21 to 24) all run on 33, so the floor is a build property and the script has one option for it. Its default is what releases had before, and an unknown option stops the script where it used to be taken for the version.
- Not lower than 33: `RECEIVER_NOT_EXPORTED` in the shared `Termux.kt` is new in 33. An older Android ignores the flag, and any app could then answer the Termux probe.
- The WebView's version is asked now. Being able to run start-of-document scripts was the only test, and versions from 2020 pass it, while the window's styles are only known to work from 113. A WebView that does not say a number is let through.
- `getParcelableExtra` with a class can crash on 33 itself, so 33 takes the older call.

## Android's own bars can go · 0.37.0 (issue 47: SystemBars.kt, MainActivity.kt)

- Two switches and not one, because the person in the issue named both bars and wanted to decide: on a tablet with gestures the navigation bar is a thin line worth keeping, with buttons it is a whole row.
- The app keeps the choice in preferences of its own. Kept by the window it would come with the page, after the first frame, and the view would jump.
- Hidden bars come back by a swipe from the edge for a moment and lie over the window, so nothing moves under the finger. They are hidden again whenever the window has the focus, since the keyboard and permission sheets bring them back.
- The root's padding follows the insets as before. A hidden bar has none, so the window grows into its place, and the camera's cut-out keeps its room.

## File names keep their own letters · 0.36.0 (Files.kt)

- `safeName` kept only plain Latin letters, so a model called in Japanese, Arabic or Greek was offered to the save sheet, and shown afterwards, as a row of underscores. It now takes out only what a file name cannot hold. Names are cut at 200 bytes instead of 120 letters, because Android's limit is 255 bytes and other scripts take two to four each, and the ending always stays.

## Built and started on an emulated tablet · 0.36.0 (setup/build_android)

- The APK was built with SDK 35, build tools 35.0.0 and NDK 28.2, and checked with formcompiler's android-emulation-engine on Google's Android 14 x86_64 image without KVM. The package, the install, the start, the window and the settings passed, and Save As put its file into Downloads. The keyboard and the return after 95 seconds frozen were tried by hand and work. It found two faults a browser had not shown: a screen that also takes a pen counted as a mouse, and the dock covered the field being typed in.
- Without KVM that image's WebView 113 cannot open any page. V8 checks its start data with an Adler-32 sum, the sum is taken with SSSE3 instructions, and the emulated processor gets it wrong, so the renderer stops itself. One byte of the image's own WebView library was changed on the throwaway device, to take the plain sum instead. The app under test was not changed. With KVM none of this is needed.
- The image's Bluetooth app stops and restarts all the time without KVM and takes most of the processor. With it switched off (`pm disable-user com.google.android.bluetooth`) the start took 6 minutes in place of 23.
- Not told there: Export Model, because the check does not press Continue in Where to Save; a recording, because there was no parts library and so nothing to play; a file handed over by another app, because Android's media index was too slow.

## Every export reaches the person's place, and says so · 0.30.0 (Files.kt, MainActivity.kt; ticket 42)

- `pickFolder` opens Android's folder chooser (`ACTION_OPEN_DOCUMENT_TREE`), keeps the grant and answers a fresh staging folder. `folderDone` copies that folder out as one new folder in the chosen place, with plain `DocumentsContract` calls, so `androidx.documentfile` is not needed. A new folder rather than loose files because a provider renames a file that is already there, and a manual's page links to its pictures by name.
- `fileDone` copies on the io thread and answers what happened, so the window's notice is true. The `FileObserver` stays for writes no window asks about (an agent's save); size and time of the last copy stop the two copying the same writing twice.
- An export's staging folder is deleted once it is out, and its document grant released; before, every picture stayed in the app's private storage for ever. A model's stays, since the engine works on that file.
- Which document a model's file belongs to is kept in the preferences file `saved-places`, because the observers die with the app: a model reopened from the recent list used to be saved only privately. A model opened through the open sheet is linked the same way when Android grants writing. One handed over by another app is usually read only, so `fileDone` answers `kept` and the window says so.
- The staging file takes the name the person left in the save sheet, so changing `.fblk` to `.ldr` there writes LDraw.
- The unused staging folder now waits a day, not 15 minutes: Render Image asks for the place first and can draw for longer than that.
- The open sheet also takes `.json`, for the favourites file. Files from other apps are still models only.
- No `share`: it would need a `FileProvider` in the manifest, and the save sheet already reaches every app that stores files.

## The window's settings, and coming back to the app · 0.30.0 (Engine.kt, MainActivity.kt; issue 43)

- `Engine.windowScript` asks the engine's `window_script()` for a new script each time a web view is made, `recreate()` after a lost renderer included, and it is added before the page loads; see `../backend/HASHOUT_LOG.md` for what it does.
- `WebView.onPause` is called in `onStop`, not `onPause`: in split screen, and under a permission sheet, the app is paused but its window can be seen and must go on drawing. `pauseTimers` is never called, since it stops the timers of every web view in the app and the page's saves and link checks use them. The engine is Python in this process and neither call touches it.
- `onResume` sends the page a `form-resume` event: a return from a sheet or from split screen changes no page visibility, and the page then checks its link and draws a frame.

## All files access and the library in Documents/FormBlocks · 0.28.0 (AndroidManifest.xml, Engine.kt, Files.kt, MainActivity.kt; issue #37 follow-up)

- The manifest declares `MANAGE_EXTERNAL_STORAGE` (with `tools:ignore="ScopedStorage"`, the lint note about Google Play's policy; these APKs are sideloaded). Declaring it grants nothing: the person turns on All files access for FormBlocks in Android's settings, and until then the app behaves exactly as 0.27.0.
- `Files.documents()` is `Documents/FormBlocks` on the primary shared storage, from `Environment.getExternalStoragePublicDirectory`, deprecated for writing through MediaStore but still the path of that folder; `Files.allFiles()` is `Environment.isExternalStorageManager()`. `Engine.kt` passes both to `formblocks_android.start`, which decides where the library is for that run (see `../backend/HASHOUT_LOG.md`).
- The bridge gains `filesAccess` (whether access is held) and `filesAllow`, which opens `Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION` with `package:ai.nodemode.formblocks`, the page for FormBlocks alone, and falls back to the list page `ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION` where a device has no per-app page. The answer is read with `isExternalStorageManager()` when the person comes back, since that page returns no result code worth trusting.
- Saving is unchanged: every save still goes through `ACTION_CREATE_DOCUMENT`. This changes only where the library is read from.

## FormBlocks for Android · 0.25.0 (the whole folder, ../setup/build_android, ../setup/android_wheels.py, ../setup/notices_android.py, ../backend/formblocks_android.py)

- The shell is FormPDF's frame as CONTRACTS C5 lays it out (Kotlin, Chaquopy 17.2.0 with Python 3.13, a WebView on the engine's own loopback address; AGP 8.13.2, Kotlin 2.2.21, Gradle 8.14.3, Java 17, minSdk 34, target and compile SDK 35, arm64-v8a), with FormBlocks' names, engine entry and file types. The application id is `ai.nodemode.formblocks`, formcompiler's `catalog.identifier`.
- FormBlocks is in group B for numpy. numpy, cryptography and cffi come from Chaquopy's repository, pydantic-core is built by `setup/android_wheels.py` (FormCAD's builder, which FormBlocks may adapt), and nothing else is native. FormBlocks runs no other program, so no executable goes into `jniLibs` and no formai-binaries set is fetched.
- `Termux.kt`, `EngineProvider.kt` and `SecretKey.kt` are the family's shared files, copied unchanged but for the package line; there is no custom permission (shared CHANGES.md), and `EngineProvider.clear()` runs when the engine stops, fails to start or its thread ends.
- Keys: `Engine.kt` loads the data key with `FormSecretKey.load(context, "formblocks-secrets")`, hands it to `formblocks_android.start` and zeroes its copy. A `SecretKeyError` stops the start and its message is shown as it is; nothing deletes the wrapped key or the Keystore entry to try again (shared SECRETS.md).
- View and Send take FormBlocks' own `.fblk` and the LDraw types (`application/x-ldraw`, `model/vnd.ldraw`, `application/x-multi-part-ldraw`), `content:` addresses only, copied with a 1 GiB cap into the Inbox, where the window opens them in a new tab. A name with none of `.fblk`, `.ldr`, `.mpd` or `.dat` and a type we do not know is refused rather than guessed.
- Saving: the engine writes every file by path, from many commands (Save As, Export, Save Parts List, pictures, the manual), so rather than teach each one Android, the window's save dialog asks the bridge's `pickSave`, Android's create-document sheet answers a place, the app gives the engine a fresh staging path in `FormBlocks/Exports`, and a `FileObserver` copies the file to the chosen place each time it is closed or moved into place (the engine writes through a temporary file and renames it). The observer stays while the app runs, with the place's write permission kept, because after Save As the model's path is the staged file and a later Save writes there again; a staging folder nobody writes is removed after 15 minutes. Opening goes the other way through `pickOpen`, the same copy-in as View.
- `network_security_config.xml` allows clear text only to `127.0.0.1` for the WebView; provider requests, Ollama at any address included, are made by the engine's Python, which that file does not govern.
