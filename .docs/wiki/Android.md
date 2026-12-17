# Android

FormBlocks for Android (since v0.25.0) is the same window and engine as the desktop app, packaged as an APK for Android 14 or later on 64-bit Arm: tablets, Samsung DeX, Chromebooks and phones. Chaquopy runs the engine's Python inside the app on 127.0.0.1, and an Android WebView with WebGL 2 shows the window. It is built by formcompiler's **experimental** `android` extra; the APK has not been run on a device in this repository, so treat it as in testing. The app's own notes are `android/README.md`.

## Layout

| Path | What lives there |
|---|---|
| `setup/build_android` | Builds `release-dist/formblocks-<version>-android-arm64.apk` |
| `setup/android_wheels.py`, `setup/notices_android.py` | pydantic-core built for Android; the APK's notices |
| `android/app/src/main/java/ai/nodemode/formblocks/MainActivity.kt` | The WebView, opening files (`ACTION_OPEN_DOCUMENT`, View and Send), saving (`ACTION_CREATE_DOCUMENT`), the Termux bridge |
| `android/app/src/main/java/ai/nodemode/formblocks/Engine.kt`, `EngineProvider.kt` | Starts Python once per process; publishes the engine's address, key and MCP path to Form apps signed with the same key |
| `android/app/src/main/java/ai/nodemode/formblocks/Files.kt`, `SecretKey.kt`, `Termux.kt`, `FormblocksApp.kt` | Files in and out, the Keystore-wrapped data key, the shared Termux bridge, the application class |
| `backend/formblocks_android.py`, `backend/requirements_android.txt` | The engine's start in the app; numpy, cryptography and cffi from Chaquopy's index, the rest pure Python |
| `android/HASHOUT_LOG.md` | The app's log |

## How the APK is built

`setup/build_android <version>` needs Java 17, the Android SDK (`ANDROID_SDK_ROOT`), Node 22, Python 3.13 as `python3.13` and Rust with the `aarch64-linux-android` target; it installs NDK 28.2 unless `NDK_HOME` names one, and fetches no programs from formai-binaries. It is signed with the family release key when `FORMAI_ANDROID_KEYSTORE`, `FORMAI_ANDROID_KEYSTORE_PASSWORD`, `FORMAI_ANDROID_KEY_ALIAS` and `FORMAI_ANDROID_KEY_PASSWORD` are set, and with Android's debug key otherwise. formcompiler's registry entry runs `setup/build_android "$FORMCOMPILER_VERSION"` with Python 3.13 and Java 17 as an experimental extra.

## What works and what does not

| Area | On Android |
|---|---|
| Finding, placing, snapping, turning and colouring parts; steps, submodels, the parts list, pictures, Play Build, the HTML manual, `.fblk` and LDraw files, Preferences, Providers and the Assistant | Works (per `android/README.md`; not run on a device here) |
| The parts library | Fetched in the app after your consent, kept in the app's private data folder (FormBlocks under the app's files) |
| Opening files | `.fblk` and LDraw files from other apps (View, Send) or the open sheet, copied in from `content:` addresses only, at most 1 GiB, into an Inbox folder |
| Saving and exporting | Every save goes through `ACTION_CREATE_DOCUMENT`, Android's save sheet; the engine writes into a staging folder and the app copies the finished file to the place chosen |
| Layouts | `window.__FORM_PLATFORM__`: desktop (1024 dp or wider with a mouse), tablet (600 dp), phone; touch-sized controls on tablet and phone; the menu row scrolls sideways |
| Touch in the 3D view | The view's camera controls are the mouse and trackpad ones; there are no touch-specific orbit, pinch or joystick gestures in the code yet (issue 37 asks for them) |
| Agents | Claude Code, Codex, OpenCode and Grok Build in Termux (Run commands permission and `allow-external-apps=true`); Ollama by its address; the Assistant |
| Not available, each saying so | Terminal tabs and agent programs in the dock, Chat with Claude Code, Send to FormShot, laying out a manual with FormDesign; the build movie is saved as PNG frames |

## The contract

1. `Termux.kt`, `EngineProvider.kt` and `SecretKey.kt` are the family's shared files, copied with only the package line changed.
2. Files come in from `content:` addresses only, never `file:`.
3. If the Keystore-wrapped key cannot be unwrapped the engine does not start, and the app says why.

## Gotchas

- Custom parts and a custom shadow library cannot be added by hand to the app's private data folder on a device that is not rooted (issue 37).
- numpy on Android is 1.26.2 from Chaquopy; it has not been run with the engine here.

## Related

[[Releasing]] · [[Agents-and-MCP]] · [[Manual-Android]]
