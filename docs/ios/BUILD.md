# Build FormBlocks for your iPhone or iPad

FormBlocks for iPhone and iPad is an app you put on your own device yourself, with your own Mac and your own Apple Account. A free account is enough. It is not in the App Store and there is no file to download that installs on any iPhone, because Apple only lets an app run on a device when it is signed for that device.

You do not need to have built an app before. Follow the steps in order.

> The app of version 0.36.0 was written without a Mac at hand. It has not been compiled or run on a device yet, so if Xcode stops with a red error in one of FormBlocks' own files, that is not your mistake: please report the first error, word for word, at the project's issues page.

## What you need

| Thing | Notes |
| --- | --- |
| A Mac with an Apple chip | An Intel Mac also builds for a real iPhone or iPad, but not for the simulator. |
| Xcode 16 or newer | Free in the Mac App Store. It must support the iOS version on your device, so take the newest one your Mac can run. |
| An iPhone or iPad with iOS or iPadOS 17 or newer | And its cable, for the first time. |
| An Apple Account | The one you use for the App Store is fine. No payment is needed. |
| Free space and a network connection | Xcode and its iOS platform take tens of gigabytes on the Mac. |

### What a free account allows

Apple calls it a Personal Team. Its limits, from [Apple's account help](https://developer.apple.com/help/account/basics/about-your-developer-account/):

- The app opens for 7 days, then you build it again. Your models stay on the device.
- At most 3 apps of your own on one device at a time, 3 devices, and 10 app names in 7 days.

With a paid Apple Developer Program membership the app opens for a year. The steps are the same.

## Get the Mac ready (once)

1. Install **Xcode** from the App Store and open it. Agree to what it asks, and when it offers platforms, tick **iOS**. If you skipped that: Xcode, Settings, Components, iOS, Get.
2. Open **Terminal** (press Cmd+Space, type Terminal, press Return) and point the command line at Xcode:

   ```bash
   sudo xcode-select -s /Applications/Xcode.app
   ```

3. Install Homebrew from [brew.sh](https://brew.sh) if you do not have it, then the three tools FormBlocks needs:

   ```bash
   brew install xcodegen node python@3.13
   ```

4. Install Rust from [rustup.rs](https://rustup.rs). One of the engine's packages, pydantic-core, has no version for iPhone where Python packages are kept, so your Mac builds it from its source. Then open a new Terminal window and add the iPhone targets:

   ```bash
   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
   ```

   ```bash
   rustup target add aarch64-apple-ios aarch64-apple-ios-sim
   ```

5. Add your account to Xcode: Xcode, Settings, Accounts, the plus button, Apple Account, and sign in. Your name appears with **Personal Team** beside it, or your team's name if you are a paying member.

## Get the iPhone or iPad ready (once)

1. Connect it to the Mac with the cable, unlock it, and tap **Trust** when it asks whether to trust this computer.
2. In Xcode open the Window menu and its devices window, so Xcode starts pairing. Wait until your device is listed.
3. On the device open Settings, Privacy & Security, scroll to the bottom, open **Developer Mode** and turn it on. Tap Restart. After the restart unlock the device, tap **Enable** and type its passcode.

Developer Mode is only shown in Settings after the device has met a Mac with Xcode, so do step 2 first if you cannot find it.

## Get FormBlocks

```bash
git clone https://github.com/nodemode-dev/formblocks.git
cd formblocks
```

If you downloaded a zip instead, unpack it and type `cd ` followed by the folder: drag the folder into Terminal to fill in its path.

## Say who you are (once)

Every app needs a name that nobody else has registered. Copy the example file and open it:

```bash
cp ios/Config/Local.xcconfig.example ios/Config/Local.xcconfig
open -e ios/Config/Local.xcconfig
```

Change the two last lines and save:

- `PRODUCT_BUNDLE_IDENTIFIER` is that name. Use something only you would: `com.` then your name, then `.formblocks`, in small letters and digits, for example `com.annasmith.formblocks`.
- `DEVELOPMENT_TEAM` is your Team ID, ten letters and digits. If you do not know it, put `//` in front of the line and choose the team in Xcode in the next part instead.

Git ignores this file, so an update never overwrites it. Keep the same name for good: another name makes a second app with its own empty folder.

## Put the app together

```bash
./formblocks ios
```

This builds the window, fetches Python for iOS and the engine's packages, writes `ios/FormBlocks.xcodeproj` and opens it in Xcode. The first run fetches the most and builds pydantic-core, which takes some minutes; both are kept, so later runs are quicker. If it stops, its last lines say what is missing and how to get it.

If you cannot install Rust, `./formblocks ios --prebuilt` takes pydantic-core ready-made from a third party instead. It is always the same file, but nobody at FormBlocks can check what was compiled into it, and it runs inside the app that holds your provider keys. Building it yourself is the better choice.

## Build and install it

1. In Xcode, in the bar at the top, the name left of the arrow is **FormBlocks**. Click what is to its right and choose your iPhone or iPad under iOS Device.
2. If you did not write a team in `Local.xcconfig`: click the blue **FormBlocks** icon at the top of the left column, choose **FormBlocks** under Targets, open **Signing & Capabilities**, keep **Automatically manage signing** ticked, and choose your name under **Team**.
3. Press the **Run** button, the triangle at the top left. Unlock your device and leave it awake.
4. If the Mac asks for your password so that `codesign` can use a key in your keychain, type your Mac password and click **Always Allow**. It may ask more than once.
5. The first time, the device refuses to open the app and says **Untrusted Developer**. On the device open Settings, General, **VPN & Device Management**, tap your account under Developer App, then **Trust**. Press Run again, or tap the FormBlocks icon.

When FormBlocks is open on the device you can press the Stop button in Xcode and unplug the cable. From now on you open it like any app.

The first start takes longer than later ones. Then FormBlocks shows its library card: the parts library is fetched on the device after you agree, exactly as on a computer.

## Each week, and for a new version

With a free account, after 7 days the icon stays but the app does not open: iOS says it is no longer available. To make it work again, connect the device and:

```bash
cd formblocks
./formblocks ios
```

then press **Run**. To get a new version, run `git pull` first. Do not delete the app from the device in between: deleting it deletes the models in its folder. Building again over it keeps them.

## Where your files are

| Place in the Files app | What is there |
| --- | --- |
| On My iPhone or On My iPad, **FormBlocks** | Models, pictures, manuals and parts lists you save in FormBlocks' own folder |
| **FormBlocks, Opened** | A copy of each model you opened from another place. The original is not changed. |
| **FormBlocks, Exports** | Pictures, videos, manuals and other exports, when you chose to keep them always in FormBlocks |
| Any other folder | When you save, choose another place, then the folder: iCloud Drive or another place that Files can show. FormBlocks remembers it. |

With the cable in, the same folder is in the Finder on the Mac: click the device in the sidebar, then **Files**. You can drag models in and out there.

Tap a `.fblk`, `.ldr`, `.mpd` or `.dat` file in Files to open it in FormBlocks, or touch and hold it and choose Share, FormBlocks. Settings, the parts library and caches are in the app's private folder.

## What works and what does not

- Works: the whole builder: parts, placing, colours, steps, submodels, animations, lights and cameras, pictures, manuals as web pages, opening and saving LDraw and FormBlocks files, Preferences, Providers and the Assistant. Fingers, a pencil, a mouse or trackpad and a keyboard all work, with Cmd as on a Mac.
- Does not work on an iPhone or iPad, because iOS does not let an app start other programs: terminal tabs and agent programs in the dock, laying out a manual with FormDesign, sending to FormShot, and movie formats that need FFmpeg.
- One window at a time. iOS pauses FormBlocks when you leave it, so keep it open while it fetches the library, renders or records. The screen stays on by itself while it records, renders, saves pictures or makes a manual, but not while it fetches the library. When you come back it goes on by itself.
- Recordings are MP4 files. Drawing a video at a chosen size needs a computer; here Save Video records the view, or saves every frame as a picture.
- A very large model can use more memory than iOS allows an app. FormBlocks then loads its window again; saved work is not lost.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| `Xcode is not ready` | Open Xcode once and let it finish, then run the `xcode-select` line above again. |
| `XcodeGen is not installed`, or Node or Python is missing | Run the `brew install` line above. |
| `Rust is needed`, or Rust could not add its iPhone targets | Run the two lines of step 4 of Get the Mac ready, the second in a new Terminal window. |
| `Signing for "FormBlocks" requires a development team` | Choose your team: step 2 of Build and install it. |
| `Failed to register bundle identifier` | Somebody has that name. Change `PRODUCT_BUNDLE_IDENTIFIER` in `ios/Config/Local.xcconfig` and run `./formblocks ios` again. |
| `Your maximum App ID limit has been reached` | A free account makes 10 names in 7 days. Go back to a name you used, or wait. |
| `The maximum number of apps for free development profiles has been reached` | Delete another app you built yourself from the device; 3 fit at a time. |
| Your device is greyed out, or `Developer Mode disabled` | Unlock it, connect the cable, and turn on Developer Mode as above. |
| `iOS ... is not installed` or the device's version is not supported | Xcode, Settings, Components: get iOS. If it is not offered, update Xcode. |
| `Python is not in place yet` or `No such module` or a missing `Python.xcframework` | Run `./formblocks ios` and build from the project it opens. |
| `FormBlocks is built for arm64 only` | Choose a real device, or a simulator on a Mac with an Apple chip. |
| `errSecInternalComponent` from codesign | The keychain is locked. Run `security unlock-keychain`, then build again. |
| Untrusted Developer | Step 5 of Build and install it. The device needs a network connection for this once. |
| The app closes at once after a week | The 7 days are over: build it again. |
| FormBlocks says it could not go on | Read its sentence and tap **Try Again**. If it stays, close the app fully, open it, and report the sentence. |
| Something odd after an update | In Xcode choose Product, Clean Build Folder, then `./formblocks ios --clean`, then `./formblocks ios`. Your models on the device are not touched. |

To see what the app says while it runs, press Run in Xcode and look at the area at the bottom. To look inside the window with Safari on the Mac, choose Product, Scheme, Edit Scheme, Run, and set Build Configuration to Debug.

## Without signing, to check that it compiles

```bash
./formblocks ios --no-open
xcodebuild build -project ios/FormBlocks.xcodeproj -scheme FormBlocks -destination 'generic/platform=iOS' CODE_SIGNING_ALLOWED=NO
```

What this makes cannot be installed. On GitHub the same check is the **ios** workflow, started by hand under Actions; it never runs by itself.
