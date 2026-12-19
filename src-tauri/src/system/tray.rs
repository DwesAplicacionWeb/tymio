use std::sync::Arc;

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager,
};

use crate::engine::TimerEngine;

pub fn setup_tray(app: &AppHandle, engine: Arc<TimerEngine>) -> tauri::Result<()> {
    let show_item = MenuItem::with_id(app, "show", "Mostrar Tymio", true, None::<&str>)?;
    let widget_item = MenuItem::with_id(app, "widget", "Mini-widget flotante", true, None::<&str>)?;
    let toggle_item = MenuItem::with_id(app, "toggle", "Iniciar / Pausar", true, None::<&str>)?;
    let skip_item = MenuItem::with_id(app, "skip", "Saltar fase", true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "quit", "Salir", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[&show_item, &widget_item, &toggle_item, &skip_item, &quit_item],
    )?;

    let mut builder = TrayIconBuilder::with_id("main-tray")
        .menu(&menu)
        .tooltip("Tymio — Listo para estudiar")
        .show_menu_on_left_click(false);

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    let engine_menu = Arc::clone(&engine);
    builder
        .on_menu_event(move |app, event| match event.id.as_ref() {
            "show" => {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.unminimize();
                    let _ = win.show();
                    let _ = win.set_focus();
                }
            }
            "widget" => {
                if let Some(win) = app.get_webview_window("widget") {
                    if win.is_visible().unwrap_or(false) {
                        let _ = win.hide();
                    } else {
                        let _ = win.show();
                    }
                }
            }
            "toggle" => {
                engine_menu.toggle_pause_resume(app);
            }
            "skip" => {
                engine_menu.skip_phase(app);
            }
            "quit" => {
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(win) = app.get_webview_window("main") {
                    if win.is_visible().unwrap_or(false) {
                        let _ = win.hide();
                    } else {
                        let _ = win.show();
                        let _ = win.set_focus();
                    }
                }
            }
        })
        .build(app)?;

    Ok(())
}
