# Android

FormBlocks for Android (since v0.25.0) is the same window and engine as the desktop app, packaged as an APK for Android 14 or later on 64-bit Arm: tablets, Samsung DeX, Chromebooks and phones. Chaquopy runs the engine's Python inside the app on 127.0.0.1, and an Android WebView with WebGL 2 shows the window. It is built by formcompiler's **experimental** `android` extra; the APK was started on an emulated Android 14 tablet for v0.36.0 and has not been run on a real device here, so treat it as in testing. formcompiler runs its Android check on every APK it builds. The app's own notes are `android/README.md`.

## Layout

| Path | What lives there |
|---|---|
| `setup/build_android` | Builds `release-dist/formblocks-<version>-android-arm64.apk` |
| `setup/android_wheels.py`, `setup/notices_android.py` | pydantic-core built for Android; the APK's notices |
| `android/app/src/main/java/ai/nodemode/formblocks/MainActivity.kt` | The WebView, opening files (`ACTION_OPEN_DOCUMENT`, View and Send), saving (`ACTION_CREATE_DOCUMENT`), the Termux bridge |
| `android/app/src/main/java/ai/nodemode/formblocks/Engine.kt`, `EngineProvider.kt` | Starts Python once per process; publishes the engine's address, key and MCP path to Form apps signed with the same key |
| `android/app/src/main/java/ai/nodemode/formblocks/SystemBars.kt`, `frontend/src/ui/full-screen.ts` | Hides Android's status and navigation bar as the person chose (since v0.37.0) |
| `android/app/src/main/java/ai/nodemode/formblocks/Files.kt`, `SecretKey.kt`, `Termux.kt`, `FormblocksApp.kt` | Files in and out, the Keystore-wrapped data key, the shared Termux bridge, the application class |
| `frontend/src/ui/android.ts`, `frontend/src/io/dialog.ts`, `frontend/src/ui/save-ask.ts` | The window's side: the bridge (shared with iOS), asking for a place, and what the message after an export says |
| `backend/app/services/export_place.py`, `backend/app/services/window_store.py` | The person's Exports folder; the window's own settings, kept across starts |
| `backend/formblocks_android.py`, `backend/requirements_android.txt` | The engine's start in the app; numpy, cryptography and cffi from Chaquopy's index, the rest pure Python |
| `android/HASHOUT_LOG.md` | The app's log |

## How the APK is built

`setup/build_android <version>` needs Java 17, the Android SDK (`ANDROID_SDK_ROOT`), Node 22, Python 3.13 as `python3.13` and Rust with the `aarch64-linux-android` target; it installs NDK 28.2 unless `NDK_HOME` names one, and fetches no programs from formai-binaries. It is signed with the family release key when `FORMAI_ANDROID_KEYSTORE`, `FORMAI_ANDROID_KEYSTORE_PASSWORD`, `FORMAI_ANDROID_KEY_ALIAS` and `FORMAI_ANDROID_KEY_PASSWORD` are set, and with Android's debug key otherwise. formcompiler's registry entry runs `setup/build_android "$FORMCOMPILER_VERSION"` with Python 3.13 and Java 17 as an experimental extra.

### For Android 13 (since v0.39.0, issue 47)

Releases stay on Android 14 and newer. Whoever wants Android 13 builds it: `setup/build_android --android13` gives `release-dist/formblocks-<version>-android13-arm64.apk`, the same app with `minSdk` 33 (the Gradle property `formblocksMinSdk`). It is untested. The tablet needs Android System WebView 113 or newer first, from the Play Store; the app says so when it is older. Android 12 and older are not offered, because the shared `Termux.kt` relies on a flag that came with 13. More: `android/README.md`, "Android 13".

## What works and what does not

| Area | On Android |
|---|---|
| Finding, placing, snapping, turning and colouring parts; steps, submodels, the parts list, the Scene, Animate and Manual workspaces, pictures, the HTML manual, `.fblk` and LDraw files, Preferences, Providers and the Assistant | Works (per `android/README.md`; not run on a real device here) |
| The parts library | Fetched in the app after your consent, kept in the app's private data folder, or in `Documents/FormBlocks` when the person chooses that and allows All files access |
| Opening files | `.fblk` and LDraw files from other apps (View, Send) or the open sheet, copied in from `content:` addresses only, at most 1 GiB, into an Inbox folder. Save writes back to the file the open sheet gave, also after a restart, when Android allows it |
| Saving a model | `ACTION_CREATE_DOCUMENT`, Android's save sheet; the engine writes into a staging folder and the app copies the finished file to the place chosen |
| Exporting (since v0.30.0, issue 42) | The person's choice, asked at the first export: the save sheet each time, or always `Documents/FormBlocks/Exports` with All files access. An export of several files is copied out as one new folder (`ACTION_OPEN_DOCUMENT_TREE`). `fileDone` and `folderDone` answer what arrived where, and the window says it |
| Layouts | `window.__FORM_PLATFORM__`: desktop (1024 dp or wider with a mouse), tablet (600 dp), phone; touch-sized controls on tablet and phone; the side columns are drawers under 1024 pixels |
| Touch in the 3D view | Two-finger pinch zooms and two-finger drag slides (`frontend/src/view/gestures.ts`); a stick turns the view (joystick.ts beside it); nine touch keys (`frontend/src/ui/touch-keys.ts`), their sizes and speeds in `frontend/src/view/touch-hub.ts` |
| Coming back to the app (since v0.30.0, issue 43) | The page checks its link, replaces a dead one and redraws on `form-resume` (`frontend/src/io/live.ts`); theme, language and layout are back before the first frame |
| Files you add | From v0.27.0 (issue 37): Preferences, Library, Add Parts and the shadow library's Choose Zip take files through the system picker, because the library sits in the app's private folder, which needs root to reach |
| Language | From v0.27.0: Preferences, General, Language, 30 languages, or the device's language when there is a table for it |
| Agents | Claude Code, Codex, OpenCode and Grok Build in Termux (Run commands permission and `allow-external-apps=true`); Ollama by its address; the Assistant |
| Not available, each saying so | Terminal tabs and agent programs in the dock, Chat with Claude Code, Send to FormShot, laying out a manual with FormDesign; there is no ffmpeg, so frames are saved as pictures and a recording as WebM |

## The contract

1. `Termux.kt`, `EngineProvider.kt` and `SecretKey.kt` are the family's shared files, copied with only the package line changed.
2. Files come in from `content:` addresses only, never `file:`.
3. If the Keystore-wrapped key cannot be unwrapped the engine does not start, and the app says why.
4. A new export asks `askSave` or `askFolder` in `io/dialog.ts` for its path and then awaits `savedAt` or `savedIn`: on a phone the file leaves the app only in that call.

## Gotchas

- For v0.36.0 the APK was built with Gradle and started on an emulated Android 14 tablet with WebView 113. The engine, with numpy 1.26.2 from Chaquopy, started and served the window. No real device was used.
- Android 14 ships WebView 113, from 2023, and a device keeps it until its owner updates it. CSS and script newer than that need a fallback: `round()` in a height left whole lists empty there.
- The interface size is CSS zoom there. Older and newer WebViews disagree about the units of pointers and boxes under it, so `frontend/src/ui/even-scale.ts` brings both to the page's own pixels before anything reads them. Read `clientX`, `innerWidth` and `getBoundingClientRect` as usual and do not divide by the size yourself.
- On an emulator without KVM, Google's x86_64 image cannot show any web page: its WebView stops at a checksum that the emulated processor gets wrong. That is not the app's fault; Android's own HTML viewer stops the same way.

## Related

[[iOS]] · [[Releasing]] · [[Agents-and-MCP]] · [[Manual-Android]]
