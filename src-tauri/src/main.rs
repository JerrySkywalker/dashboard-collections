#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[path = "../../native/geometry.rs"]
mod geometry;
#[path = "../../native/messages.rs"]
mod messages;
mod window_state;

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, State, WindowEvent,
};

struct TrayItems {
    show: MenuItem<tauri::Wry>,
    hide: MenuItem<tauri::Wry>,
    quit: MenuItem<tauri::Wry>,
}

fn locale_path(app: &AppHandle) -> Option<std::path::PathBuf> {
    Some(app.path().app_config_dir().ok()?.join("tray-locale.v1"))
}

#[tauri::command]
fn set_native_locale(
    app: AppHandle,
    tray: State<'_, TrayItems>,
    locale: String,
) -> Result<(), &'static str> {
    if !messages::LOCALES.contains(&locale.as_str()) {
        return Err("NATIVE_LOCALE_INVALID");
    }
    let words = messages::messages(&locale);
    tray.show
        .set_text(words.show)
        .map_err(|_| "TRAY_UPDATE_FAILED")?;
    tray.hide
        .set_text(words.hide)
        .map_err(|_| "TRAY_UPDATE_FAILED")?;
    tray.quit
        .set_text(words.quit)
        .map_err(|_| "TRAY_UPDATE_FAILED")?;
    if let Some(prefs) = locale_path(&app) {
        let dir = prefs.parent().ok_or("TRAY_PREFERENCE_UNAVAILABLE")?;
        std::fs::create_dir_all(dir).map_err(|_| "TRAY_PREFERENCE_UNAVAILABLE")?;
        std::fs::write(prefs, locale).map_err(|_| "TRAY_PREFERENCE_UNAVAILABLE")?;
    }
    Ok(())
}

fn show_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        geometry::fit_minimum(&window, 360, 400);
        geometry::constrain_after_event(&window);
        let _ = window.emit("dashboard-window-activity", true);
        let _ = window.set_focus();
    }
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![set_native_locale])
        .on_window_event(|window, event| {
            if matches!(event, tauri::WindowEvent::CloseRequested { .. }) {
                if let Some(main) = window.app_handle().get_webview_window("main") {
                    window_state::save(&main);
                }
            }
        })
        .setup(|app| {
            if let Some(main) = app.get_webview_window("main") {
                window_state::restore(&main);
                geometry::fit_minimum(&main, 360, 400);
                geometry::constrain_after_event(&main);
                let observed = main.clone();
                main.on_window_event(move |event| match event {
                    WindowEvent::ScaleFactorChanged { .. } => {
                        geometry::fit_minimum(&observed, 360, 400);
                        geometry::constrain_after_event(&observed);
                    }
                    WindowEvent::Resized(_) | WindowEvent::Focused(_) => {
                        if matches!(event, WindowEvent::Resized(_)) {
                            geometry::constrain_after_event(&observed);
                        }
                        let foreground = observed.is_visible().unwrap_or(false)
                            && !observed.is_minimized().unwrap_or(true);
                        let _ = observed.emit("dashboard-window-activity", foreground);
                    }
                    _ => (),
                });
            }
            let locale = locale_path(app.handle())
                .and_then(|path| std::fs::read_to_string(path).ok())
                .unwrap_or_default();
            let words = messages::messages(&locale);
            let show = MenuItem::with_id(app, "show", words.show, true, None::<&str>)?;
            let hide = MenuItem::with_id(app, "hide", words.hide, true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", words.quit, true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &hide, &quit])?;
            let tray = TrayIconBuilder::with_id("main")
                .tooltip("Dashboard Collections")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main(app),
                    "hide" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.emit("dashboard-window-activity", false);
                            let _ = window.hide();
                        }
                    }
                    "quit" => {
                        if let Some(main) = app.get_webview_window("main") {
                            window_state::save(&main);
                        }
                        app.exit(0);
                    }
                    _ => (),
                })
                .on_tray_icon_event(|tray, event| {
                    if matches!(
                        event,
                        TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        }
                    ) {
                        show_main(tray.app_handle());
                    }
                });
            if let Some(icon) = app.default_window_icon() {
                tray.icon(icon.clone()).build(app)?;
            } else {
                tray.build(app)?;
            }
            app.manage(TrayItems { show, hide, quit });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Dashboard Collections desktop setup failed");
}
