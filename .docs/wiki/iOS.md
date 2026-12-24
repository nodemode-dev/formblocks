# iPhone and iPad

FormBlocks for iPhone and iPad (since v0.36.0) is the same window and engine in a small Swift app that a person builds in Xcode with their own Apple Account. Nothing here is signed, released or sent to the App Store. **It has not been compiled or run**: it was written without a Mac, and only the parts that run on Linux were run. The person's guide is `docs/ios/BUILD.md`; the app's own notes are `ios/README.md` and `ios/HASHOUT_LOG.md`.

## Layout

| Path | What lives there |
|---|---|
| `ios/project.yml` | The Xcode project for XcodeGen. `ios/FormBlocks.xcodeproj` is written from it and is not in git |
| `ios/Config/` | The bundle identifier and signing style; a person's own values go in `Local.xcconfig`, which git ignores |
| `ios/App/` | The Swift shell: the web view (`WebHost.swift`), what the window may ask (`Bridge.swift`), files (`Files.swift`), the thread that runs Python (`PythonEngine.swift`) and the C that talks to it (`PythonHost.c`) |
| `setup/ios` | `./formblocks ios`: builds the window, fetches Python for iOS and the packages, writes the project and opens it |
| `setup/ios_embed.sh` | The Xcode build phase that copies Python, the engine and its packages into the app and signs the frameworks |
| `setup/ios_wheels.py`, `setup/notices_ios.py` | The engine's packages for iOS; the app's notices |
| `backend/formblocks_ios.py`, `backend/requirements_ios.txt`, `backend/app/core/ios_system.py` | The engine's start (`start`, `resume`, `window_script`, `stop`), its packages, the Keychain and the backup mark |
| `frontend/src/ui/awake.ts`, `frontend/src/view/video-type.ts` | Keeping the screen on during long work; which kind of video the device can record |
| `.github/workflows/ios.yml` | An unsigned build to check that it compiles, started by hand only |

## Building it

`./formblocks ios` needs a Mac with Xcode 16 or newer, XcodeGen, Node, Python 3.13 and Rust; a missing tool is named before anything is built. iOS and iPadOS 17 or newer, arm64.

| Option | What it does |
|---|---|
| `--no-open` | Puts the project together and does not open Xcode |
| `--stage-only` | Everything but Xcode |
| `--prebuilt` | Takes the package pydantic-core ready-made from a third party instead of building it from its pinned source with Rust |
| `--clean` | Removes what earlier runs made |

`ios/Frameworks`, `ios/staged`, `ios/downloads`, `ios/wheels` and the project are generated and never committed.

## How it works

1. The app starts Python in its own process. `formblocks_ios.start` serves the engine on 127.0.0.1 and answers its address and window key.
2. The web view shows the page from that address and goes nowhere else.
3. The window posts `{method, args}` messages to the app for the open, save and folder sheets, through the same `frontend/src/ui/android.ts` that serves Android; `ios/README.md` has the table.
4. When the app comes back from the background, `resume` makes the engine listen again on the same port, and the page gets `form-resume` and reconnects.
5. The window's own settings are kept in `window-store.json` in the data folder, as on Android: `window_script` answers a script that puts them back before the first frame, a fresh one for each load.

`config.is_mobile()` in the engine and `mobile()` in the window are true on Android and iOS; `is_ios()` and `onIos()` tell them apart.

## What cannot run there

iOS lets no app start another program, so there are no terminal tabs, agent programs, FormDesign, FormShot or ffmpeg: Save Video records the view, as MP4, or saves pictures. The Assistant works. FormBlocks pauses in the background; the screen is kept on while it records, renders, saves frames or makes a manual.

## The contract

1. No signing identity, team or profile goes into the repository or a workflow.
2. The engine is unchanged: what iOS cannot do says so through `config`, not through a fork.
3. A change to a message in `ui/android.ts` changes `Bridge.swift` and the table in `ios/README.md` in the same commit.

## Related

[[Android]] · [[Manual-iPhone-and-iPad]] · [[Building]]
