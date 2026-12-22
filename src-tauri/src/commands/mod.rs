use std::sync::Arc;

use tauri::{AppHandle, Manager, State};

use crate::db::Database;
use crate::engine::TimerEngine;
use crate::models::{
    CreateDistractionInput, CreateSubjectInput, CreateSubjectReviewInput, CreateTaskInput,
    Distraction, PomodoroPreset, SavePresetInput, StudySession, Subject, SubjectReview, Task,
    TimerSnapshot, TymioBackup, UpdateSubjectInput, UpdateSubjectReviewInput, UpdateTaskInput,
};

pub struct AppState {
    pub db: Arc<Database>,
    pub engine: Arc<TimerEngine>,
}

// --- Timer Commands ---

#[tauri::command]
pub fn get_timer_snapshot(state: State<'_, AppState>) -> TimerSnapshot {
    state.engine.snapshot()
}

#[tauri::command]
pub fn timer_start(app: AppHandle, state: State<'_, AppState>) -> TimerSnapshot {
    state.engine.start_or_resume(&app)
}

#[tauri::command]
pub fn timer_pause(app: AppHandle, state: State<'_, AppState>) -> TimerSnapshot {
    state.engine.pause(&app)
}

#[tauri::command]
pub fn timer_reset(app: AppHandle, state: State<'_, AppState>) -> TimerSnapshot {
    state.engine.reset(&app)
}

#[tauri::command]
pub fn timer_skip(app: AppHandle, state: State<'_, AppState>) -> TimerSnapshot {
    state.engine.skip_phase(&app)
}

#[tauri::command]
pub fn timer_select_preset(
    app: AppHandle,
    state: State<'_, AppState>,
    preset_id: String,
) -> Result<TimerSnapshot, String> {
    let preset = state
        .db
        .get_preset(&preset_id)?
        .ok_or_else(|| "Preset no encontrado".to_string())?;
    Ok(state.engine.set_preset(&app, preset))
}

#[tauri::command]
pub fn timer_select_task(
    app: AppHandle,
    state: State<'_, AppState>,
    task_id: Option<String>,
) -> TimerSnapshot {
    state.engine.set_active_task(&app, task_id)
}

// --- Presets Commands ---

#[tauri::command]
pub fn list_presets(state: State<'_, AppState>) -> Result<Vec<PomodoroPreset>, String> {
    state.db.list_presets()
}

#[tauri::command]
pub fn save_preset(
    state: State<'_, AppState>,
    input: SavePresetInput,
) -> Result<PomodoroPreset, String> {
    state.db.save_preset(input)
}

#[tauri::command]
pub fn delete_preset(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.db.delete_preset(&id)
}

// --- Subjects Commands ---

#[tauri::command]
pub fn list_subjects(state: State<'_, AppState>) -> Result<Vec<Subject>, String> {
    state.db.list_subjects()
}

#[tauri::command]
pub fn create_subject(
    state: State<'_, AppState>,
    input: CreateSubjectInput,
) -> Result<Subject, String> {
    state.db.create_subject(input)
}

#[tauri::command]
pub fn update_subject(
    state: State<'_, AppState>,
    input: UpdateSubjectInput,
) -> Result<Subject, String> {
    state.db.update_subject(input)
}

#[tauri::command]
pub fn update_subject_review(
    state: State<'_, AppState>,
    input: UpdateSubjectReviewInput,
) -> Result<Subject, String> {
    state.db.update_subject_review(input)
}

#[tauri::command]
pub fn delete_subject(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.db.delete_subject(&id)
}

// --- Tasks Commands ---

#[tauri::command]
pub fn list_tasks(state: State<'_, AppState>) -> Result<Vec<Task>, String> {
    state.db.list_tasks()
}

#[tauri::command]
pub fn create_task(state: State<'_, AppState>, input: CreateTaskInput) -> Result<Task, String> {
    state.db.create_task(input)
}

#[tauri::command]
pub fn update_task(state: State<'_, AppState>, input: UpdateTaskInput) -> Result<Task, String> {
    state.db.update_task(input)
}

#[tauri::command]
pub fn delete_task(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.db.delete_task(&id)
}

// --- Sessions Commands ---

#[tauri::command]
pub fn list_recent_sessions(
    state: State<'_, AppState>,
    limit: Option<i64>,
) -> Result<Vec<StudySession>, String> {
    state.db.list_recent_sessions(limit.unwrap_or(50))
}

// --- Distractions (Parking Lot) ---

#[tauri::command]
pub fn list_distractions(state: State<'_, AppState>) -> Result<Vec<Distraction>, String> {
    state.db.list_distractions()
}

#[tauri::command]
pub fn create_distraction(
    state: State<'_, AppState>,
    input: CreateDistractionInput,
) -> Result<Distraction, String> {
    state.db.create_distraction(input)
}

#[tauri::command]
pub fn toggle_distraction(state: State<'_, AppState>, id: String) -> Result<Distraction, String> {
    state.db.toggle_distraction(&id)
}

#[tauri::command]
pub fn delete_distraction(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.db.delete_distraction(&id)
}

// --- Window / Widget Commands ---

#[tauri::command]
pub fn toggle_widget_window(app: AppHandle) -> bool {
    if let Some(win) = app.get_webview_window("widget") {
        let visible = win.is_visible().unwrap_or(false);
        if visible {
            let _ = win.hide();
            return false;
        } else {
            let _ = win.show();
            let _ = win.set_focus();
            return true;
        }
    }
    false
}

#[tauri::command]
pub fn show_main_window(app: AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

// --- Subject Reviews ---

#[tauri::command]
pub fn list_subject_reviews(state: State<'_, AppState>) -> Result<Vec<SubjectReview>, String> {
    state.db.list_subject_reviews()
}

#[tauri::command]
pub fn create_subject_review(
    state: State<'_, AppState>,
    input: CreateSubjectReviewInput,
) -> Result<SubjectReview, String> {
    state.db.create_subject_review(input)
}

#[tauri::command]
pub fn delete_subject_review(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.db.delete_subject_review(&id)
}

// --- Backup (JSON) ---

#[tauri::command]
pub fn export_backup_json(state: State<'_, AppState>) -> Result<TymioBackup, String> {
    state.db.export_backup()
}

#[tauri::command]
pub fn import_backup_json(state: State<'_, AppState>, backup: TymioBackup) -> Result<(), String> {
    state.db.import_backup(backup)
}
