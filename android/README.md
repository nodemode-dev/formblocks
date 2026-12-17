# FormBlocks for Android

FormBlocks on Android tablets, Samsung DeX, Chromebooks and other large-screen Android devices, and on phones. It is the same window and the same engine as the desktop app.

## How it works

| Part | What it is |
| --- | --- |
| Engine | `backend/` unchanged, run inside the app by Chaquopy (Python 3.13). `backend/formblocks_android.py` starts it on `127.0.0.1` at a free port, in a thread of the app's own process, with its data in the app's private `files/FormBlocks`. |
| Window | `frontend/dist`, served by the engine and shown in an Android WebView. |
| Keys | The engine's window key goes only to pages from the engine's own address (a document-start script limited to that origin). Provider keys are sealed in `secrets.sealed` in the data folder with a data key that `SecretKey.kt` wraps with an Android Keystore key; if that key cannot be unwrapped the engine does not start and the app says why. |
| Files | Models handed over with View or Send, or picked in the open sheet, are copied in from `content:` addresses only (never `file:`), at most 1 GiB, into `FormBlocks/Inbox`. A save or export asks Android's save sheet first; the engine writes into a staging folder and the app copies the finished file to the place chosen. |
| Library folder | In the app's private folder unless Preferences, Library, Keep the library in Documents/FormBlocks is on and All files access is allowed for FormBlocks in Android's settings: then the parts library, your own parts and the shadow library are copied to `Documents/FormBlocks`, where a file manager can open and change them, and used from the next start. Settings, keys and caches always stay private. |
| Shell | `app/src/main/java/ai/nodemode/formblocks/`: `MainActivity` (the WebView, opening and saving files, the Termux bridge), `Engine` (starts Python once per process), `Files`, and the family's shared `Termux.kt`, `EngineProvider.kt` and `SecretKey.kt`, copied unchanged but for their package line. |
| Packages | `backend/requirements_android.txt`: numpy, cryptography and cffi from Chaquopy's index, pydantic-core built by `setup/android_wheels.py`, the rest pure Python. |

## What works and what does not

- Works: finding parts, placing, snapping, turning and colouring them, steps, submodels, the parts list, pictures, Play Build, the HTML building manual, LDraw and `.fblk` open and save, Preferences, Providers and the Assistant. The parts library is fetched in the app after your consent, as on the desktop.
- Not available on Android, each saying so in one sentence: terminal tabs and the agent programs in the dock, Chat with Claude Code, Send to FormShot, and laying out a manual with FormDesign. The build movie is saved as PNG frames, as on a computer without FFmpeg.
- Rendering: the model view needs WebGL2, which current Android WebViews offer; without it the rest of the window still works and the view says why.

## Layouts

Before the first script runs, the app sets `window.__FORM_PLATFORM__ = {os: "android", form, keyboard}`, where form is `desktop` (at least 1024 dp wide with a mouse or touchpad), `tablet` (at least 600 dp) or `phone`, and fires `form-platform` when that changes. Desktop is the desktop layout; tablet and phone get touch-sized controls. Every top-level menu shows in the menu row on every form factor, and the row scrolls sideways when it does not fit.

## Agents

Claude Code, Codex, OpenCode and Grok Build run inside [Termux](https://termux.dev). The app needs Termux's Run commands in Termux permission and `allow-external-apps=true` in `~/.termux/termux.properties`; it lists only the agents Termux reports, and otherwise shows those two steps. Cursor and Antigravity never appear. Ollama is reached by its address, on another computer or in Termux. The Assistant uses the provider chosen in Preferences, Providers.

## Engine discovery

`EngineProvider` answers `content://ai.nodemode.formblocks.engine/engine` with the engine's address, window key and MCP path while the engine runs, only to apps signed with the same key (CONTRACTS C9). It is cleared when the engine stops, fails to start or ends unexpectedly.

## Build

```bash
setup/build_android 0.25.0
```

It needs Java 17, the Android SDK (`ANDROID_SDK_ROOT`), Node 22, Python 3.13 as `python3.13` and Rust with the `aarch64-linux-android` target; it installs NDK 28.2 unless `NDK_HOME` names one. It fetches no programs from formai-binaries. The result is `release-dist/formblocks-<version>-android-arm64.apk`, signed with the family's release key when `FORMAI_ANDROID_KEYSTORE`, `FORMAI_ANDROID_KEYSTORE_PASSWORD`, `FORMAI_ANDROID_KEY_ALIAS` and `FORMAI_ANDROID_KEY_PASSWORD` are set, and with Android's debug key otherwise.

## Requirements

Android 14 (API 34) or newer, 64-bit Arm (`arm64-v8a`), and an Android System WebView that runs start-of-document scripts.
