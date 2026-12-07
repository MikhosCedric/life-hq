use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, WindowEvent,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

/// Brings the main window forward; with `capture`, also opens the quick-capture palette.
fn summon(app: &AppHandle, capture: bool) {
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
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, event| {
                    if shortcut == &capture_key && event.state() == ShortcutState::Pressed {
                        summon(app, true);
                    }
                })
                .build(),
        )
        .setup(move |app| {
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
