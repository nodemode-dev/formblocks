# FormBlocks for Android

FormBlocks on Android tablets, Samsung DeX, Chromebooks and other large-screen Android devices, and on phones. It is the same window and the same engine as the desktop app.

## How it works

| Part | What it is |
| --- | --- |
| Engine | `backend/` unchanged, run inside the app by Chaquopy (Python 3.13). `backend/formblocks_android.py` starts it on `127.0.0.1` on the last start's port when that is free, else another free one, in a thread of the app's own process, with its data in the app's private `files/FormBlocks`. |
| Window | `frontend/dist`, served by the engine and shown in an Android WebView. |
| Keys | The engine's window key goes only to pages from the engine's own address (a document-start script limited to that origin). Provider keys are sealed in `secrets.sealed` in the data folder with a data key that `SecretKey.kt` wraps with an Android Keystore key; if that key cannot be unwrapped the engine does not start and the app says why. |
| Files | Models handed over with View or Send, or picked in the open sheet, are copied in from `content:` addresses only (never `file:`), at most 1 GiB, into `FormBlocks/Inbox`. Saving a model asks Android's save sheet first; the engine writes into a staging folder and the app copies the finished file to the place chosen. A model from the open sheet is saved back to its own file, also after a restart, when Android allows writing there. |
| Exports | The first export asks where they go: Android's save sheet each time, or always `Documents/FormBlocks/Exports`, which needs All files access; refused, the save sheet is used. Preferences, General, Where exports are saved changes it. An export of several files (a manual, a picture of each step, an OBJ with its materials) arrives as one new folder. The window then says the name and the folder, or that it failed. |
| Coming back | The page checks its link to the engine when the app is opened again, replaces a dead one in about three seconds and redraws. Theme, accent, density, language and layout are kept in `window-store.json` in the data folder and are back before the first frame. |
| Library folder | In the app's private folder unless Preferences, Library, Keep the library in Documents/FormBlocks is on and All files access is allowed for FormBlocks in Android's settings: then the parts library, your own parts and the shadow library are copied to `Documents/FormBlocks`, where a file manager can open and change them, and used from the next start. Settings, keys and caches always stay private. |
| Shell | `app/src/main/java/ai/nodemode/formblocks/`: `MainActivity` (the WebView, opening and saving files, the Termux bridge), `Engine` (starts Python once per process), `Files`, `SystemBars` (hides Android's status and navigation bar as the person chose), and the family's shared `Termux.kt`, `EngineProvider.kt` and `SecretKey.kt`, copied unchanged but for their package line. |
| Packages | `backend/requirements_android.txt`: numpy, cryptography and cffi from Chaquopy's index, pydantic-core built by `setup/android_wheels.py`, the rest pure Python. |

## What works and what does not

- None of this has been run on a real device in this repository. For 0.36.0 the APK was built with Gradle and started on an emulated Android 14 tablet: the engine starts, the window opens in the tablet layout, Save As puts a file into Downloads through Android's save sheet, settings survive a restart, the keyboard stays open while typing, and the window follows the engine again after 95 seconds frozen in the background. The rest was driven in a browser with a stand-in for the app, WebView 113's own version among them.
- Works: finding parts, placing, snapping, turning and colouring them, steps, submodels, the parts list, the Scene, Animate and Manual workspaces, pictures, renders, recordings, the web page of a manual, LDraw and `.fblk` open and save, Preferences, Providers and the Assistant. The parts library is fetched in the app after your consent, as on the desktop.
- Not available on Android, each saying so in one sentence: terminal tabs and the agent programs in the dock, Chat with Claude Code, Send to FormShot, and laying out a manual with FormDesign. There is no FFmpeg, so a video at a chosen size is saved as pictures; recording the view gives a WebM.
- Rendering: the model view needs WebGL2, which current Android WebViews offer; without it the rest of the window still works and the view says why.

## Layouts

Before the first script runs, the app sets `window.__FORM_PLATFORM__ = {os: "android", form, keyboard}`, where form is `desktop` (at least 1024 dp wide with a mouse or touchpad), `tablet` (at least 600 dp) or `phone`, and fires `form-platform` when that changes. Desktop is the desktop layout; tablet and phone get touch-sized controls, a stick over the 3D view and nine touch keys while something is selected or held (Preferences, Touch and handles; Arrange View Buttons moves them). Under 1024 pixels the side columns are drawers, which rise from the bottom on a phone, and on a phone the four workspaces are a row at the foot. Every top-level menu shows in the menu row on every form factor, and the row scrolls sideways when it does not fit.

## Agents

Claude Code, Codex, OpenCode and Grok Build run inside [Termux](https://termux.dev). The app needs Termux's Run commands in Termux permission and `allow-external-apps=true` in `~/.termux/termux.properties`; it lists only the agents Termux reports, and otherwise shows those two steps. Cursor and Antigravity never appear. Ollama is reached by its address, on another computer or in Termux. The Assistant uses the provider chosen in Preferences, Providers.

## Engine discovery

`EngineProvider` answers `content://ai.nodemode.formblocks.engine/engine` with the engine's address, window key and MCP path while the engine runs, only to apps signed with the same key (CONTRACTS C9). It is cleared when the engine stops, fails to start or ends unexpectedly.

## Build

```bash
setup/build_android 0.36.0
```

It needs Java 17, the Android SDK (`ANDROID_SDK_ROOT`), Node 22, Python 3.13 as `python3.13` and Rust with the `aarch64-linux-android` target; it installs NDK 28.2 unless `NDK_HOME` names one. It fetches no programs from formai-binaries. The result is `release-dist/formblocks-<version>-android-arm64.apk`, signed with the family's release key when `FORMAI_ANDROID_KEYSTORE`, `FORMAI_ANDROID_KEYSTORE_PASSWORD`, `FORMAI_ANDROID_KEY_ALIAS` and `FORMAI_ANDROID_KEY_PASSWORD` are set, and with Android's debug key otherwise.

## Requirements

Android 14 (API 34) or newer, 64-bit Arm (`arm64-v8a`), and Android System WebView 113 or newer, the one Android 14 comes with. With an older one the app says so and how to update it.

## Android 13

Releases are for Android 14 and newer, and stay so. Android 13 (API 33) is open to whoever wants it, by building the app with one more word:

```bash
setup/build_android --android13
```

The result is `release-dist/formblocks-<version>-android13-arm64.apk`. It is the same app with a lower floor: nothing in the shell calls what only Android 14 has, and Python, numpy, cryptography and pydantic-core all run from Android 7 on. What to know before you use it:

- **Update Android System WebView first**, from the Play Store. Android 13 tablets were sold with one older than 113, and the window needs 113. Without the Play Store there may be no way to update it.
- It is not tested by this project, in no release, and an update from a release needs Android 14.
- It replaces an installed FormBlocks only when both are signed with the same key. Otherwise remove the other one first, after saving your models outside the app.

Android 12 and older are not offered. `Termux.kt` keeps other apps from answering its question to Termux with a flag that Android 13 brought, so that file, which the whole family shares, would have to change first.
