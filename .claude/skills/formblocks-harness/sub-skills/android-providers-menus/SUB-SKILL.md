---
name: android-providers-menus
description: Works on FormBlocks for Android, the language model providers and the Assistant, the keys they use, the agent dock's programs per platform (OpenCode, Grok Build, Ollama, Termux agents) and the titlebar and menus on macOS, Linux, Windows and Android. Use when changing the android folder, setup/build_android, the engine's Android entry, a not available on Android message, Preferences, Providers, the Assistant tab, the shared key store, the dock's program list, the own titlebar, Use the Desktop's Titlebar or the macOS menu bar.
---

# Android, providers, keys, the dock's programs and menus

Load `sub-skills/laws-and-logs/SUB-SKILL.md` first. The sprint contracts these follow are summarised here; the hashout logs beside the code (`android/`, `backend/`, `frontend/`, `src-tauri/`, `setup/`) say why each piece is the way it is.

## FormBlocks for Android

| Piece | Where | Rule |
| --- | --- | --- |
| Shell | `android/` (Kotlin, Chaquopy 17.2.0, Python 3.13, AGP 8.13.2, Kotlin 2.2.21, Gradle 8.14.3, Java 17) | `minSdk 34`, target and compile 35, `arm64-v8a`, application id `ai.nodemode.formblocks`. |
| Engine | `backend/formblocks_android.py` | The same FastAPI engine on a free loopback port in the app's process, data in `files/FormBlocks`. `start(home, key)` answers address and window key on two lines. |
| Build | `setup/build_android [VERSION]` | Gives `release-dist/formblocks-VERSION-android-arm64.apk`; pydantic-core is built by `setup/android_wheels.py`; notices by `setup/notices_android.py`. Release key from `FORMAI_ANDROID_*`, else the debug key. |
| Shared files | `Termux.kt`, `EngineProvider.kt`, `SecretKey.kt` | Copied unchanged from the family's shared folder but for the package line. Never edit them here. No custom permission; `EngineProvider.clear()` on stop, failed start and unexpected exit. |
| Files in | `Files.bringIn` | View and Send take `.fblk` and LDraw types from `content:` addresses only, never `file:`, with a 1 GiB cap. |
| Files out | `askOpen` and `askSave` in `frontend/src/io/dialog.ts` | On Android they go to the bridge (`pickOpen`, `pickSave`); the engine writes to a staging path and the app copies the file to the place chosen. |

What cannot run on Android says so with `config.not_on_android(...)`: terminal and agent program tabs, Chat with Claude Code, Send to FormShot and FormDesign layout. Check with `FORMBLOCKS_PLATFORM=android` on a computer: `terminal.available()` is false and the agent report is empty. The APK itself is built by formcompiler, or by `setup/build_android` where the Android SDK is installed.

## Providers and the Assistant

- `backend/app/services/providers.py` keeps `providers` and `assistant` in `settings.json` through `Store.own` and `Store.set_own`, outside the generic settings checks, so only `/api/providers` (window key) changes them. Presets: OpenCode at `https://opencode.ai/inference/openai/v1` (an old `/zen/v1` entry keeps working), OpenCode Go, Anthropic, OpenAI, xAI, Google, OpenRouter, Ollama, LM Studio, and your own.
- The window's page is `frontend/src/ui/providers-page.ts` (Preferences, Providers; Edit, Providers...). The dock's Assistant tab is `frontend/src/ui/assistant.ts`; the engine side is `POST /api/assistant`, which runs FormBlocks' MCP tools as a dock tab named Assistant. Off until turned on.

## Keys

- `backend/app/core/form_secrets.py` is the family's shared key store, copied byte for byte. Never edit it here and never write a key store of your own. `backend/app/services/keys.py` is the one door to it.
- Desktop: the system keychain first; only where none answers, an AES-GCM 0600 file in the data folder with its key in the user config folder. Android: the data key comes from the Android Keystore through `SecretKey.kt`; if it cannot be unwrapped the engine does not start. A key that does not decrypt is reported, never read as absent. Keys never go to logs, responses or a child's environment.

## The dock's programs

- Desktop: Claude Code, Codex, OpenCode, Grok Build (never Grok Bot), Cursor, Antigravity, Ollama, and the Assistant. OpenCode and Ollama are registered with the shared finder from `agent_programs.py` and offered by `dock-adapter.ts`; the shared dock module is not edited.
- Android: the Assistant, Ollama by address and Termux agents (only those Termux reports, else its two setup steps). Cursor and Antigravity never appear there.

## Titlebar and menus

- One command list (`frontend/src/ui/commands.ts`) feeds the in-window menu bar, the macOS menu bar, shortcuts, the command palette and the Assistant.
- Linux and Windows: FormBlocks' own titlebar (the top bar with the menus, minimise, maximise or restore, close, resize edges). Linux: View, Use the Desktop's Titlebar, kept in `titlebar.json` and read by `src-tauri/src/titlebar.rs` when the window is built.
- macOS: the menus only in the global menu bar; no menu bar is ever drawn in the window. The frame classes are set by the boot script in `frontend/index.html` before the first paint.
- Android: no titlebar; every top-level menu stays in the menu row, which scrolls sideways when narrow.
