#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod window_state;

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager,
};

fn show_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn main() {
    tauri::Builder::default()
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
            }
            let show = MenuItem::with_id(
                app,
                "show",
                "Show Dashboard Collections",
                true,
                None::<&str>,
            )?;
            let hide = MenuItem::with_id(app, "hide", "Hide window", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &hide, &quit])?;
            let tray = TrayIconBuilder::with_id("main")
                .tooltip("Dashboard Collections")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main(app),
                    "hide" => {
                        if let Some(window) = app.get_webview_window("main") {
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
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Dashboard Collections desktop setup failed");
}
