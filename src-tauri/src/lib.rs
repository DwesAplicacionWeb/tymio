pub mod commands;
pub mod db;
pub mod engine;
pub mod models;
pub mod system;

use std::sync::Arc;
use tauri::{Emitter, Manager, WindowEvent};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

use crate::commands::AppState;
use crate::db::Database;
use crate::engine::TimerEngine;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state() != ShortcutState::Pressed {
                        return;
                    }
                    let toggle_sc =
                        Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyP);
                    let distract_sc =
                        Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyD);
                    let widget_sc =
                        Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyW);

                    if shortcut == &toggle_sc {
                        if let Some(state) = app.try_state::<AppState>() {
                            state.engine.toggle_pause_resume(app);
                        }
                    } else if shortcut == &distract_sc {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.unminimize();
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                        let _ = app.emit("ui:open-parking-lot", ());
                    } else if shortcut == &widget_sc {
                        if let Some(win) = app.get_webview_window("widget") {
                            if win.is_visible().unwrap_or(false) {
                                let _ = win.hide();
                            } else {
                                let _ = win.show();
                            }
                        }
                    }
                })
                .build(),
        )
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .expect("No se pudo resolver app_data_dir");
            let db_path = app_data_dir.join("tymio.db");
            let db = Arc::new(Database::init(&db_path).expect("Error inicializando SQLite"));

            let presets = db.list_presets().expect("Error cargando presets");
            let default_preset = presets
                .into_iter()
                .next()
                .expect("Debe existir al menos un preset por defecto");

            let engine = Arc::new(TimerEngine::new(Arc::clone(&db), default_preset));

            TimerEngine::spawn_ticker(Arc::clone(&engine), app.handle().clone());
            system::tray::setup_tray(app.handle(), Arc::clone(&engine))?;

            let shortcuts = [
                Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyP),
                Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyD),
                Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyW),
            ];
            for sc in shortcuts {
                let _ = app.global_shortcut().register(sc);
            }

            app.manage(AppState { db, engine });
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_timer_snapshot,
            commands::timer_start,
            commands::timer_pause,
            commands::timer_reset,
            commands::timer_skip,
            commands::timer_select_preset,
            commands::timer_select_task,
            commands::list_presets,
            commands::save_preset,
            commands::delete_preset,
            commands::list_subjects,
            commands::create_subject,
            commands::update_subject,
            commands::update_subject_review,
            commands::delete_subject,
            commands::list_tasks,
            commands::create_task,
            commands::update_task,
            commands::delete_task,
            commands::list_recent_sessions,
            commands::list_distractions,
            commands::create_distraction,
            commands::toggle_distraction,
            commands::delete_distraction,
            commands::toggle_widget_window,
            commands::show_main_window,
            commands::list_subject_reviews,
            commands::create_subject_review,
            commands::delete_subject_review,
            commands::export_backup_json,
            commands::import_backup_json,
        ])
        .run(tauri::generate_context!())
        .expect("Error ejecutando Tymio");
}
