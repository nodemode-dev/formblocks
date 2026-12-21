#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::sync::Mutex;

use tauri::{Manager, RunEvent, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_shell::process::{CommandChild, CommandEvent};
use tauri_plugin_shell::ShellExt;

#[cfg(target_os = "linux")]
mod desktop_entry;
mod packaged;
mod reveal;
#[cfg(target_os = "linux")]
mod system_wayland;
mod titlebar;
mod traffic_lights;
mod ui_scale;
#[cfg(windows)]
mod win_job;
mod window_state;
mod window_store;

struct Backend(Mutex<Option<CommandChild>>);

const FALLBACK_SIZE: (f64, f64) = (1200.0, 800.0);
const MIN_SIZE: (f64, f64) = (720.0, 480.0);
const SCREEN_FRACTION: f64 = 0.8;
const ENGINE_WAIT_SECONDS: u64 = 90;
#[cfg(target_os = "linux")]
const DESKTOP: desktop_entry::Spec = desktop_entry::Spec {
    id: "ai.nodemode.formblocks",
    name: "FormBlocks",
    comment: "Brick building on the open LDraw parts library: find parts, place and snap them in 3D, colour them and save LDraw files.",
    categories: "Graphics;3DGraphics;Education;",
};

#[cfg(target_os = "linux")]
#[tauri::command]
fn desktop_entry_status(app: tauri::AppHandle, state: tauri::State<'_, desktop_entry::DesktopEntry>) -> desktop_entry::Status {
    desktop_entry::status(&app, &state, &DESKTOP)
}

#[cfg(target_os = "linux")]
#[tauri::command]
fn desktop_entry_set(app: tauri::AppHandle, on: bool) -> Result<desktop_entry::Outcome, String> {
    desktop_entry::set_enabled(&app, &DESKTOP, on)
}

#[cfg(not(target_os = "linux"))]
#[tauri::command]
fn desktop_entry_status() -> serde_json::Value {
    serde_json::json!({ "outcome": "none", "appimage": false, "enabled": false, "path": "" })
}

#[cfg(not(target_os = "linux"))]
#[tauri::command]
fn desktop_entry_set(on: bool) -> serde_json::Value {
    let _ = on;
    serde_json::json!({ "outcome": "none", "appimage": false, "enabled": false, "path": "" })
}

fn kill_backend(handle: &tauri::AppHandle) {
    let state = handle.state::<Backend>();
    let child = state.0.lock().ok().and_then(|mut slot| slot.take());
    if let Some(child) = child {
        #[cfg(unix)]
        {
            let pid = child.pid().to_string();
            let signal = |sig: &str| {
                std::process::Command::new("kill")
                    .args([sig, pid.as_str()])
                    .stdout(std::process::Stdio::null())
                    .stderr(std::process::Stdio::null())
                    .status()
                    .is_ok_and(|s| s.success())
            };
            if signal("-TERM") {
                for _ in 0..30 {
                    std::thread::sleep(std::time::Duration::from_millis(50));
                    if !signal("-0") {
                        return;
                    }
                }
            }
        }
        #[cfg(windows)]
        win_job::end();
        let _ = child.kill();
    }
}

fn renderer_choice(handle: &tauri::AppHandle, choice: window_state::Choice) {
    match choice {
        window_state::Choice::Restart => {
            kill_backend(handle);
            handle.restart();
        }
        window_state::Choice::Quit => handle.exit(0),
    }
}

fn stays_home(target: &tauri::Url, home: &str) -> bool {
    match target.scheme() {
        "data" | "about" => true,
        _ => target.origin().ascii_serialization() == home,
    }
}

fn close_splash(handle: &tauri::AppHandle) {
    if let Some(splash) = handle.get_webview_window("splash") {
        let _ = splash.close();
    }
}

fn fail(handle: &tauri::AppHandle, message: &str) {
    handle.dialog().message(message).title("FormBlocks").blocking_show();
    close_splash(handle);
    kill_backend(handle);
    handle.exit(1);
}

fn fail_later(handle: &tauri::AppHandle, message: &'static str) {
    let handle = handle.clone();
    std::thread::spawn(move || fail(&handle, message));
}

fn show_main_window(handle: &tauri::AppHandle) {
    if let Some(window) = handle.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[cfg(windows)]
fn portable_web_view_data() {
    let Ok(exe) = std::env::current_exe() else { return };
    let Some(dir) = exe.parent() else { return };
    if dir.join("portable").is_file() || dir.join("portable.txt").is_file() {
        std::env::set_var("WEBVIEW2_USER_DATA_FOLDER", dir.join("FormBlocksData").join("WebView2"));
    }
}

fn user_data_dir_arg(args: &[String]) -> Option<String> {
    args.iter()
        .enumerate()
        .find_map(|(i, a)| {
            a.strip_prefix("--user-data-dir=")
                .map(str::to_string)
                .or_else(|| (a == "--user-data-dir").then(|| args.get(i + 1).cloned()).flatten())
        })
        .filter(|dir| !dir.is_empty())
}

#[cfg(target_os = "linux")]
fn data_folder() -> std::path::PathBuf {
    use std::path::PathBuf;
    let args: Vec<String> = std::env::args().collect();
    let var = |name: &str| std::env::var(name).ok().filter(|v| !v.is_empty());
    let home = || var("HOME").map(PathBuf::from).unwrap_or_default();
    let explicit = user_data_dir_arg(&args).or_else(|| var("FORMBLOCKS_DATA_DIR"));
    let beside = std::env::current_exe().ok().and_then(|exe| exe.parent().map(PathBuf::from)).unwrap_or_default();
    let portable = args.iter().any(|a| a == "--portable")
        || var("FORMBLOCKS_PORTABLE").as_deref() == Some("1")
        || ["portable", "portable.txt"].iter().any(|name| beside.join(name).is_file());
    let folder = if let Some(dir) = explicit {
        match dir.strip_prefix("~/") {
            Some(rest) => home().join(rest),
            None => PathBuf::from(dir),
        }
    } else if portable {
        beside.join("FormBlocksData")
    } else {
        match var("XDG_DATA_HOME").map(PathBuf::from).filter(|p| p.is_absolute()) {
            Some(base) => base.join("FormBlocks"),
            None => home().join(".local").join("share").join("FormBlocks"),
        }
    };
    let absolute = if folder.is_absolute() { folder } else { std::env::current_dir().unwrap_or_default().join(folder) };
    std::fs::canonicalize(&absolute).unwrap_or(absolute)
}

fn single_instance() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    let plugin = tauri_plugin_single_instance::Builder::<tauri::Wry>::new().callback(|app, _args, _cwd| {
        show_main_window(app);
    });
    #[cfg(target_os = "linux")]
    let plugin = {
        let hash = data_folder().to_string_lossy().bytes().fold(0xcbf29ce484222325u64, |h, b| (h ^ u64::from(b)).wrapping_mul(0x100000001b3));
        plugin.dbus_id(format!("ai.nodemode.formblocks.d{hash:016x}"))
    };
    plugin.build()
}

fn port_file(handle: &tauri::AppHandle) -> Option<std::path::PathBuf> {
    handle.path().app_local_data_dir().ok().map(|dir| dir.join("engine-port.txt"))
}

fn kept_port(handle: &tauri::AppHandle) -> u16 {
    let kept = port_file(handle).and_then(|path| std::fs::read_to_string(path).ok()).and_then(|text| text.trim().parse::<u16>().ok());
    match kept {
        Some(port) if port >= 1024 && std::net::TcpListener::bind(("127.0.0.1", port)).is_ok() => port,
        _ => 0,
    }
}

fn keep_port(handle: &tauri::AppHandle, port: u16) {
    if let Some(path) = port_file(handle) {
        if let Some(dir) = path.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        let _ = std::fs::write(path, port.to_string());
    }
}

fn open_main(handle: &tauri::AppHandle, port: u16, key: Option<String>) {
    let url = format!("http://127.0.0.1:{port}");
    let place = window_state::load(handle);
    let (width, height) = if place.width > 0.0 {
        (place.width, place.height)
    } else {
        handle
            .primary_monitor()
            .ok()
            .flatten()
            .map(|monitor| {
                let logical = monitor.size().to_logical::<f64>(monitor.scale_factor());
                (logical.width * SCREEN_FRACTION, logical.height * SCREEN_FRACTION)
            })
            .unwrap_or(FALLBACK_SIZE)
    };
    let builder = WebviewWindowBuilder::new(handle, "main", WebviewUrl::External(url.parse().unwrap()))
        .title("FormBlocks")
        .visible(reveal::BUILD_VISIBLE)
        .background_color(reveal::BACKGROUND)
        .inner_size(width, height)
        .min_inner_size(MIN_SIZE.0, MIN_SIZE.1)
        .disable_drag_drop_handler()
        .decorations(titlebar::decorated(handle))
        .initialization_script(window_store::script(handle, &url))
        .initialization_script({
            let frame = titlebar::mode(handle);
            match &key {
                Some(value) => format!("if (window.location.origin === {url:?}) {{ window.__FORMBLOCKS_TITLEBAR__ = {frame:?}; window.__FORMBLOCKS_TOKEN = {value:?}; }}"),
                None => format!("if (window.location.origin === {url:?}) {{ window.__FORMBLOCKS_TITLEBAR__ = {frame:?}; }}"),
            }
        })
        .on_navigation({
            let handle = handle.clone();
            let home = url.clone();
            move |target| match window_state::shell_choice(target) {
                Some(choice) => {
                    renderer_choice(&handle, choice);
                    false
                }
                None => stays_home(target, &home),
            }
        });
    let builder = if place.width > 0.0 { builder.position(place.x, place.y) } else { builder.center() };
    #[cfg(target_os = "macos")]
    let builder = builder.title_bar_style(tauri::TitleBarStyle::Overlay).hidden_title(true);
    let builder = builder.on_page_load(|window, payload| {
        ui_scale::apply(window.as_ref());
        if matches!(payload.event(), tauri::webview::PageLoadEvent::Finished) {
            traffic_lights::place(&window.as_ref().window());
        }
    });
    match builder.build() {
        Ok(window) => {
            reveal::conceal(&window);
            traffic_lights::place(&window.as_ref().window());
            window_state::restore(&window, &place);
        }
        Err(_) => fail(handle, "The FormBlocks window could not be opened. Please relaunch the app."),
    }
}

fn main() {
    #[cfg(target_os = "linux")]
    system_wayland::use_system_wayland();
    reveal::mark_launch();
    #[cfg(windows)]
    portable_web_view_data();
    let builder = tauri::Builder::default();
    #[cfg(target_os = "macos")]
    let builder = builder.on_web_content_process_terminate(window_state::on_renderer_stopped);
    let builder = builder.plugin(single_instance()).manage(window_state::Memory::default());
    #[cfg(target_os = "linux")]
    let builder = builder.manage(desktop_entry::DesktopEntry::default());
    let app = builder
        .on_window_event(|window, event| {
            window_state::track(window, event);
            if window.label() == "main"
                && matches!(event, WindowEvent::Resized(_) | WindowEvent::Focused(_) | WindowEvent::ThemeChanged(_) | WindowEvent::ScaleFactorChanged { .. })
            {
                traffic_lights::place(window);
            }
        })
        .invoke_handler(tauri::generate_handler![traffic_lights::set_window_title, reveal::app_ready, desktop_entry_status, desktop_entry_set, ui_scale::ui_scale_get, ui_scale::ui_scale_set, titlebar::titlebar_get, titlebar::titlebar_set, window_store::window_store_set])
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(Backend(Mutex::new(None)))
        .setup(|app| {
            let handle = app.handle().clone();
            #[cfg(target_os = "linux")]
            desktop_entry::sync(&handle, &DESKTOP);
            reveal::round_splash(&handle);
            let launch_args: Vec<String> = std::env::args().collect();
            let engine = match (packaged::engine_folder(), packaged::dev_backend()) {
                (Some(program), _) => app.shell().command(program),
                (None, Some((python, script))) => app.shell().command(python).args([script]),
                (None, None) => {
                    fail_later(&handle, "The FormBlocks engine is missing from this installation. Reinstall FormBlocks.");
                    return Ok(());
                }
            };
            let mut engine = engine
                .env("FORMBLOCKS_PORT", kept_port(&handle).to_string())
                .env("FORMBLOCKS_DESKTOP", "1")
                .env("FORMBLOCKS_WINDOW_KEY_STDOUT", "1")
                .env("FORMBLOCKS_SHELL_PID", std::process::id().to_string());
            if let Some(dir) = user_data_dir_arg(&launch_args) {
                engine = engine.env("FORMBLOCKS_DATA_DIR", dir);
            }
            if launch_args.iter().any(|a| a == "--portable") {
                engine = engine.env("FORMBLOCKS_PORTABLE", "1");
            }
            let (mut rx, child) = match engine.spawn() {
                Ok(pair) => pair,
                Err(_) => {
                    fail_later(&handle, "The FormBlocks engine could not be started. Relaunch FormBlocks; if it happens again, reinstall it.");
                    return Ok(());
                }
            };
            #[cfg(windows)]
            win_job::hold(child.pid());
            *app.state::<Backend>().0.lock().unwrap() = Some(child);

            let settled = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
            {
                let settled = settled.clone();
                let handle = handle.clone();
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_secs(ENGINE_WAIT_SECONDS));
                    if !settled.swap(true, std::sync::atomic::Ordering::SeqCst) {
                        fail(&handle, &format!("The FormBlocks engine did not answer within {ENGINE_WAIT_SECONDS} seconds. Close other copies of FormBlocks and relaunch it; if it happens again, reinstall the app."));
                    }
                });
            }
            tauri::async_runtime::spawn(async move {
                let pattern = regex::Regex::new(r"http://127\.0\.0\.1:(\d+)").unwrap();
                let key_pattern = regex::Regex::new(r"formblocks-window-key: ([A-Za-z0-9_-]{32,})").unwrap();
                let error_pattern = regex::Regex::new(r"formblocks-start-error: ([^\r\n]+)").unwrap();
                let mut port: Option<u16> = None;
                let mut key: Option<String> = None;
                let mut reason: Option<String> = None;
                let mut code: Option<i32> = None;
                while let Some(event) = rx.recv().await {
                    let text = match event {
                        CommandEvent::Stdout(bytes) | CommandEvent::Stderr(bytes) => String::from_utf8_lossy(&bytes).into_owned(),
                        CommandEvent::Terminated(payload) => {
                            code = payload.code;
                            break;
                        }
                        _ => continue,
                    };
                    if key.is_none() {
                        key = key_pattern.captures(&text).map(|c| c[1].to_string());
                    }
                    if reason.is_none() {
                        reason = error_pattern.captures(&text).map(|c| c[1].trim().to_string());
                    }
                    if let Some(found) = pattern.captures(&text).and_then(|c| c[1].parse::<u16>().ok()) {
                        port = Some(found);
                        break;
                    }
                }
                if settled.swap(true, std::sync::atomic::Ordering::SeqCst) {
                    return;
                }
                match (port, reason) {
                    (Some(port), _) => {
                        keep_port(&handle, port);
                        open_main(&handle, port, key)
                    }
                    (None, Some(reason)) => fail(&handle, &reason),
                    (None, None) => fail(&handle, &match code {
                        Some(code) => format!("The FormBlocks engine stopped before it was ready (exit code {code}). Relaunch the app; if it happens again, reinstall it."),
                        None => "The FormBlocks engine stopped before it was ready. Relaunch the app; if it happens again, reinstall it.".to_string(),
                    }),
                }
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building the FormBlocks app");

    app.run(|handle, event| {
        if let RunEvent::Exit = event {
            window_state::flush(handle);
            kill_backend(handle);
        }
    });
}
