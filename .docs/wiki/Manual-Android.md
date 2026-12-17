# Manual: Android and Touch

FormBlocks for Android runs on Android 14 or newer with a 64-bit Arm processor: tablets, Samsung DeX, Chromebooks and phones. It is the same window and engine as on a computer, running inside the app. Install the `formblocks-<version>-android-arm64.apk` from the release when one is offered; the Android build is experimental and has not been checked on a device in this repository.

## Layouts

| Device | Layout |
|---|---|
| A wide window (1024dp or more) with a mouse or touchpad, such as DeX or a Chromebook | The desktop layout |
| A tablet (600dp or wider) by touch | Touch-sized menus and buttons |
| A phone | Touch-sized controls; every menu stays in one row that scrolls sideways |

The 3D view needs WebGL 2; without it the rest of the window works and the view says why.

## Touch in the 3D view

Up to v0.26.0 the view's camera controls are the mouse and trackpad ones in [[Manual-Shortcuts]]. From v0.27.0:

- Pinch with two fingers to zoom, and drag with two fingers to pan.
- Hold the round stick at the lower left and push it to turn the view; the further you push, the faster it turns.
- The round keys at the lower right are Turn, Tip Up, Duplicate, Delete and Step Back, the same as their keyboard keys.
- To add parts of your own, use Preferences, Library, **Add Parts...** and pick .dat, .ldr or .zip files; for the shadow library, **Choose Zip...**. Android keeps the library in the app's private folder, so these are the way in.
- Preferences, General, **Language** sets the interface language at the next start, including Simplified and Traditional Chinese.

A mouse, touchpad or keyboard on DeX or a Chromebook gives the full set of controls.

## The parts library

Fetched in the app after your consent, as on a computer. It is kept in the app's private storage, which other apps and file managers cannot reach on a device that is not rooted, so custom parts and a custom shadow library cannot be added there by hand yet (issue 37).

## Opening and saving

- Open `.fblk` and LDraw files shared from other apps, or through Android's open sheet.
- Every save and export goes through Android's save sheet (`ACTION_CREATE_DOCUMENT`): you choose the place and the name.
- A build movie is saved as PNG frames.

## Agents and the Assistant

The dock has the **Assistant** (with the provider you chose), **Ollama** by its address (on another computer or in Termux), and **Claude Code**, **Codex**, **OpenCode** or **Grok Build** when Termux has them; otherwise it shows Termux's two setup steps (the Run commands permission and `allow-external-apps=true`).

## Not on Android

Terminal tabs and agent programs inside the dock, Chat with Claude Code, Send to FormShot, and laying out a manual with FormDesign. Each says so when chosen.

## Related

[[User-Manual]] · [[Android]] (for developers)
