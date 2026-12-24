# Manual: iPhone and iPad

FormBlocks runs on an iPhone or iPad, but you put it there yourself, with a Mac.

It is not in the App Store, and there is no file to download that works on every iPhone: Apple lets an app run on a device only when it is signed for that device. Your own Mac does that for you, and a free Apple Account is enough.

> **Honest note:** the iOS app of version 0.36.0 was written without a Mac. It has not been built or run on a device yet. If Xcode stops with an error, it is not your mistake. Please report the first error.

## What you need

- An iPhone or iPad with iOS or iPadOS 17 or newer, and its cable
- A Mac, best one with an Apple chip, with Xcode 16 or newer
- An Apple Account
- A few free tools for the Mac, which the guide names one by one

## Put it on your device

The full guide is `docs/ios/BUILD.md` in the repository. It explains every click. In short:

1. On the Mac, get Xcode ready and install the tools.
2. In Terminal, in the FormBlocks folder, type `./formblocks ios`. Xcode opens.
3. Choose your device and your name (your team), and press **Run**.

With a free account the app opens for 7 days. Then connect the device and do steps 2 and 3 again. Your models stay on the device, as long as you do not delete the app.

## Your files

In the **Files** app, look under **On My iPad** or **On My iPhone**, then **FormBlocks**. Models, pictures and manuals you save are there. You can also save to another place, such as iCloud Drive: give a name, then choose the folder.

The first time you export a picture, a video or a manual, FormBlocks asks whether to choose a place each time or to keep exports always in its own folder, under **Exports**. Preferences, **General**, **Where exports are saved** changes that.

Tap a `.fblk`, `.ldr`, `.mpd` or `.dat` file in Files to open it in FormBlocks.

## Using it

Fingers work as on Android · see [[Manual-Android]], "Building with your fingers". A pencil, mouse, trackpad and keyboard work too.

The parts library is fetched on the device, after you agree.

## What does not work there

- Agent programs and terminal tabs. The Assistant works.
- Send to FormShot, and opening a manual in FormDesign.
- A video at a size you choose, and a video inside a manual. **Save Video...** records the view as an MP4, or saves every frame as a picture.
- Work in the background: keep FormBlocks open while it fetches the library, renders or records. The screen stays on by itself while it renders or records, but not while it fetches the library.

## Related

[[User-Manual]] · [[Manual-Android]] · [[iOS]] (for developers)
