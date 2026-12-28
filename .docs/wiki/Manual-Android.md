# Manual: Android and Touch

FormBlocks runs on tablets, Samsung DeX, Chromebooks and phones with Android 14 or newer and a 64-bit Arm processor. It is the same app as on a computer.

Your tablet has Android 13? No release runs on it, but the app can be built for it · see [[Android]].

Install the file `formblocks-<version>-android-arm64.apk` from the release, when one is offered. The Android app is still an experiment: the people who make it have started it on an emulated tablet and not yet on a real device, so please report what goes wrong.

## Building with your fingers

| Do this | What happens |
|---|---|
| Tap a part in **Parts**, then tap the place | Puts the part there |
| Tap a part in the view | Selects it |
| Drag a part | Moves it |
| Drag over an empty place | Selects several parts |
| Push the round stick | Turns the view; push further to turn faster |
| Drag two fingers | Slides the view |
| Pinch | Zooms |
| Tap the cube | Looks from that side |
| Hold **Select** in the rail | Chooses what a tap selects |

When a part is selected or held, round keys appear. One group has **Nudge Up**, **Nudge Down**, **Duplicate in Place**, **Delete** and **Let Go**. The other is a cross to turn left and right and to tip away and towards you. With nothing selected they are away, so the view is free.

**To move the keys, the stick or the cube:** press the small arrow after the four workspaces and choose **Arrange View Buttons**, then drag them · see [[Manual-Workspace]].

**To change the keys:** Preferences, **Touch and handles**. You can swap the sides, make the keys larger, hide them, set the speed of the stick, and make the arrows and rings on a part larger.

**To see more of the model:** choose **Full Screen** in the **View** menu. It hides Android's status bar and navigation bar; choose it again to bring them back. Preferences, **Appearance** has a switch for each bar. Swipe in from the edge to see a hidden bar for a moment.

**Everything too small or too large?** Preferences, **Appearance**, **Interface size**.

**To change how far Nudge Up and Nudge Down go:** Preferences, **General**. Choose the grid step, one plate, 10 LDU or one brick.

On a narrow screen, press **Parts** or **Colours** at the edge of the view to open the side panels. With a mouse or keyboard, everything works as on a computer.

## Where your exports go

The first time you save a picture, a video, a manual or another export, FormBlocks asks where such files should go:

| Choice | What happens |
|---|---|
| **Choose a place each time** | Android's own window opens. You pick the place and the name |
| **Always in Documents/FormBlocks** | Files go into the folder `Exports` there, without asking again |

For the second choice Android asks you to allow access to all files. If you say no, FormBlocks still works and asks for a place each time.

You can change your mind in Preferences, **General**, **Where exports are saved**.

An export of several files, such as a manual or a picture of each step, arrives as one new folder.

## I cannot find my file

1. Read the message after saving. It names the file and the folder, for example "Saved house.png in Documents/FormBlocks/Exports".
2. Open your file manager and go to that folder. **Documents** is on the internal storage.
3. Not there? Save it again and choose **Download** in Android's window. Every file manager shows that folder.

If a file could not be saved, the message says so. Try another place then.

## Your models

- **Open** a `.fblk`, `.ldr`, `.mpd` or `.dat` file with **Open**, or tap it in another app and choose FormBlocks.
- **Save** writes back to the file you opened. If Android does not allow that, a message says so; use **Save As...** and choose a place.
- Keep your own copy of a model you care about: if you remove the app, everything inside it goes too.

## The parts library

The library is fetched in the app after you agree. It is kept inside the app, where a file manager cannot see it.

**To add parts of your own:** Preferences, **Library and agents**, **Add Parts...**, then pick `.dat`, `.ldr` or `.zip` files.

**To reach the library with a file manager:** turn on **Keep the library in Documents/FormBlocks** on the same page and allow access to all files. It is copied there and used from the next start.

## Agents and the Assistant

The **Assistant** works with the provider you choose in Preferences. **Ollama** works by its address, on another computer or in Termux. **Claude Code**, **Codex**, **OpenCode** and **Grok Build** work when you have them in Termux; the dock shows the two steps that Termux needs first.

## What does not work on Android

- Terminal tabs and agent programs inside the dock, and Chat with Claude Code
- Send to FormShot, and opening a manual in FormDesign. Use **Web page** for manuals
- A video at a size you choose, and a video inside a manual. **Save Video...** records the view, or saves every frame as a picture. Keep the screen on during a long recording

## Related

[[User-Manual]] · [[Manual-iPhone-and-iPad]] · [[Android]] (for developers)
