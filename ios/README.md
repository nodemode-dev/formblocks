# FormBlocks for iPhone and iPad

The same window and the same engine as the desktop app, in a small Swift app that a person builds in Xcode with their own Apple Account. `docs/ios/BUILD.md` is the guide for that. Nothing here is signed or sent to the App Store.

## How it works

| Part | What it is |
| --- | --- |
| Engine | `backend/` unchanged, run by Python inside the app. `backend/formblocks_ios.py` serves it on `127.0.0.1`. |
| Window | `frontend/dist`, served by the engine and shown in a web view that goes nowhere but the engine's own address. |
| Put together by | `./formblocks ios` (`setup/ios`), and the build phase `setup/ios_embed.sh`, which copies Python, the engine and its packages into the app. |

## The files

| File | What it does |
| --- | --- |
| `project.yml` | The Xcode project for XcodeGen. `FormBlocks.xcodeproj` is written from it and is not in git. |
| `Config/Base.xcconfig` | The bundle identifier and signing style. Your own values go in `Config/Local.xcconfig`, which git ignores. |
| `App/FormBlocksApp.swift` | The app and scene delegates: files from other apps, going to the background and coming back, which menu keys are left to the window. |
| `App/PythonHost.c` | All the C that talks to Python: start it once, call one function of `formblocks_ios`. Swift sees only `PythonHost.h`. |
| `App/PythonEngine.swift` | One thread with a deep stack that starts Python and makes every call. |
| `App/WebHost.swift` | The web view, the splash and the message shown when something fails, the keyboard, the form (phone, tablet, desktop). |
| `App/Bridge.swift` | What the window may ask of iOS: the open, save and folder sheets, sharing, keeping the screen awake. |
| `App/PageScript.swift`, `App/shell.js` | What the page is given before its first script: the window key and the platform. |
| `App/Files.swift` | Where files are, copies of models opened from elsewhere, and the folders the person chose. |

## Messages between the window and the app

`frontend/src/ui/android.ts` posts `{method, args}` to the message handler `formblocks`, the token first in `args`. Each call is answered once through `window.__formblocksMobileDone(token, text)`.

| Method | Arguments | Answer |
| --- | --- | --- |
| `pickOpen` | token | the path of the model, or of a `.json` file FormBlocks saved, or nothing |
| `pickSave` | token, name, type | the path the engine writes to, or nothing |
| `pickFolder` | token, name | a new folder with that name in the chosen place, or nothing |
| `fileDone`, `folderDone` | token, path | JSON: `files`, `of`, `name`, `folder` |
| `filesAccess`, `filesAllow` | token | `yes` |
| `share` | token, path | `yes` when something was done with it |
| `keepAwake` | `yes` or an empty text | none |

The window's own settings (theme, density, panel sizes) are the engine's work, as on Android: `formblocks_ios.window_script()` answers a script that puts them back and saves each change through the engine. `WebHost.swift` asks for a fresh one before each load and runs it before `shell.js`.

The app calls `window.__formblocksOpen([paths])` for models from other apps, and sends the events `form-platform` when the form changes and `form-resume` after coming back from the background.
