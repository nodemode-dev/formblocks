# Desktop Shell

The desktop app is a Tauri 2 shell (`src-tauri/`) that starts the engine frozen by PyInstaller (a onedir program shipped as the `engine` resource) and shows the window. It reads the engine's address and key, keeps the engine's port from one start to the next, shows the engine's reason in a dialog when a start fails, and ends every process when it closes. Its reasons are in `src-tauri/HASHOUT_LOG.md`.

## Layout

| Path | What lives there |
|---|---|
| `src-tauri/tauri.conf.json` | Identifier `ai.nodemode.formblocks`, the version site, bundles, resources (`engine`, `LICENSE`, `NOTICE.md`, `licenses`) |
| `src-tauri/src/main.rs` | Start: the packaged engine or, in development, the engine's Python; the commands below; the splash |
| `src-tauri/src/packaged.rs` | Where the packaged engine is, or the development backend |
| `src-tauri/src/win_job.rs`, `window_state.rs`, `reveal.rs` | A Windows job object so the engine ends with the app, the window's size, `app_ready` and the splash |
| `src-tauri/src/titlebar.rs`, `traffic_lights.rs`, `ui_scale.rs`, `desktop_entry.rs`, `system_wayland.rs` | Linux's choice of titlebar, the macOS title, interface size as page zoom, the AppImage's menu entry, system Wayland libraries |
| `src-tauri/capabilities/default.json` | The page's permissions |
| `src-tauri/licenses/` | Licence texts of what the app bundles |
| `src-tauri/windows/`, `src-tauri/entitlements.plist`, `src-tauri/build.rs` | The Windows installer pieces, macOS entitlements, build checks |
| `setup/freeze_backend`, `setup/desktop_build`, `setup/desktop_dev`, `setup/install_desktop`, `build_app` | Freeze (with macOS signing when `APPLE_SIGNING_IDENTITY` is set, ad hoc otherwise), bundle, run, check, and the one-shot build |

## How it works

The shell starts the engine program from its `engine` folder, reads its address and the window key, and opens the window on the engine. It keeps the port it was given in a file named engine-port.txt in its own local data folder and asks for the same port next time, so what the window remembers survives a restart. On Linux and Windows the window draws its own titlebar with the menus and window buttons (View, Use the Desktop's Titlebar puts the desktop's back on Linux); on macOS the menus are in the system menu bar.

The page may call `set_window_title`, `app_ready`, `desktop_entry_status`, `desktop_entry_set`, `ui_scale_get`, `ui_scale_set`, `titlebar_get` and `titlebar_set`, plus the window calls for its buttons and resize edges, the open and save dialogs, opening links, events and page zoom.

## The contract

1. No installer or bundle carries any part of the LDraw Parts Library: no parts or p folder and no LDConfig.ldr in the frozen engine or the bundle.
2. The installed app carries `LICENSE`, `NOTICE.md` and the licence texts of what it ships.
3. The shell's version in `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` and `src-tauri/tauri.conf.json` moves with every release.
4. A start that fails says why, in a dialog, before the app ends.

## Gotchas

- CI's `desktop` job installs, freezes the engine and runs `cargo check --locked` on macOS (Apple silicon and Intel) and Windows for every push, but does not start the app.
- An engine left running is detected through the data folder lock; a second FormBlocks on the same folder refuses to start with one sentence.

## Related

[[Building]] · [[Releasing]] · [[Troubleshooting]]
