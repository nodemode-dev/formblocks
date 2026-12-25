# HASHOUT_LOG · iPhone and iPad app (ios/)

Living record of decisions for FormBlocks for iPhone and iPad, newest first. Read before editing.

## Fitted to the window of 0.36.0 · 0.36.0 (App/WebHost.swift, App/PythonEngine.swift, App/PageScript.swift, App/shell.js, App/Bridge.swift, App/Files.swift)

- The window's settings have one keeper, the engine (`formblocks_ios.window_script()`), as on Android. The copy in `shell.js`, the `storeSave` message and the app's own `window-store.json` are gone: two keepers would each put their own older settings back. This replaces what the entry below says about the page's store. A new script is asked for at each load, also after iOS ended the page's process, since its entries are those of that moment; a reload may run the same one again, because it puts settings back only once.
- `start` takes the two folders and nothing else. The engine finds its last port itself.
- The open sheet took models only, so an animation preset, a workspace or favourites file could be saved but never opened again. It takes `.json` now, as Android's does. Such a file is read once, so its copy goes to the temporary folder and not beside the person's models in `Opened`.
- `isIdleTimerDisabled` is set back at each load, so a page that ended in the middle of a recording does not leave the screen on for good.
- The web view needed no change for the drawers of narrow windows. Tried in a desktop browser at iPhone and iPad sizes with the height taken away as the keyboard takes it: the field typed in stays in sight and the page does not scroll. On an iPhone on its side the keyboard leaves room for the search field but hardly any result.
- Printing a manual is not offered on phones and tablets: a web view here has no print window. The web page can be printed from Files or a browser.

## FormBlocks for iPhone and iPad · 0.36.0 (the whole folder, ../docs/ios/BUILD.md, ../.github/workflows/ios.yml)

- The owner asked for a build a person makes in Xcode, not signed by us. The engine is not rewritten: Python runs inside the app and serves `127.0.0.1`, as on Android. The Python side is `../backend/formblocks_ios.py` and `../setup/ios*`; this folder is the Swift side and the project. All code here was written for FormBlocks.
- Swift never imports Python. `PythonHost.c` holds every call to its C API behind three functions with plain texts, because Python's macros and its configuration struct do not come through to Swift well, and because C can be checked without a Mac: it was compiled with warnings on and run against Python 3.13 on Linux, including failures and calls from two threads, and valgrind found nothing in it.
- `use_system_logger` is set only from Python 3.14: the headers of the iOS framework for 3.13.18 do not have that field, so setting it would stop the build.
- Signal handlers are off, so Python does not ignore `SIGPIPE` for us; `PythonHost.c` does. Without that a closed connection would end the app.
- One thread with a 16 MB stack starts Python and makes every call, since the usual stack of a second thread on iOS is too small for the engine's imports.
- The build phase runs after Embed Frameworks, not before it as the Python guide shows: XcodeGen can place a script before the resources or after embedding, not between the two. The phase signs its own frameworks and Xcode seals the app after the last phase, so the order should not matter.
- No entitlement at all: a free account signs it. No iCloud container, no push, no background mode. iCloud Drive is still reached through the folder sheet.
- App Transport Security: from iOS 17 connections to IP addresses are refused by default, and `NSAllowsLocalNetworking` allows them. Nothing else is loosened. `NSLocalNetworkUsageDescription` is there because a person may type the address of a model server on their network; iOS asks only then.
- The page's store is not persistent; its settings are kept in `window-store.json` and put back before the page's first script, the desktop shell's idea. They are put back once per page session, so a reload never brings back older settings than the page already has.
- Saving outside FormBlocks' folder asks for a name and then a folder, not for an export after writing. Access to a folder covers what is written in it later, so the engine writes there itself, a later Save reaches the same file, and a bookmark in `places.json` lets both work after a restart. Nothing is staged or copied, so `fileDone` and `folderDone` only report what is there.
- Models from other places are copied into `Opened`. The name `Inbox` in Documents belongs to iOS, which lets an app read and delete there but not write.
- The web view is laid out inside the safe area with its lower edge on the keyboard's guide, so the page needs no insets and shrinks above the keyboard as on Android. The area around it takes the page's own background colour.
- The File, Undo, Find, Format and View menus of iOS are taken away, so their keys reach the window's own commands. Cut, copy and paste stay for text fields.
- An iPhone is always `phone`, also on its side: a tablet layout has too little height there. An iPad is `desktop` from 1024 points with a mouse or trackpad, `tablet` from 600, else `phone`.
- Xcode runs the Release build by default, since a person builds it to use it.
- The icon is `assets/app-icon/formblocks_icon_dark.png` with its rounded edge replaced by its own background, without transparency, as iOS cuts the corners itself.
- `ios.yml` runs by hand only, so an app nobody has compiled cannot hold up a merge.

### Not confirmed: needs a compiler or a device

Every Apple name used was looked up in Apple's documentation for iOS 17, all Swift files parse, and the page script ran against the real window in a desktop browser. No Swift compiler, Xcode or device was available. To confirm:

1. The Swift files compile, in Xcode 16 and newer, and the async forms of the navigation and download delegate methods are called.
2. XcodeGen reads the version from `FORMBLOCKS_VERSION`, and the build phase after Embed Frameworks gives an app that installs and opens.
3. The engine starts on a device; how long the first start takes and how much memory it uses with the whole library.
4. After minutes in the background the engine answers again, on the same address, and the window catches up on `form-resume`.
5. A folder in iCloud Drive or another provider can be written to by path while its access is held, and again after a restart through the bookmark.
6. The name sheet, the folder sheet and the replace question follow each other without one being dropped.
7. A trackpad counts as a mouse for `GCMouse`; without it the form stays `tablet`.
8. Keys with Cmd reach the page, among them Cmd+Z, Cmd+S and Cmd+O, and text fields still take Cmd+C and Cmd+V.
9. The page shrinks above the keyboard and goes back without a gap, on an iPhone and with the iPad's floating keyboard.
10. The window buttons of iPadOS 26 do not cover the top bar when the app is in a window.
11. The mark on the splash does not jump when the launch screen gives way.
12. Recording a build works in the web view and gives an MP4 that Photos plays.
13. The engine's window script runs before `shell.js` and the page, and its last save gets through when the app leaves the screen.
14. The screen stays on during a long recording and goes dark again after it.
