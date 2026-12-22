use std::path::Path;
use std::sync::Mutex;

use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use uuid::Uuid;

use crate::models::{
    CreateDistractionInput, CreateSubjectInput, CreateSubjectReviewInput, CreateTaskInput,
    Distraction, PomodoroPreset, SavePresetInput, StudySession, Subject, SubjectReview, Task,
    TymioBackup, UpdateSubjectInput, UpdateSubjectReviewInput, UpdateTaskInput,
};

pub struct Database {
    conn: Mutex<Connection>,
}

impl Database {
    pub fn init(db_path: &Path) -> Result<Self, String> {
        if let Some(parent) = db_path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let conn = Connection::open(db_path).map_err(|e| e.to_string())?;
        conn.execute_batch("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;")
            .map_err(|e| e.to_string())?;

        let db = Self {
            conn: Mutex::new(conn),
        };
        db.migrate()?;
        db.seed_defaults()?;
        Ok(db)
    }

    fn migrate(&self) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute_batch(
            r#"
            CREATE TABLE IF NOT EXISTS subjects (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                color TEXT NOT NULL,
                weekly_goal_min INTEGER NOT NULL DEFAULT 300,
                last_reviewed_at TEXT,
                next_review_at TEXT,
                archived INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS tasks (
                id TEXT PRIMARY KEY,
                subject_id TEXT REFERENCES subjects(id) ON DELETE SET NULL,
                title TEXT NOT NULL,
                notes TEXT NOT NULL DEFAULT '',
                priority INTEGER NOT NULL DEFAULT 2,
                est_pomodoros INTEGER NOT NULL DEFAULT 1,
                done_pomodoros INTEGER NOT NULL DEFAULT 0,
                status TEXT NOT NULL DEFAULT 'todo',
                due_date TEXT,
                is_review INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS subject_reviews (
                id TEXT PRIMARY KEY,
                subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
                reviewed_at TEXT NOT NULL,
                note TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS pomodoro_presets (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                focus_min INTEGER NOT NULL,
                short_break_min INTEGER NOT NULL,
                long_break_min INTEGER NOT NULL,
                cycles_before_long INTEGER NOT NULL DEFAULT 4,
                auto_start_break INTEGER NOT NULL DEFAULT 0,
                auto_start_focus INTEGER NOT NULL DEFAULT 0,
                is_default INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS study_sessions (
                id TEXT PRIMARY KEY,
                task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
                subject_id TEXT REFERENCES subjects(id) ON DELETE SET NULL,
                preset_id TEXT REFERENCES pomodoro_presets(id) ON DELETE SET NULL,
                phase TEXT NOT NULL,
                started_at TEXT NOT NULL,
                ended_at TEXT NOT NULL,
                planned_sec INTEGER NOT NULL,
                actual_sec INTEGER NOT NULL,
                status TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS distractions (
                id TEXT PRIMARY KEY,
                content TEXT NOT NULL,
                resolved INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );
            "#,
        )
        .map_err(|e| e.to_string())?;

        Self::ensure_column(&conn, "subjects", "last_reviewed_at", "TEXT")?;
        Self::ensure_column(&conn, "subjects", "next_review_at", "TEXT")?;
        Self::ensure_column(&conn, "tasks", "due_date", "TEXT")?;
        Self::ensure_column(&conn, "tasks", "is_review", "INTEGER NOT NULL DEFAULT 0")?;
        Ok(())
    }

    fn ensure_column(
        conn: &Connection,
        table: &str,
        column: &str,
        col_type: &str,
    ) -> Result<(), String> {
        let mut stmt = conn
            .prepare(&format!("PRAGMA table_info({table})"))
            .map_err(|e| e.to_string())?;
        let exists = stmt
            .query_map([], |r| r.get::<_, String>(1))
            .map_err(|e| e.to_string())?
            .filter_map(Result::ok)
            .any(|name| name == column);
        if !exists {
            conn.execute(
                &format!("ALTER TABLE {table} ADD COLUMN {column} {col_type}"),
                [],
            )
            .map_err(|e| e.to_string())?;
        }
        Ok(())
    }

    fn seed_defaults(&self) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let count: i64 = conn
            .query_row("SELECT COUNT(*) FROM pomodoro_presets", [], |r| r.get(0))
            .map_err(|e| e.to_string())?;

        if count == 0 {
            let defaults = [
                ("preset-classic", "Clásico 25/5", 25, 5, 15, 4, 0, 0, 1),
                ("preset-deep", "Deep Work 50/10", 50, 10, 25, 3, 0, 0, 0),
                ("preset-sprint", "Sprint 15/3", 15, 3, 10, 4, 1, 0, 0),
            ];
            for (id, name, f, sb, lb, cyc, asb, asf, def) in defaults {
                conn.execute(
                    "INSERT INTO pomodoro_presets (id, name, focus_min, short_break_min, long_break_min, cycles_before_long, auto_start_break, auto_start_focus, is_default)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                    params![id, name, f, sb, lb, cyc, asb, asf, def],
                )
                .map_err(|e| e.to_string())?;
            }
        }
        Ok(())
    }

    // --- Presets ---

    pub fn list_presets(&self) -> Result<Vec<PomodoroPreset>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare(
                "SELECT id, name, focus_min, short_break_min, long_break_min, cycles_before_long, auto_start_break, auto_start_focus, is_default
                 FROM pomodoro_presets ORDER BY is_default DESC, focus_min ASC",
            )
            .map_err(|e| e.to_string())?;

        let rows = stmt
            .query_map([], |r| {
                Ok(PomodoroPreset {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    focus_min: r.get(2)?,
                    short_break_min: r.get(3)?,
                    long_break_min: r.get(4)?,
                    cycles_before_long: r.get(5)?,
                    auto_start_break: r.get::<_, i64>(6)? != 0,
                    auto_start_focus: r.get::<_, i64>(7)? != 0,
                    is_default: r.get::<_, i64>(8)? != 0,
                })
            })
            .map_err(|e| e.to_string())?;

        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    pub fn get_preset(&self, id: &str) -> Result<Option<PomodoroPreset>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.query_row(
            "SELECT id, name, focus_min, short_break_min, long_break_min, cycles_before_long, auto_start_break, auto_start_focus, is_default
             FROM pomodoro_presets WHERE id = ?1",
            params![id],
            |r| {
                Ok(PomodoroPreset {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    focus_min: r.get(2)?,
                    short_break_min: r.get(3)?,
                    long_break_min: r.get(4)?,
                    cycles_before_long: r.get(5)?,
                    auto_start_break: r.get::<_, i64>(6)? != 0,
                    auto_start_focus: r.get::<_, i64>(7)? != 0,
                    is_default: r.get::<_, i64>(8)? != 0,
                })
            },
        )
        .optional()
        .map_err(|e| e.to_string())
    }

    pub fn save_preset(&self, input: SavePresetInput) -> Result<PomodoroPreset, String> {
        let id = input.id.unwrap_or_else(|| Uuid::new_v4().to_string());
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO pomodoro_presets (id, name, focus_min, short_break_min, long_break_min, cycles_before_long, auto_start_break, auto_start_focus, is_default)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 0)
             ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                focus_min = excluded.focus_min,
                short_break_min = excluded.short_break_min,
                long_break_min = excluded.long_break_min,
                cycles_before_long = excluded.cycles_before_long,
                auto_start_break = excluded.auto_start_break,
                auto_start_focus = excluded.auto_start_focus",
            params![
                id,
                input.name.trim(),
                input.focus_min.clamp(1, 180),
                input.short_break_min.clamp(1, 60),
                input.long_break_min.clamp(1, 90),
                input.cycles_before_long.clamp(1, 12),
                if input.auto_start_break { 1 } else { 0 },
                if input.auto_start_focus { 1 } else { 0 },
            ],
        )
        .map_err(|e| e.to_string())?;

        drop(conn);
        self.get_preset(&id)?
            .ok_or_else(|| "Error al recuperar el preset guardado".to_string())
    }

    pub fn delete_preset(&self, id: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "DELETE FROM pomodoro_presets WHERE id = ?1 AND is_default = 0",
            params![id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    // --- Subjects ---

    pub fn list_subjects(&self) -> Result<Vec<Subject>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare(
                "SELECT id, name, color, weekly_goal_min, last_reviewed_at, next_review_at, archived, created_at
                 FROM subjects
                 WHERE archived = 0
                 ORDER BY CASE WHEN next_review_at IS NULL OR next_review_at = '' THEN 1 ELSE 0 END ASC, next_review_at ASC, created_at ASC",
            )
            .map_err(|e| e.to_string())?;

        let rows = stmt
            .query_map([], |r| {
                Ok(Subject {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    color: r.get(2)?,
                    weekly_goal_min: r.get(3)?,
                    last_reviewed_at: r.get(4)?,
                    next_review_at: r.get(5)?,
                    archived: r.get::<_, i64>(6)? != 0,
                    created_at: r.get(7)?,
                })
            })
            .map_err(|e| e.to_string())?;

        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    pub fn create_subject(&self, input: CreateSubjectInput) -> Result<Subject, String> {
        let next_review_at = input
            .next_review_at
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());
        let subject = Subject {
            id: Uuid::new_v4().to_string(),
            name: input.name.trim().to_string(),
            color: input.color,
            weekly_goal_min: input.weekly_goal_min.max(0),
            last_reviewed_at: None,
            next_review_at,
            archived: false,
            created_at: Utc::now().to_rfc3339(),
        };
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO subjects (id, name, color, weekly_goal_min, last_reviewed_at, next_review_at, archived, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, ?7)",
            params![
                subject.id,
                subject.name,
                subject.color,
                subject.weekly_goal_min,
                subject.last_reviewed_at,
                subject.next_review_at,
                subject.created_at
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(subject)
    }

    pub fn update_subject_review(&self, input: UpdateSubjectReviewInput) -> Result<Subject, String> {
        let last_reviewed_at = input
            .last_reviewed_at
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());
        let next_review_at = input
            .next_review_at
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());

        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "UPDATE subjects SET
                last_reviewed_at = ?2,
                next_review_at = ?3
             WHERE id = ?1",
            params![input.id, last_reviewed_at, next_review_at],
        )
        .map_err(|e| e.to_string())?;

        conn.query_row(
            "SELECT id, name, color, weekly_goal_min, last_reviewed_at, next_review_at, archived, created_at
             FROM subjects WHERE id = ?1",
            params![input.id],
            |r| {
                Ok(Subject {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    color: r.get(2)?,
                    weekly_goal_min: r.get(3)?,
                    last_reviewed_at: r.get(4)?,
                    next_review_at: r.get(5)?,
                    archived: r.get::<_, i64>(6)? != 0,
                    created_at: r.get(7)?,
                })
            },
        )
        .map_err(|e| e.to_string())
    }

    pub fn update_subject(&self, input: UpdateSubjectInput) -> Result<Subject, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "UPDATE subjects SET
                name = ?2,
                color = ?3,
                weekly_goal_min = COALESCE(?4, weekly_goal_min)
             WHERE id = ?1",
            params![
                input.id,
                input.name.trim(),
                input.color,
                input.weekly_goal_min.map(|m| m.max(0))
            ],
        )
        .map_err(|e| e.to_string())?;

        conn.query_row(
            "SELECT id, name, color, weekly_goal_min, last_reviewed_at, next_review_at, archived, created_at
             FROM subjects WHERE id = ?1",
            params![input.id],
            |r| {
                Ok(Subject {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    color: r.get(2)?,
                    weekly_goal_min: r.get(3)?,
                    last_reviewed_at: r.get(4)?,
                    next_review_at: r.get(5)?,
                    archived: r.get::<_, i64>(6)? != 0,
                    created_at: r.get(7)?,
                })
            },
        )
        .map_err(|e| e.to_string())
    }

    pub fn delete_subject(&self, id: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM subjects WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    // --- Subject Reviews ---

    pub fn list_subject_reviews(&self) -> Result<Vec<SubjectReview>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare(
                "SELECT id, subject_id, reviewed_at, note, created_at
                 FROM subject_reviews
                 ORDER BY reviewed_at DESC, created_at DESC",
            )
            .map_err(|e| e.to_string())?;

        let rows = stmt
            .query_map([], |r| {
                Ok(SubjectReview {
                    id: r.get(0)?,
                    subject_id: r.get(1)?,
                    reviewed_at: r.get(2)?,
                    note: r.get(3)?,
                    created_at: r.get(4)?,
                })
            })
            .map_err(|e| e.to_string())?;

        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    pub fn create_subject_review(
        &self,
        input: CreateSubjectReviewInput,
    ) -> Result<SubjectReview, String> {
        let review = SubjectReview {
            id: Uuid::new_v4().to_string(),
            subject_id: input.subject_id.clone(),
            reviewed_at: input.reviewed_at.trim().to_string(),
            note: input.note.trim().to_string(),
            created_at: Utc::now().to_rfc3339(),
        };
        let next_review_at = input
            .next_review_at
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());

        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO subject_reviews (id, subject_id, reviewed_at, note, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![
                review.id,
                review.subject_id,
                review.reviewed_at,
                review.note,
                review.created_at
            ],
        )
        .map_err(|e| e.to_string())?;

        if next_review_at.is_some() {
            conn.execute(
                "UPDATE subjects SET last_reviewed_at = ?2, next_review_at = ?3 WHERE id = ?1",
                params![review.subject_id, review.reviewed_at, next_review_at],
            )
            .map_err(|e| e.to_string())?;
        } else {
            conn.execute(
                "UPDATE subjects SET last_reviewed_at = ?2 WHERE id = ?1",
                params![review.subject_id, review.reviewed_at],
            )
            .map_err(|e| e.to_string())?;
        }

        Ok(review)
    }

    pub fn delete_subject_review(&self, id: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM subject_reviews WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    // --- Tasks ---

    pub fn list_tasks(&self) -> Result<Vec<Task>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare(
                "SELECT id, subject_id, title, notes, priority, est_pomodoros, done_pomodoros, status, due_date, is_review, created_at
                 FROM tasks
                 ORDER BY CASE status WHEN 'in_progress' THEN 0 WHEN 'todo' THEN 1 ELSE 2 END, priority DESC, created_at DESC",
            )
            .map_err(|e| e.to_string())?;

        let rows = stmt
            .query_map([], |r| {
                Ok(Task {
                    id: r.get(0)?,
                    subject_id: r.get(1)?,
                    title: r.get(2)?,
                    notes: r.get(3)?,
                    priority: r.get(4)?,
                    est_pomodoros: r.get(5)?,
                    done_pomodoros: r.get(6)?,
                    status: r.get(7)?,
                    due_date: r.get(8)?,
                    is_review: r.get::<_, i64>(9)? != 0,
                    created_at: r.get(10)?,
                })
            })
            .map_err(|e| e.to_string())?;

        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    pub fn create_task(&self, input: CreateTaskInput) -> Result<Task, String> {
        let due_date = input
            .due_date
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());
        let is_review = input.is_review.unwrap_or(false) && input.subject_id.is_some();
        let task = Task {
            id: Uuid::new_v4().to_string(),
            subject_id: input.subject_id,
            title: input.title.trim().to_string(),
            notes: input.notes.unwrap_or_default(),
            priority: input.priority.unwrap_or(2).clamp(1, 3),
            est_pomodoros: input.est_pomodoros.clamp(1, 20),
            done_pomodoros: 0,
            status: "todo".to_string(),
            due_date,
            is_review,
            created_at: Utc::now().to_rfc3339(),
        };
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO tasks (id, subject_id, title, notes, priority, est_pomodoros, done_pomodoros, status, due_date, is_review, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, ?7, ?8, ?9, ?10)",
            params![
                task.id,
                task.subject_id,
                task.title,
                task.notes,
                task.priority,
                task.est_pomodoros,
                task.status,
                task.due_date,
                if task.is_review { 1 } else { 0 },
                task.created_at
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(task)
    }

    pub fn update_task(&self, input: UpdateTaskInput) -> Result<Task, String> {
        let clear_subject = matches!(input.subject_id.as_deref(), Some(""));
        let subject_id_val = input.subject_id.filter(|s| !s.is_empty());
        let clear_due = matches!(input.due_date.as_deref(), Some(""));
        let due_date_val = input
            .due_date
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());
        let is_review_val = input.is_review.map(|b| if b { 1i64 } else { 0i64 });
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "UPDATE tasks SET
                subject_id = CASE WHEN ?9 = 1 THEN NULL ELSE COALESCE(?2, subject_id) END,
                title = COALESCE(?3, title),
                notes = COALESCE(?4, notes),
                priority = COALESCE(?5, priority),
                est_pomodoros = COALESCE(?6, est_pomodoros),
                status = COALESCE(?7, status),
                due_date = CASE WHEN ?10 = 1 THEN NULL ELSE COALESCE(?8, due_date) END,
                is_review = CASE WHEN ?9 = 1 THEN 0 ELSE COALESCE(?11, is_review) END
             WHERE id = ?1",
            params![
                input.id,
                subject_id_val,
                input.title,
                input.notes,
                input.priority,
                input.est_pomodoros,
                input.status,
                due_date_val,
                if clear_subject { 1 } else { 0 },
                if clear_due { 1 } else { 0 },
                is_review_val
            ],
        )
        .map_err(|e| e.to_string())?;

        conn.query_row(
            "SELECT id, subject_id, title, notes, priority, est_pomodoros, done_pomodoros, status, due_date, is_review, created_at
             FROM tasks WHERE id = ?1",
            params![input.id],
            |r| {
                Ok(Task {
                    id: r.get(0)?,
                    subject_id: r.get(1)?,
                    title: r.get(2)?,
                    notes: r.get(3)?,
                    priority: r.get(4)?,
                    est_pomodoros: r.get(5)?,
                    done_pomodoros: r.get(6)?,
                    status: r.get(7)?,
                    due_date: r.get(8)?,
                    is_review: r.get::<_, i64>(9)? != 0,
                    created_at: r.get(10)?,
                })
            },
        )
        .map_err(|e| e.to_string())
    }

    pub fn delete_task(&self, id: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM tasks WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn increment_task_pomodoro(
        &self,
        task_id: &str,
    ) -> Result<(Option<String>, Option<(String, String)>), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "UPDATE tasks SET done_pomodoros = done_pomodoros + 1 WHERE id = ?1",
            params![task_id],
        )
        .map_err(|e| e.to_string())?;

        let row: Option<(Option<String>, String, i64, i64, String, bool)> = conn
            .query_row(
                "SELECT subject_id, title, est_pomodoros, done_pomodoros, status, is_review
                 FROM tasks WHERE id = ?1",
                params![task_id],
                |r| {
                    Ok((
                        r.get(0)?,
                        r.get(1)?,
                        r.get(2)?,
                        r.get(3)?,
                        r.get(4)?,
                        r.get::<_, i64>(5)? != 0,
                    ))
                },
            )
            .optional()
            .map_err(|e| e.to_string())?;

        let Some((subject_id, title, est, done, status, is_review)) = row else {
            return Ok((None, None));
        };

        let mut completed_review: Option<(String, String)> = None;
        if status != "done" && done >= est {
            conn.execute(
                "UPDATE tasks SET status = 'done' WHERE id = ?1",
                params![task_id],
            )
            .map_err(|e| e.to_string())?;

            if is_review {
                if let Some(ref sid) = subject_id {
                    let today = chrono::Local::now().format("%Y-%m-%d").to_string();
                    let note = format!("{title} ({done}/{est} 🍅)");
                    let exists: i64 = conn
                        .query_row(
                            "SELECT COUNT(*) FROM subject_reviews WHERE subject_id = ?1 AND reviewed_at = ?2 AND note = ?3",
                            params![sid, today, note],
                            |r| r.get(0),
                        )
                        .unwrap_or(0);
                    if exists == 0 {
                        let _ = conn.execute(
                            "INSERT INTO subject_reviews (id, subject_id, reviewed_at, note, created_at)
                             VALUES (?1, ?2, ?3, ?4, ?5)",
                            params![Uuid::new_v4().to_string(), sid, today, note, Utc::now().to_rfc3339()],
                        );
                    }
                    let _ = conn.execute(
                        "UPDATE subjects SET last_reviewed_at = ?2 WHERE id = ?1",
                        params![sid, today],
                    );
                    completed_review = Some((sid.clone(), title));
                }
            }
        }

        Ok((subject_id, completed_review))
    }

    pub fn get_task_subject_id(&self, task_id: &str) -> Result<Option<String>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.query_row(
            "SELECT subject_id FROM tasks WHERE id = ?1",
            params![task_id],
            |r| r.get(0),
        )
        .optional()
        .map_err(|e| e.to_string())
        .map(|opt| opt.flatten())
    }

    // --- Sessions ---

    pub fn record_session(&self, session: &StudySession) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO study_sessions (id, task_id, subject_id, preset_id, phase, started_at, ended_at, planned_sec, actual_sec, status)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            params![
                session.id,
                session.task_id,
                session.subject_id,
                session.preset_id,
                session.phase,
                session.started_at,
                session.ended_at,
                session.planned_sec,
                session.actual_sec,
                session.status
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_recent_sessions(&self, limit: i64) -> Result<Vec<StudySession>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare(
                "SELECT id, task_id, subject_id, preset_id, phase, started_at, ended_at, planned_sec, actual_sec, status
                 FROM study_sessions ORDER BY ended_at DESC LIMIT ?1",
            )
            .map_err(|e| e.to_string())?;

        let rows = stmt
            .query_map(params![limit], |r| {
                Ok(StudySession {
                    id: r.get(0)?,
                    task_id: r.get(1)?,
                    subject_id: r.get(2)?,
                    preset_id: r.get(3)?,
                    phase: r.get(4)?,
                    started_at: r.get(5)?,
                    ended_at: r.get(6)?,
                    planned_sec: r.get(7)?,
                    actual_sec: r.get(8)?,
                    status: r.get(9)?,
                })
            })
            .map_err(|e| e.to_string())?;

        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    // --- Distractions (Parking Lot) ---

    pub fn list_distractions(&self) -> Result<Vec<Distraction>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare(
                "SELECT id, content, resolved, created_at
                 FROM distractions ORDER BY resolved ASC, created_at DESC",
            )
            .map_err(|e| e.to_string())?;

        let rows = stmt
            .query_map([], |r| {
                Ok(Distraction {
                    id: r.get(0)?,
                    content: r.get(1)?,
                    resolved: r.get::<_, i64>(2)? != 0,
                    created_at: r.get(3)?,
                })
            })
            .map_err(|e| e.to_string())?;

        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    pub fn create_distraction(&self, input: CreateDistractionInput) -> Result<Distraction, String> {
        let item = Distraction {
            id: Uuid::new_v4().to_string(),
            content: input.content.trim().to_string(),
            resolved: false,
            created_at: Utc::now().to_rfc3339(),
        };
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO distractions (id, content, resolved, created_at) VALUES (?1, ?2, 0, ?3)",
            params![item.id, item.content, item.created_at],
        )
        .map_err(|e| e.to_string())?;
        Ok(item)
    }

    pub fn toggle_distraction(&self, id: &str) -> Result<Distraction, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "UPDATE distractions SET resolved = CASE WHEN resolved = 0 THEN 1 ELSE 0 END WHERE id = ?1",
            params![id],
        )
        .map_err(|e| e.to_string())?;

        conn.query_row(
            "SELECT id, content, resolved, created_at FROM distractions WHERE id = ?1",
            params![id],
            |r| {
                Ok(Distraction {
                    id: r.get(0)?,
                    content: r.get(1)?,
                    resolved: r.get::<_, i64>(2)? != 0,
                    created_at: r.get(3)?,
                })
            },
        )
        .map_err(|e| e.to_string())
    }

    pub fn delete_distraction(&self, id: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM distractions WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    // --- Backup (JSON Export / Import) ---

    pub fn export_backup(&self) -> Result<TymioBackup, String> {
        Ok(TymioBackup {
            version: 1,
            exported_at: Utc::now().to_rfc3339(),
            subjects: self.list_subjects()?,
            subject_reviews: self.list_subject_reviews()?,
            tasks: self.list_tasks()?,
            presets: self.list_presets()?,
            sessions: self.list_recent_sessions(5000)?,
            distractions: self.list_distractions()?,
        })
    }

    pub fn import_backup(&self, backup: TymioBackup) -> Result<(), String> {
        let mut conn = self.conn.lock().map_err(|e| e.to_string())?;
        let tx = conn.transaction().map_err(|e| e.to_string())?;

        for p in backup.presets {
            tx.execute(
                "INSERT OR REPLACE INTO pomodoro_presets (id, name, focus_min, short_break_min, long_break_min, cycles_before_long, auto_start_break, auto_start_focus, is_default)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                params![
                    p.id,
                    p.name,
                    p.focus_min,
                    p.short_break_min,
                    p.long_break_min,
                    p.cycles_before_long,
                    if p.auto_start_break { 1 } else { 0 },
                    if p.auto_start_focus { 1 } else { 0 },
                    if p.is_default { 1 } else { 0 }
                ],
            )
            .map_err(|e| e.to_string())?;
        }

        for s in backup.subjects {
            tx.execute(
                "INSERT OR REPLACE INTO subjects (id, name, color, weekly_goal_min, last_reviewed_at, next_review_at, archived, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                params![
                    s.id,
                    s.name,
                    s.color,
                    s.weekly_goal_min,
                    s.last_reviewed_at,
                    s.next_review_at,
                    if s.archived { 1 } else { 0 },
                    s.created_at
                ],
            )
            .map_err(|e| e.to_string())?;
        }

        for r in backup.subject_reviews {
            tx.execute(
                "INSERT OR REPLACE INTO subject_reviews (id, subject_id, reviewed_at, note, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5)",
                params![r.id, r.subject_id, r.reviewed_at, r.note, r.created_at],
            )
            .map_err(|e| e.to_string())?;
        }

        for t in backup.tasks {
            tx.execute(
                "INSERT OR REPLACE INTO tasks (id, subject_id, title, notes, priority, est_pomodoros, done_pomodoros, status, due_date, is_review, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
                params![
                    t.id,
                    t.subject_id,
                    t.title,
                    t.notes,
                    t.priority,
                    t.est_pomodoros,
                    t.done_pomodoros,
                    t.status,
                    t.due_date,
                    if t.is_review { 1 } else { 0 },
                    t.created_at
                ],
            )
            .map_err(|e| e.to_string())?;
        }

        for ss in backup.sessions {
            tx.execute(
                "INSERT OR REPLACE INTO study_sessions (id, task_id, subject_id, preset_id, phase, started_at, ended_at, planned_sec, actual_sec, status)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
                params![
                    ss.id,
                    ss.task_id,
                    ss.subject_id,
                    ss.preset_id,
                    ss.phase,
                    ss.started_at,
                    ss.ended_at,
                    ss.planned_sec,
                    ss.actual_sec,
                    ss.status
                ],
            )
            .map_err(|e| e.to_string())?;
        }

        for d in backup.distractions {
            tx.execute(
                "INSERT OR REPLACE INTO distractions (id, content, resolved, created_at)
                 VALUES (?1, ?2, ?3, ?4)",
                params![d.id, d.content, if d.resolved { 1 } else { 0 }, d.created_at],
            )
            .map_err(|e| e.to_string())?;
        }

        tx.commit().map_err(|e| e.to_string())?;
        Ok(())
    }
}
