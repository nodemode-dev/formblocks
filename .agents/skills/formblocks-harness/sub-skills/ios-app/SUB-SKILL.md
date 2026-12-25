---
name: ios-app
description: Works on FormBlocks for iPhone and iPad - the Swift app in the ios folder, Python and the engine inside it, ./formblocks ios, the packages built for iOS, the bridge between app and window, where files go, and what can and cannot be checked without a Mac. Use when changing ios/, setup/ios, ios_wheels.py, ios_embed.sh, backend/formblocks_ios.py, the ios workflow or docs/ios/BUILD.md, or when something behaves differently on an iPhone or iPad.
---

# FormBlocks for iPhone and iPad

Load `sub-skills/laws-and-logs/SUB-SKILL.md` first. A person builds this app in Xcode with their own Apple Account and team; nothing in this repository signs or publishes it. `docs/ios/BUILD.md` is their guide, `ios/README.md` the developer's, `ios/HASHOUT_LOG.md` the reasons and the list of what nobody has confirmed yet.

## The pieces

| Piece | Where |
| --- | --- |
| The app: web view, sheets, files, keyboard, coming back from the background | `ios/App/*.swift`, `ios/App/shell.js` |
| Python inside it: start once, call `formblocks_ios`, plain texts in and out | `ios/App/PythonHost.c`, `PythonEngine.swift` |
| The Xcode project, written from `ios/project.yml` by XcodeGen and never committed | `./formblocks ios` |
| Putting it together: the window, Python for iOS, the packages, the staged engine | `setup/ios`, `setup/ios_wheels.py`, `setup/ios_embed.sh` (the build phase) |
| The engine's entry, its port, its keys, its backup mark | `backend/formblocks_ios.py`, `backend/app/core/ios_system.py`, `backend/requirements_ios.txt` |
| Licence texts of what it carries | `setup/notices_ios.py`, `setup/licence_texts/ios/` |

`ios/Frameworks`, `ios/staged`, `ios/downloads`, `ios/wheels` and the project are made by the command and ignored by git.

## The command

On a Mac: `./formblocks ios` does all of it and opens Xcode; `--no-open` leaves Xcode closed, `--clean` removes what it made. It builds one package, pydantic-core, from source with Rust. `--prebuilt` takes that package ready-made from a third party instead, whose compiled code FormBlocks cannot check: never make it the default. On Linux only `./formblocks ios --stage-only --prebuilt` runs, which stages everything but the project.

## Rules

- The engine is the same as everywhere. Ask `config.is_mobile()` for what a phone cannot do (other programs, terminals, FFmpeg, a typed path), `is_ios()` only for what is Apple's. `config.not_on_android(...)` makes the sentence and names the right system.
- iOS starts no process: no `subprocess`, no login shell, no Rust or C module that is not in `requirements_ios.txt` with a build for iOS.
- iOS may close the engine's socket while the app sleeps. `resume()` listens again on the same port with the same window key, and the page finds it after the event `form-resume`.
- The window's settings are kept by the engine (`services/window_store.py`), not by the page's store. Each new web view gets a fresh `window_script()`.
- The bridge is one list of messages, in `frontend/src/ui/android.ts` for both systems and in the table of `ios/README.md`. A new message is added to that file, to `ios/App/Bridge.swift` and to Android's `Bridge`, or guarded where one lacks it.
- Work that takes long and stops when the screen goes dark (recording, frames, a render, a manual) runs inside `awake(...)` from `frontend/src/ui/awake.ts`. Android's app has no such message, so there it does nothing.
- `data-platform="android"` is set on iOS too, because the touch styles hang on it; `data-os` tells them apart.
- An export goes through `askSave` or `askFolder` and then `savedAt` or `savedIn` (`sub-skills/android-providers-menus/SUB-SKILL.md`): without the second call the file never leaves the app.
- No version number is written in `ios/`: `setup/ios` hands `FORMBLOCKS_VERSION` to XcodeGen from the one in the code. `docs/ios/BUILD.md` names a version in its note that nobody has compiled the app; take the note out after a real build, not before.
- A dependency needs its row in `NOTICE.md` and its licence text here too.

## What can be checked where

| Where | What |
| --- | --- |
| Linux | `--stage-only --prebuilt`; `PythonHost.c` compiled with warnings on; the engine with `FORMBLOCKS_PLATFORM=ios`; the window in a browser with an iPhone's or iPad's size, touch and a stand-in for the bridge |
| The `ios` workflow, started by hand | That the whole app compiles, unsigned |
| A device | Everything that matters to a person: start, files, keyboard, sleep, Keychain, memory, speed |

Say which of the three you did. "It compiles" was true of nothing when 0.36.0 was written, and the list at the end of the first entries of `ios/HASHOUT_LOG.md` says what to confirm first.
