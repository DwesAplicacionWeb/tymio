use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use chrono::Utc;
use tauri::{AppHandle, Emitter, Manager};
use uuid::Uuid;

use crate::db::Database;
use crate::models::{
    PhaseCompletedEvent, PomodoroPreset, ReviewCompletedEvent, StudySession, TimerPhase,
    TimerSnapshot, TimerStatus,
};

struct EngineState {
    status: TimerStatus,
    phase: TimerPhase,
    preset: PomodoroPreset,
    active_task_id: Option<String>,
    completed_focus_cycles: i64,
    total_sec: i64,
    elapsed_before_pause: Duration,
    last_resumed_at: Option<Instant>,
    session_started_at: Option<String>,
}

impl EngineState {
    fn current_elapsed_sec(&self) -> i64 {
        let mut elapsed = self.elapsed_before_pause;
        if self.status == TimerStatus::Running {
            if let Some(started) = self.last_resumed_at {
                elapsed += started.elapsed();
            }
        }
        elapsed.as_secs() as i64
    }

    fn remaining_sec(&self) -> i64 {
        (self.total_sec - self.current_elapsed_sec()).max(0)
    }

    fn snapshot(&self) -> TimerSnapshot {
        TimerSnapshot {
            status: self.status,
            phase: self.phase,
            remaining_sec: self.remaining_sec(),
            total_sec: self.total_sec,
            completed_focus_cycles: self.completed_focus_cycles,
            cycles_before_long: self.preset.cycles_before_long,
            active_preset_id: self.preset.id.clone(),
            active_task_id: self.active_task_id.clone(),
        }
    }

    fn duration_for_phase(preset: &PomodoroPreset, phase: TimerPhase) -> i64 {
        match phase {
            TimerPhase::Focus => preset.focus_min * 60,
            TimerPhase::ShortBreak => preset.short_break_min * 60,
            TimerPhase::LongBreak => preset.long_break_min * 60,
        }
    }
}

pub struct TimerEngine {
    state: Arc<Mutex<EngineState>>,
    db: Arc<Database>,
}

impl TimerEngine {
    pub fn new(db: Arc<Database>, default_preset: PomodoroPreset) -> Self {
        let total_sec = EngineState::duration_for_phase(&default_preset, TimerPhase::Focus);
        let state = EngineState {
            status: TimerStatus::Idle,
            phase: TimerPhase::Focus,
            preset: default_preset,
            active_task_id: None,
            completed_focus_cycles: 0,
            total_sec,
            elapsed_before_pause: Duration::ZERO,
            last_resumed_at: None,
            session_started_at: None,
        };

        Self {
            state: Arc::new(Mutex::new(state)),
            db,
        }
    }

    pub fn spawn_ticker(engine: Arc<Self>, app: AppHandle) {
        std::thread::spawn(move || loop {
            std::thread::sleep(Duration::from_millis(500));
            engine.tick(&app);
        });
    }

    fn tick(&self, app: &AppHandle) {
        let completed_event: Option<(TimerSnapshot, PhaseCompletedEvent, Option<ReviewCompletedEvent>)>;
        let tick_snapshot: Option<TimerSnapshot>;

        {
            let mut st = match self.state.lock() {
                Ok(g) => g,
                Err(_) => return,
            };

            if st.status != TimerStatus::Running {
                return;
            }

            let remaining = st.remaining_sec();
            if remaining <= 0 {
                let (snap, evt, rev_evt) = self.complete_current_phase_locked(&mut st);
                completed_event = Some((snap.clone(), evt, rev_evt));
                tick_snapshot = Some(snap);
            } else {
                completed_event = None;
                tick_snapshot = Some(st.snapshot());
            }
        }

        if let Some(snap) = tick_snapshot {
            let _ = app.emit("timer:tick", &snap);
            Self::update_tray_tooltip(app, &snap);
        }

        if let Some((_snap, evt, rev_evt)) = completed_event {
            let _ = app.emit("timer:phase-completed", &evt);
            if let Some(rev) = rev_evt {
                let _ = app.emit("timer:review-completed", &rev);
            }
        }
    }

    fn complete_current_phase_locked(
        &self,
        st: &mut EngineState,
    ) -> (TimerSnapshot, PhaseCompletedEvent, Option<ReviewCompletedEvent>) {
        let completed_phase = st.phase;
        let now_iso = Utc::now().to_rfc3339();
        let started_iso = st.session_started_at.take().unwrap_or_else(|| now_iso.clone());

        let mut subject_id: Option<String> = None;
        let mut review_completed_evt: Option<ReviewCompletedEvent> = None;
        if completed_phase == TimerPhase::Focus {
            if let Some(ref task_id) = st.active_task_id {
                if let Ok((sid, completed_review)) = self.db.increment_task_pomodoro(task_id) {
                    subject_id = sid;
                    if let Some((rev_sid, task_title)) = completed_review {
                        review_completed_evt = Some(ReviewCompletedEvent {
                            subject_id: rev_sid,
                            task_title,
                        });
                    }
                }
            }
            st.completed_focus_cycles += 1;
        } else if let Some(ref task_id) = st.active_task_id {
            subject_id = self.db.get_task_subject_id(task_id).ok().flatten();
        }

        let session = StudySession {
            id: Uuid::new_v4().to_string(),
            task_id: st.active_task_id.clone(),
            subject_id,
            preset_id: Some(st.preset.id.clone()),
            phase: completed_phase.as_str().to_string(),
            started_at: started_iso,
            ended_at: now_iso,
            planned_sec: st.total_sec,
            actual_sec: st.total_sec,
            status: "completed".to_string(),
        };
        let _ = self.db.record_session(&session);

        let next_phase = match completed_phase {
            TimerPhase::Focus => {
                if st.completed_focus_cycles % st.preset.cycles_before_long == 0 {
                    TimerPhase::LongBreak
                } else {
                    TimerPhase::ShortBreak
                }
            }
            TimerPhase::ShortBreak | TimerPhase::LongBreak => TimerPhase::Focus,
        };

        let auto_start = match next_phase {
            TimerPhase::Focus => st.preset.auto_start_focus,
            TimerPhase::ShortBreak | TimerPhase::LongBreak => st.preset.auto_start_break,
        };

        st.phase = next_phase;
        st.total_sec = EngineState::duration_for_phase(&st.preset, next_phase);
        st.elapsed_before_pause = Duration::ZERO;

        if auto_start {
            st.status = TimerStatus::Running;
            st.last_resumed_at = Some(Instant::now());
            st.session_started_at = Some(Utc::now().to_rfc3339());
        } else {
            st.status = TimerStatus::Idle;
            st.last_resumed_at = None;
            st.session_started_at = None;
        }

        let snap = st.snapshot();
        let evt = PhaseCompletedEvent {
            completed_phase,
            next_phase,
            auto_started: auto_start,
            task_id: st.active_task_id.clone(),
        };
        (snap, evt, review_completed_evt)
    }

    pub fn snapshot(&self) -> TimerSnapshot {
        self.state.lock().unwrap().snapshot()
    }

    pub fn start_or_resume(&self, app: &AppHandle) -> TimerSnapshot {
        let snap = {
            let mut st = self.state.lock().unwrap();
            match st.status {
                TimerStatus::Idle => {
                    st.status = TimerStatus::Running;
                    st.elapsed_before_pause = Duration::ZERO;
                    st.last_resumed_at = Some(Instant::now());
                    st.session_started_at = Some(Utc::now().to_rfc3339());
                }
                TimerStatus::Paused => {
                    st.status = TimerStatus::Running;
                    st.last_resumed_at = Some(Instant::now());
                }
                TimerStatus::Running => {}
            }
            st.snapshot()
        };
        let _ = app.emit("timer:tick", &snap);
        Self::update_tray_tooltip(app, &snap);
        snap
    }

    pub fn pause(&self, app: &AppHandle) -> TimerSnapshot {
        let snap = {
            let mut st = self.state.lock().unwrap();
            if st.status == TimerStatus::Running {
                if let Some(started) = st.last_resumed_at.take() {
                    st.elapsed_before_pause += started.elapsed();
                }
                st.status = TimerStatus::Paused;
            }
            st.snapshot()
        };
        let _ = app.emit("timer:tick", &snap);
        Self::update_tray_tooltip(app, &snap);
        snap
    }

    pub fn toggle_pause_resume(&self, app: &AppHandle) -> TimerSnapshot {
        let status = self.state.lock().unwrap().status;
        if status == TimerStatus::Running {
            self.pause(app)
        } else {
            self.start_or_resume(app)
        }
    }

    fn record_partial_focus_if_needed(&self, st: &mut EngineState) -> bool {
        let actual_sec = st.current_elapsed_sec();
        if st.status != TimerStatus::Idle && actual_sec >= 120 && st.phase == TimerPhase::Focus {
            let now_iso = Utc::now().to_rfc3339();
            let started_iso = st.session_started_at.take().unwrap_or_else(|| now_iso.clone());
            let subject_id = st
                .active_task_id
                .as_ref()
                .and_then(|tid| self.db.get_task_subject_id(tid).ok().flatten());
            let session = StudySession {
                id: Uuid::new_v4().to_string(),
                task_id: st.active_task_id.clone(),
                subject_id,
                preset_id: Some(st.preset.id.clone()),
                phase: st.phase.as_str().to_string(),
                started_at: started_iso,
                ended_at: now_iso,
                planned_sec: st.total_sec,
                actual_sec,
                status: "abandoned".to_string(),
            };
            let _ = self.db.record_session(&session);
            return true;
        }
        false
    }

    pub fn reset(&self, app: &AppHandle) -> TimerSnapshot {
        let (snap, recorded) = {
            let mut st = self.state.lock().unwrap();
            let recorded = self.record_partial_focus_if_needed(&mut st);
            st.status = TimerStatus::Idle;
            st.elapsed_before_pause = Duration::ZERO;
            st.last_resumed_at = None;
            st.session_started_at = None;
            st.total_sec = EngineState::duration_for_phase(&st.preset, st.phase);
            (st.snapshot(), recorded)
        };
        let _ = app.emit("timer:tick", &snap);
        if recorded {
            let _ = app.emit("timer:session-recorded", ());
        }
        Self::update_tray_tooltip(app, &snap);
        snap
    }

    pub fn skip_phase(&self, app: &AppHandle) -> TimerSnapshot {
        let (snap, recorded) = {
            let mut st = self.state.lock().unwrap();
            let recorded = self.record_partial_focus_if_needed(&mut st);
            let next_phase = match st.phase {
                TimerPhase::Focus => {
                    if (st.completed_focus_cycles + 1) % st.preset.cycles_before_long == 0 {
                        TimerPhase::LongBreak
                    } else {
                        TimerPhase::ShortBreak
                    }
                }
                TimerPhase::ShortBreak | TimerPhase::LongBreak => TimerPhase::Focus,
            };
            st.phase = next_phase;
            st.status = TimerStatus::Idle;
            st.elapsed_before_pause = Duration::ZERO;
            st.last_resumed_at = None;
            st.session_started_at = None;
            st.total_sec = EngineState::duration_for_phase(&st.preset, next_phase);
            (st.snapshot(), recorded)
        };
        let _ = app.emit("timer:tick", &snap);
        if recorded {
            let _ = app.emit("timer:session-recorded", ());
        }
        Self::update_tray_tooltip(app, &snap);
        snap
    }

    pub fn set_preset(&self, app: &AppHandle, preset: PomodoroPreset) -> TimerSnapshot {
        let (snap, recorded) = {
            let mut st = self.state.lock().unwrap();
            let recorded = self.record_partial_focus_if_needed(&mut st);
            st.preset = preset;
            st.status = TimerStatus::Idle;
            st.elapsed_before_pause = Duration::ZERO;
            st.last_resumed_at = None;
            st.session_started_at = None;
            st.total_sec = EngineState::duration_for_phase(&st.preset, st.phase);
            (st.snapshot(), recorded)
        };
        let _ = app.emit("timer:tick", &snap);
        if recorded {
            let _ = app.emit("timer:session-recorded", ());
        }
        Self::update_tray_tooltip(app, &snap);
        snap
    }

    pub fn set_active_task(&self, app: &AppHandle, task_id: Option<String>) -> TimerSnapshot {
        let snap = {
            let mut st = self.state.lock().unwrap();
            st.active_task_id = task_id;
            st.snapshot()
        };
        let _ = app.emit("timer:tick", &snap);
        snap
    }

    fn update_tray_tooltip(app: &AppHandle, snap: &TimerSnapshot) {
        if let Some(tray) = app.tray_by_id("main-tray") {
            let mins = snap.remaining_sec / 60;
            let secs = snap.remaining_sec % 60;
            let state_tag = match snap.status {
                TimerStatus::Running => "",
                TimerStatus::Paused => " (Pausado)",
                TimerStatus::Idle => " (Listo)",
            };
            let tip = format!(
                "Tymio — {} {:02}:{:02}{}",
                snap.phase.label_es(),
                mins,
                secs,
                state_tag
            );
            let _ = tray.set_tooltip(Some(&tip));
        }
    }
}
