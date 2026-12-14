use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, WindowEvent,
};
use tauri_plugin_autostart::MacosLauncher;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};
use tauri_plugin_updater::UpdaterExt;

/// Passed by the login item so a Windows start-up launch goes straight to the tray.
const HIDDEN_ARG: &str = "--hidden";

const UPDATE_EVERY_SECS: u64 = 6 * 60 * 60;
static LAST_UPDATE_CHECK: AtomicU64 = AtomicU64::new(0);
/// The automatic check and the Settings button can overlap; only one may run the installer.
static INSTALLING: AtomicBool = AtomicBool::new(false);

/// The version waiting on GitHub Releases, if it is newer than this one.
#[tauri::command]
async fn find_update(app: AppHandle) -> Result<Option<String>, String> {
    if cfg!(debug_assertions) {
        return Ok(None);
    }
    let found = app.updater().map_err(|e| e.to_string())?.check().await.map_err(|e| e.to_string())?;
    Ok(found.map(|u| u.version))
}

/// Installs the newest version, if there is one. The signature is checked against the pubkey in tauri.conf.json
/// before anything runs. On Windows the installer closes the app and starts the new version.
#[tauri::command]
async fn install_update(app: AppHandle) -> Result<(), String> {
    if cfg!(debug_assertions) || INSTALLING.swap(true, Ordering::SeqCst) {
        return Ok(());
    }
    let result = async {
        if let Some(update) = app.updater()?.check().await? {
            update.download_and_install(|_, _| {}, || {}).await?;
        }
        Ok(())
    }
    .await;
    INSTALLING.store(false, Ordering::SeqCst);
    result.map_err(|e: tauri_plugin_updater::Error| e.to_string())
}

/// Checks GitHub Releases at launch and whenever the window is summoned, at most every six hours, so an app that
/// lives in the tray for weeks still picks up new versions without a timer.
fn check_for_update(app: &AppHandle) {
    if cfg!(debug_assertions) {
        return;
    }
    let now = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    if now.saturating_sub(LAST_UPDATE_CHECK.load(Ordering::Relaxed)) < UPDATE_EVERY_SECS {
        return;
    }
    LAST_UPDATE_CHECK.store(now, Ordering::Relaxed);
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        // Offline or a failed download: the next check tries again.
        let _ = install_update(app).await;
    });
}

/// Brings the main window forward; with `capture`, also opens the quick-capture palette.
fn summon(app: &AppHandle, capture: bool) {
    check_for_update(app);
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        if capture {
            let _ = w.emit("open-capture", ());
        }
    }
}

pub fn run() {
    let capture_key = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space);

    tauri::Builder::default()
        // Must be first: a second launch focuses the running app instead of starting another tray icon.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| summon(app, false)))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, Some(vec![HIDDEN_ARG])))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, event| {
                    if shortcut == &capture_key && event.state() == ShortcutState::Pressed {
                        summon(app, true);
                    }
                })
                .build(),
        )
        .invoke_handler(tauri::generate_handler![find_update, install_update])
        .setup(move |app| {
            // The window starts hidden (tauri.conf.json) so a login launch never flashes on screen.
            if !std::env::args().any(|a| a == HIDDEN_ARG) {
                summon(app.handle(), false);
            }

            // Another app may own the chord; the window still works without it.
            if let Err(e) = app.global_shortcut().register(capture_key) {
                eprintln!("Ctrl+Shift+Space is unavailable: {e}");
            }

            let capture = MenuItem::with_id(app, "capture", "Quick capture", true, None::<&str>)?;
            let show = MenuItem::with_id(app, "show", "Open Life HQ", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&capture, &show, &quit])?;

            TrayIconBuilder::new()
                .icon(app.default_window_icon().cloned().expect("bundle has an icon"))
                .tooltip("Life HQ")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "capture" => summon(app, true),
                    "show" => summon(app, false),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                        summon(tray.app_handle(), false);
                    }
                })
                .build(app)?;

            check_for_update(app.handle());
            Ok(())
        })
        // Closing hides to the tray so the hotkey keeps working; Quit is in the tray menu.
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Life HQ");
}
