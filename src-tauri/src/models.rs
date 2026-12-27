use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Subject {
    pub id: String,
    pub name: String,
    pub color: String,
    pub weekly_goal_min: i64,
    pub last_reviewed_at: Option<String>,
    pub next_review_at: Option<String>,
    pub archived: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateSubjectInput {
    pub name: String,
    pub color: String,
    pub weekly_goal_min: i64,
    pub next_review_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSubjectInput {
    pub id: String,
    pub name: String,
    pub color: String,
    pub weekly_goal_min: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSubjectReviewInput {
    pub id: String,
    pub last_reviewed_at: Option<String>,
    pub next_review_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SubjectReview {
    pub id: String,
    pub subject_id: String,
    pub reviewed_at: String,
    pub note: String,
    pub pomodoros: Option<f64>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateSubjectReviewInput {
    pub subject_id: String,
    pub reviewed_at: String,
    pub note: String,
    pub pomodoros: Option<f64>,
    pub next_review_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    pub id: String,
    pub subject_id: Option<String>,
    pub title: String,
    pub notes: String,
    pub priority: i64, // 1 = Baja, 2 = Media, 3 = Alta
    pub est_pomodoros: i64,
    pub done_pomodoros: i64,
    pub status: String, // "todo" | "in_progress" | "done"
    pub due_date: Option<String>,
    pub is_review: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateTaskInput {
    pub subject_id: Option<String>,
    pub title: String,
    pub notes: Option<String>,
    pub priority: Option<i64>,
    pub est_pomodoros: i64,
    pub due_date: Option<String>,
    pub is_review: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateTaskInput {
    pub id: String,
    pub subject_id: Option<String>,
    pub title: Option<String>,
    pub notes: Option<String>,
    pub priority: Option<i64>,
    pub est_pomodoros: Option<i64>,
    pub status: Option<String>,
    pub due_date: Option<String>,
    pub is_review: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PomodoroPreset {
    pub id: String,
    pub name: String,
    pub focus_min: i64,
    pub short_break_min: i64,
    pub long_break_min: i64,
    pub cycles_before_long: i64,
    pub auto_start_break: bool,
    pub auto_start_focus: bool,
    pub is_default: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavePresetInput {
    pub id: Option<String>,
    pub name: String,
    pub focus_min: i64,
    pub short_break_min: i64,
    pub long_break_min: i64,
    pub cycles_before_long: i64,
    pub auto_start_break: bool,
    pub auto_start_focus: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StudySession {
    pub id: String,
    pub task_id: Option<String>,
    pub subject_id: Option<String>,
    pub preset_id: Option<String>,
    pub phase: String,
    pub started_at: String,
    pub ended_at: String,
    pub planned_sec: i64,
    pub actual_sec: i64,
    pub status: String, // "completed" | "abandoned"
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TimerPhase {
    Focus,
    ShortBreak,
    LongBreak,
}

impl TimerPhase {
    pub fn as_str(&self) -> &'static str {
        match self {
            TimerPhase::Focus => "focus",
            TimerPhase::ShortBreak => "short_break",
            TimerPhase::LongBreak => "long_break",
        }
    }

    pub fn label_es(&self) -> &'static str {
        match self {
            TimerPhase::Focus => "Enfoque",
            TimerPhase::ShortBreak => "Descanso corto",
            TimerPhase::LongBreak => "Descanso largo",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TimerStatus {
    Idle,
    Running,
    Paused,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimerSnapshot {
    pub status: TimerStatus,
    pub phase: TimerPhase,
    pub remaining_sec: i64,
    pub total_sec: i64,
    pub completed_focus_cycles: i64,
    pub cycles_before_long: i64,
    pub active_preset_id: String,
    pub active_task_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PhaseCompletedEvent {
    pub completed_phase: TimerPhase,
    pub next_phase: TimerPhase,
    pub auto_started: bool,
    pub task_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskEstimateReachedEvent {
    pub task_id: String,
    pub title: String,
    pub done_pomodoros: i64,
    pub est_pomodoros: i64,
    pub is_review: bool,
    pub subject_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Distraction {
    pub id: String,
    pub content: String,
    pub resolved: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateDistractionInput {
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TymioBackup {
    pub version: i64,
    pub exported_at: String,
    pub subjects: Vec<Subject>,
    pub subject_reviews: Vec<SubjectReview>,
    pub tasks: Vec<Task>,
    pub presets: Vec<PomodoroPreset>,
    pub sessions: Vec<StudySession>,
    pub distractions: Vec<Distraction>,
}
