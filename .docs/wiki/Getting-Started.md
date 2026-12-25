# Getting Started

There are two ways to use FormBlocks: install the desktop app, or run the engine and the window from this repository. Either way the bricks themselves come from the LDraw Parts Library, fetched once after you agree or read from a copy you already have · see [[Parts-Library]].

## Download the desktop app

| Platform | Where |
|---|---|
| macOS, Windows, Linux | The README's Download table (`https://formai.tools/get/formblocks/<platform>`), or the FormBlocks releases on formcompiler |
| Android 14 or later, 64-bit Arm | The `formblocks-<version>-android-arm64.apk` asset of the release, when formcompiler's experimental Android extra produced one · see [[Android]] |
| iPhone and iPad, iOS or iPadOS 17 or newer | No download: a person builds it on a Mac with `./formblocks ios` · see [[Manual-iPhone-and-iPad]] and, for developers, [[iOS]] |

The app needs a webview with WebGL 2. Updates come through FormPortal or a new download.

## Requirements for running from source

- Python 3.12 or newer
- Node 22.12 or newer (`.nvmrc` names 22)
- For the desktop app only: Rust and the Tauri toolchain (on Linux, `libwebkit2gtk-4.1-dev`)

`./formblocks doctor` checks the toolchain, the installs and the ports.

## macOS and Linux

```sh
git clone git@github.com:nodemode-dev/formblocks.git
cd formblocks
./formblocks_oc_install    # the engine's venv and the window's packages, once
./formblocks               # engine on 127.0.0.1:8410, window on http://localhost:5410
```

The launcher opens no browser. It prints the window's address with a one-time claim code (`#claim=...`); open that exact address, because every route needs the window's key. `./formblocks serve` has the engine serve the built window on `http://127.0.0.1:8410` instead (use one tab there).

`FORMBLOCKS_PORT` moves the engine, `FORMBLOCKS_DATA_DIR` the data folder, and `FORMBLOCKS_LDRAW_DIR` names a library folder when your settings name none.

## Windows

```bat
formblocks_oc_install.bat
formblocks.bat
```

The `.bat` files mirror the shell scripts in `setup/`; running from source on Windows is not recorded as run in this repository.

## Build the desktop app locally

```sh
./formblocks install-desktop   # PyInstaller, and a check of Rust and Tauri
./formblocks desktop dev       # the desktop window against a live engine
./build_app                    # build and install the desktop app (build_app.bat on Windows)
```

`./formblocks freeze` freezes the engine alone; `./formblocks desktop build` bundles the app, passing `--config <file>` to the bundler as formcompiler does. The release builds come from formcompiler, not from local runs · see [[Releasing]].

## A first look

Start the window, fetch or point to the parts library on its card, then follow "A first model: a little car" in `docs/MANUAL.md`, or [[User-Manual]].

## Related

[[Building]] (the details of running, ports, data folders and the desktop app) · [[Architecture]] · [[Troubleshooting]]
