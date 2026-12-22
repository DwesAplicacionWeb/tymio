import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  CreateDistractionInput,
  CreateSubjectInput,
  CreateSubjectReviewInput,
  CreateTaskInput,
  Distraction,
  PhaseCompletedEvent,
  PomodoroPreset,
  ReviewCompletedEvent,
  SavePresetInput,
  StudySession,
  Subject,
  SubjectReview,
  Task,
  TimerSnapshot,
  TymioBackup,
  UpdateSubjectInput,
  UpdateSubjectReviewInput,
  UpdateTaskInput,
} from "../types";
import { getTodayDateISO, sortSubjectsByNextReview } from "../utils/time";

export function isTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__)
  );
}

// Fallback en memoria para poder previsualizar la UI en Vite sin Tauri
const mockPresets: PomodoroPreset[] = [
  {
    id: "preset-classic",
    name: "Clásico 25/5",
    focusMin: 25,
    shortBreakMin: 5,
    longBreakMin: 15,
    cyclesBeforeLong: 4,
    autoStartBreak: false,
    autoStartFocus: false,
    isDefault: true,
  },
  {
    id: "preset-deep",
    name: "Deep Work 50/10",
    focusMin: 50,
    shortBreakMin: 10,
    longBreakMin: 25,
    cyclesBeforeLong: 3,
    autoStartBreak: false,
    autoStartFocus: false,
    isDefault: false,
  },
];

let mockSnapshot: TimerSnapshot = {
  status: "idle",
  phase: "focus",
  remainingSec: 25 * 60,
  totalSec: 25 * 60,
  completedFocusCycles: 0,
  cyclesBeforeLong: 4,
  activePresetId: "preset-classic",
  activeTaskId: null,
};

let mockSubjects: Subject[] = [];
let mockSubjectReviews: SubjectReview[] = [];
let mockTasks: Task[] = [];
let mockSessions: StudySession[] = [];
let mockDistractions: Distraction[] = [];

// Motor web en memoria para previsualización sin Tauri (con sincronización entre pestañas)
const mockTickListeners = new Set<(snap: TimerSnapshot) => void>();
const mockCompleteListeners = new Set<(evt: PhaseCompletedEvent) => void>();
const mockSessionRecordedListeners = new Set<() => void>();
const mockReviewCompletedListeners = new Set<(evt: ReviewCompletedEvent) => void>();
let mockTickerId: number | null = null;
let mockLastTickMs = 0;
let mockElapsedMs = 0;
let mockSessionStartedAt: string | null = null;
let mockWidgetPopup: Window | null = null;

const webChannel =
  typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel("tymio-web-sync")
    : null;

if (webChannel) {
  webChannel.onmessage = (event) => {
    const msg = event.data as
      | { type: "tick"; payload: TimerSnapshot }
      | { type: "complete"; payload: PhaseCompletedEvent }
      | { type: "session-recorded" }
      | { type: "review-completed"; payload: ReviewCompletedEvent }
      | { type: "command"; action: "start" | "pause" | "skip" | "reset" };
    if (msg?.type === "tick") {
      mockSnapshot = msg.payload;
      mockTickListeners.forEach((cb) => cb({ ...mockSnapshot }));
    } else if (msg?.type === "complete") {
      mockCompleteListeners.forEach((cb) => cb(msg.payload));
    } else if (msg?.type === "session-recorded") {
      mockSessionRecordedListeners.forEach((cb) => cb());
    } else if (msg?.type === "review-completed") {
      mockReviewCompletedListeners.forEach((cb) => cb(msg.payload));
    } else if (msg?.type === "command" && typeof window !== "undefined" && !window.opener) {
      if (msg.action === "start") void tauriClient.timerStart();
      if (msg.action === "pause") void tauriClient.timerPause();
      if (msg.action === "skip") void tauriClient.timerSkip();
      if (msg.action === "reset") void tauriClient.timerReset();
    }
  };
}

function recordMockPartialFocusIfNeeded() {
  if (mockSnapshot.status === "idle" || mockSnapshot.phase !== "focus") return;
  const elapsedMs =
    mockSnapshot.status === "running"
      ? mockElapsedMs + (Date.now() - mockLastTickMs)
      : mockElapsedMs;
  const actualSec = Math.floor(elapsedMs / 1000);
  if (actualSec < 120) return;

  const nowIso = new Date().toISOString();
  mockSessions.unshift({
    id: crypto.randomUUID(),
    taskId: mockSnapshot.activeTaskId,
    subjectId: null,
    presetId: mockSnapshot.activePresetId,
    phase: "focus",
    startedAt: mockSessionStartedAt ?? nowIso,
    endedAt: nowIso,
    plannedSec: mockSnapshot.totalSec,
    actualSec,
    status: "abandoned",
  });
  mockSessionRecordedListeners.forEach((cb) => cb());
  webChannel?.postMessage({ type: "session-recorded" });
}

function emitMockTick(broadcast = true) {
  const snap = { ...mockSnapshot };
  mockTickListeners.forEach((cb) => cb(snap));
  if (broadcast) webChannel?.postMessage({ type: "tick", payload: snap });
}

function stopMockTicker() {
  if (mockTickerId !== null) {
    window.clearInterval(mockTickerId);
    mockTickerId = null;
  }
}

function startMockTicker() {
  stopMockTicker();
  mockLastTickMs = Date.now();
  mockTickerId = window.setInterval(() => {
    if (mockSnapshot.status !== "running") return;
    const now = Date.now();
    mockElapsedMs += now - mockLastTickMs;
    mockLastTickMs = now;
    const remaining = Math.max(
      0,
      mockSnapshot.totalSec - Math.floor(mockElapsedMs / 1000),
    );

    if (remaining <= 0) {
      const completedPhase = mockSnapshot.phase;
      const preset =
        mockPresets.find((p) => p.id === mockSnapshot.activePresetId) ??
        mockPresets[0];
      const nowIso = new Date().toISOString();

      let completedReview: ReviewCompletedEvent | null = null;
      if (completedPhase === "focus") {
        if (mockSnapshot.activeTaskId) {
          mockTasks = mockTasks.map((t) => {
            if (t.id !== mockSnapshot.activeTaskId) return t;
            const nextDone = t.donePomodoros + 1;
            const shouldComplete = t.status !== "done" && nextDone >= t.estPomodoros;
            if (shouldComplete && t.isReview && t.subjectId) {
              const today = getTodayDateISO();
              const note = `${t.title} (${nextDone}/${t.estPomodoros} 🍅)`;
              const exists = mockSubjectReviews.some(
                (r) =>
                  r.subjectId === t.subjectId &&
                  r.reviewedAt === today &&
                  r.note === note,
              );
              if (!exists) {
                mockSubjectReviews = [
                  {
                    id: crypto.randomUUID(),
                    subjectId: t.subjectId,
                    reviewedAt: today,
                    note,
                    createdAt: new Date().toISOString(),
                  },
                  ...mockSubjectReviews,
                ];
              }
              mockSubjects = sortSubjectsByNextReview(
                mockSubjects.map((s) =>
                  s.id === t.subjectId ? { ...s, lastReviewedAt: today } : s,
                ),
              );
              completedReview = { subjectId: t.subjectId, taskTitle: t.title };
            }
            return {
              ...t,
              donePomodoros: nextDone,
              status: shouldComplete ? "done" : t.status,
            };
          });
        }
        mockSnapshot.completedFocusCycles += 1;
      }

      mockSessions.unshift({
        id: crypto.randomUUID(),
        taskId: mockSnapshot.activeTaskId,
        subjectId: null,
        presetId: preset.id,
        phase: completedPhase,
        startedAt: mockSessionStartedAt ?? nowIso,
        endedAt: nowIso,
        plannedSec: mockSnapshot.totalSec,
        actualSec: mockSnapshot.totalSec,
        status: "completed",
      });

      const nextPhase =
        completedPhase === "focus"
          ? mockSnapshot.completedFocusCycles % preset.cyclesBeforeLong === 0
            ? "long_break"
            : "short_break"
          : "focus";
      const nextSec =
        (nextPhase === "focus"
          ? preset.focusMin
          : nextPhase === "short_break"
            ? preset.shortBreakMin
            : preset.longBreakMin) * 60;
      const autoStart =
        nextPhase === "focus" ? preset.autoStartFocus : preset.autoStartBreak;

      mockElapsedMs = 0;
      mockLastTickMs = now;
      mockSessionStartedAt = autoStart ? nowIso : null;
      mockSnapshot = {
        ...mockSnapshot,
        phase: nextPhase,
        status: autoStart ? "running" : "idle",
        totalSec: nextSec,
        remainingSec: nextSec,
      };
      if (!autoStart) stopMockTicker();

      emitMockTick();
      const evt: PhaseCompletedEvent = {
        completedPhase,
        nextPhase,
        autoStarted: autoStart,
        taskId: mockSnapshot.activeTaskId,
      };
      mockCompleteListeners.forEach((cb) => cb(evt));
      webChannel?.postMessage({ type: "complete", payload: evt });
      if (completedReview) {
        mockReviewCompletedListeners.forEach((cb) => cb(completedReview!));
        webChannel?.postMessage({
          type: "review-completed",
          payload: completedReview,
        });
      }
      return;
    }

    if (remaining !== mockSnapshot.remainingSec) {
      mockSnapshot = { ...mockSnapshot, remainingSec: remaining };
      emitMockTick();
    }
  }, 250);
}

export const tauriClient = {
  async getTimerSnapshot(): Promise<TimerSnapshot> {
    if (!isTauriRuntime()) return { ...mockSnapshot };
    return invoke("get_timer_snapshot");
  },

  async timerStart(): Promise<TimerSnapshot> {
    if (!isTauriRuntime()) {
      if (window.opener) {
        webChannel?.postMessage({ type: "command", action: "start" });
        return { ...mockSnapshot, status: "running" };
      }
      if (mockSnapshot.status === "idle") {
        mockElapsedMs = 0;
        mockSessionStartedAt = new Date().toISOString();
      }
      mockSnapshot = { ...mockSnapshot, status: "running" };
      startMockTicker();
      emitMockTick();
      return { ...mockSnapshot };
    }
    return invoke("timer_start");
  },

  async timerPause(): Promise<TimerSnapshot> {
    if (!isTauriRuntime()) {
      if (window.opener) {
        webChannel?.postMessage({ type: "command", action: "pause" });
        return { ...mockSnapshot, status: "paused" };
      }
      if (mockSnapshot.status === "running") {
        mockElapsedMs += Date.now() - mockLastTickMs;
      }
      stopMockTicker();
      mockSnapshot = { ...mockSnapshot, status: "paused" };
      emitMockTick();
      return { ...mockSnapshot };
    }
    return invoke("timer_pause");
  },

  async timerReset(): Promise<TimerSnapshot> {
    if (!isTauriRuntime()) {
      if (window.opener) {
        webChannel?.postMessage({ type: "command", action: "reset" });
        return { ...mockSnapshot };
      }
      recordMockPartialFocusIfNeeded();
      stopMockTicker();
      mockElapsedMs = 0;
      mockSessionStartedAt = null;
      mockSnapshot = {
        ...mockSnapshot,
        status: "idle",
        remainingSec: mockSnapshot.totalSec,
      };
      emitMockTick();
      return { ...mockSnapshot };
    }
    return invoke("timer_reset");
  },

  async timerSkip(): Promise<TimerSnapshot> {
    if (!isTauriRuntime()) {
      if (window.opener) {
        webChannel?.postMessage({ type: "command", action: "skip" });
        return { ...mockSnapshot };
      }
      recordMockPartialFocusIfNeeded();
      stopMockTicker();
      mockElapsedMs = 0;
      mockSessionStartedAt = null;
      const preset =
        mockPresets.find((p) => p.id === mockSnapshot.activePresetId) ?? mockPresets[0];
      const nextPhase =
        mockSnapshot.phase === "focus"
          ? (mockSnapshot.completedFocusCycles + 1) % preset.cyclesBeforeLong === 0
            ? "long_break"
            : "short_break"
          : "focus";
      const sec =
        (nextPhase === "focus"
          ? preset.focusMin
          : nextPhase === "short_break"
            ? preset.shortBreakMin
            : preset.longBreakMin) * 60;
      mockSnapshot = {
        ...mockSnapshot,
        phase: nextPhase,
        status: "idle",
        totalSec: sec,
        remainingSec: sec,
      };
      emitMockTick();
      return { ...mockSnapshot };
    }
    return invoke("timer_skip");
  },

  async timerSelectPreset(presetId: string): Promise<TimerSnapshot> {
    if (!isTauriRuntime()) {
      recordMockPartialFocusIfNeeded();
      stopMockTicker();
      mockElapsedMs = 0;
      mockSessionStartedAt = null;
      const preset = mockPresets.find((p) => p.id === presetId) ?? mockPresets[0];
      const sec = preset.focusMin * 60;
      mockSnapshot = {
        ...mockSnapshot,
        activePresetId: preset.id,
        cyclesBeforeLong: preset.cyclesBeforeLong,
        status: "idle",
        totalSec: sec,
        remainingSec: sec,
      };
      emitMockTick();
      return { ...mockSnapshot };
    }
    return invoke("timer_select_preset", { presetId });
  },

  async timerSelectTask(taskId: string | null): Promise<TimerSnapshot> {
    if (!isTauriRuntime()) {
      mockSnapshot = { ...mockSnapshot, activeTaskId: taskId };
      emitMockTick();
      return { ...mockSnapshot };
    }
    return invoke("timer_select_task", { taskId });
  },

  async listPresets(): Promise<PomodoroPreset[]> {
    if (!isTauriRuntime()) return [...mockPresets];
    return invoke("list_presets");
  },

  async savePreset(input: SavePresetInput): Promise<PomodoroPreset> {
    if (!isTauriRuntime()) {
      const existing = input.id ? mockPresets.find((p) => p.id === input.id) : undefined;
      const created: PomodoroPreset = {
        id: input.id ?? crypto.randomUUID(),
        name: input.name,
        focusMin: input.focusMin,
        shortBreakMin: input.shortBreakMin,
        longBreakMin: input.longBreakMin,
        cyclesBeforeLong: input.cyclesBeforeLong,
        autoStartBreak: input.autoStartBreak,
        autoStartFocus: input.autoStartFocus,
        isDefault: existing?.isDefault ?? false,
      };
      const idx = mockPresets.findIndex((p) => p.id === created.id);
      if (idx >= 0) mockPresets[idx] = created;
      else mockPresets.push(created);
      return created;
    }
    return invoke("save_preset", { input });
  },

  async deletePreset(id: string): Promise<void> {
    if (!isTauriRuntime()) {
      const idx = mockPresets.findIndex((p) => p.id === id && !p.isDefault);
      if (idx >= 0) mockPresets.splice(idx, 1);
      return;
    }
    return invoke("delete_preset", { id });
  },

  async listSubjects(): Promise<Subject[]> {
    if (!isTauriRuntime()) return sortSubjectsByNextReview(mockSubjects);
    return invoke("list_subjects");
  },

  async createSubject(input: CreateSubjectInput): Promise<Subject> {
    if (!isTauriRuntime()) {
      const s: Subject = {
        id: crypto.randomUUID(),
        name: input.name,
        color: input.color,
        weeklyGoalMin: input.weeklyGoalMin,
        lastReviewedAt: null,
        nextReviewAt: input.nextReviewAt ?? null,
        archived: false,
        createdAt: new Date().toISOString(),
      };
      mockSubjects = sortSubjectsByNextReview([...mockSubjects, s]);
      return s;
    }
    return invoke("create_subject", { input });
  },

  async updateSubject(input: UpdateSubjectInput): Promise<Subject> {
    if (!isTauriRuntime()) {
      let updated: Subject | undefined;
      mockSubjects = sortSubjectsByNextReview(
        mockSubjects.map((s) => {
          if (s.id !== input.id) return s;
          updated = {
            ...s,
            name: input.name.trim(),
            color: input.color,
            weeklyGoalMin: input.weeklyGoalMin ?? s.weeklyGoalMin,
          };
          return updated;
        }),
      );
      if (!updated) throw new Error("Subject not found");
      return updated;
    }
    return invoke("update_subject", { input });
  },

  async updateSubjectReview(input: UpdateSubjectReviewInput): Promise<Subject> {
    if (!isTauriRuntime()) {
      let updated: Subject | undefined;
      mockSubjects = sortSubjectsByNextReview(
        mockSubjects.map((s) => {
          if (s.id !== input.id) return s;
          updated = {
            ...s,
            lastReviewedAt: input.lastReviewedAt,
            nextReviewAt: input.nextReviewAt,
          };
          return updated;
        }),
      );
      if (!updated) throw new Error("Subject not found");
      return updated;
    }
    return invoke("update_subject_review", { input });
  },

  async deleteSubject(id: string): Promise<void> {
    if (!isTauriRuntime()) {
      mockSubjects = mockSubjects.filter((s) => s.id !== id);
      return;
    }
    return invoke("delete_subject", { id });
  },

  async listTasks(): Promise<Task[]> {
    if (!isTauriRuntime()) return [...mockTasks];
    return invoke("list_tasks");
  },

  async createTask(input: CreateTaskInput): Promise<Task> {
    if (!isTauriRuntime()) {
      const t: Task = {
        id: crypto.randomUUID(),
        subjectId: input.subjectId,
        title: input.title,
        notes: input.notes ?? "",
        priority: input.priority ?? 2,
        estPomodoros: input.estPomodoros,
        donePomodoros: 0,
        status: "todo",
        dueDate: input.dueDate ?? null,
        isReview: Boolean(input.isReview && input.subjectId),
        createdAt: new Date().toISOString(),
      };
      mockTasks = [t, ...mockTasks];
      return t;
    }
    return invoke("create_task", { input });
  },

  async updateTask(input: UpdateTaskInput): Promise<Task> {
    if (!isTauriRuntime()) {
      let updated: Task | undefined;
      mockTasks = mockTasks.map((t) => {
        if (t.id !== input.id) return t;
        updated = {
          ...t,
          subjectId:
            input.subjectId === ""
              ? null
              : input.subjectId !== undefined
                ? input.subjectId
                : t.subjectId,
          title: input.title ?? t.title,
          notes: input.notes ?? t.notes,
          priority: input.priority ?? t.priority,
          estPomodoros: input.estPomodoros ?? t.estPomodoros,
          status: input.status ?? t.status,
          dueDate:
            input.dueDate === ""
              ? null
              : input.dueDate !== undefined
                ? input.dueDate
                : t.dueDate,
          isReview:
            input.subjectId === ""
              ? false
              : input.isReview !== undefined
                ? input.isReview
                : t.isReview,
        };
        return updated;
      });
      if (!updated) throw new Error("Task not found");
      return updated;
    }
    return invoke("update_task", { input });
  },

  async deleteTask(id: string): Promise<void> {
    if (!isTauriRuntime()) {
      mockTasks = mockTasks.filter((t) => t.id !== id);
      return;
    }
    return invoke("delete_task", { id });
  },

  async listRecentSessions(limit = 50): Promise<StudySession[]> {
    if (!isTauriRuntime()) return mockSessions.slice(0, limit);
    return invoke("list_recent_sessions", { limit });
  },

  async onTimerTick(cb: (snap: TimerSnapshot) => void): Promise<UnlistenFn> {
    if (!isTauriRuntime()) {
      mockTickListeners.add(cb);
      return () => {
        mockTickListeners.delete(cb);
      };
    }
    return listen<TimerSnapshot>("timer:tick", (e) => cb(e.payload));
  },

  async onPhaseCompleted(cb: (evt: PhaseCompletedEvent) => void): Promise<UnlistenFn> {
    if (!isTauriRuntime()) {
      mockCompleteListeners.add(cb);
      return () => {
        mockCompleteListeners.delete(cb);
      };
    }
    return listen<PhaseCompletedEvent>("timer:phase-completed", (e) => cb(e.payload));
  },

  async onSessionRecorded(cb: () => void): Promise<UnlistenFn> {
    if (!isTauriRuntime()) {
      mockSessionRecordedListeners.add(cb);
      return () => {
        mockSessionRecordedListeners.delete(cb);
      };
    }
    return listen("timer:session-recorded", () => cb());
  },

  async onReviewCompleted(
    cb: (evt: ReviewCompletedEvent) => void,
  ): Promise<UnlistenFn> {
    if (!isTauriRuntime()) {
      mockReviewCompletedListeners.add(cb);
      return () => {
        mockReviewCompletedListeners.delete(cb);
      };
    }
    return listen<ReviewCompletedEvent>("timer:review-completed", (e) =>
      cb(e.payload),
    );
  },

  async onOpenParkingLot(cb: () => void): Promise<UnlistenFn> {
    if (!isTauriRuntime()) return () => {};
    return listen("ui:open-parking-lot", () => cb());
  },

  async listDistractions(): Promise<Distraction[]> {
    if (!isTauriRuntime()) return [...mockDistractions];
    return invoke("list_distractions");
  },

  async createDistraction(input: CreateDistractionInput): Promise<Distraction> {
    if (!isTauriRuntime()) {
      const d: Distraction = {
        id: crypto.randomUUID(),
        content: input.content.trim(),
        resolved: false,
        createdAt: new Date().toISOString(),
      };
      mockDistractions = [d, ...mockDistractions];
      return d;
    }
    return invoke("create_distraction", { input });
  },

  async toggleDistraction(id: string): Promise<Distraction> {
    if (!isTauriRuntime()) {
      let updated: Distraction | undefined;
      mockDistractions = mockDistractions.map((d) => {
        if (d.id !== id) return d;
        updated = { ...d, resolved: !d.resolved };
        return updated;
      });
      if (!updated) throw new Error("Distraction not found");
      return updated;
    }
    return invoke("toggle_distraction", { id });
  },

  async deleteDistraction(id: string): Promise<void> {
    if (!isTauriRuntime()) {
      mockDistractions = mockDistractions.filter((d) => d.id !== id);
      return;
    }
    return invoke("delete_distraction", { id });
  },

  async toggleWidgetWindow(): Promise<boolean> {
    if (!isTauriRuntime()) {
      if (mockWidgetPopup && !mockWidgetPopup.closed) {
        mockWidgetPopup.close();
        mockWidgetPopup = null;
        return false;
      }
      const popup = window.open(
        "/widget.html",
        "tymio-widget",
        "width=360,height=115,menubar=no,toolbar=no,location=no,status=no",
      );
      if (popup) {
        mockWidgetPopup = popup;
        window.setTimeout(() => emitMockTick(true), 300);
        return true;
      }
      return false;
    }
    return invoke("toggle_widget_window");
  },

  async showMainWindow(): Promise<void> {
    if (!isTauriRuntime()) {
      window.opener?.focus();
      window.focus();
      return;
    }
    return invoke("show_main_window");
  },

  async listSubjectReviews(): Promise<SubjectReview[]> {
    if (!isTauriRuntime()) return [...mockSubjectReviews];
    return invoke("list_subject_reviews");
  },

  async createSubjectReview(
    input: CreateSubjectReviewInput,
  ): Promise<SubjectReview> {
    if (!isTauriRuntime()) {
      const r: SubjectReview = {
        id: crypto.randomUUID(),
        subjectId: input.subjectId,
        reviewedAt: input.reviewedAt,
        note: input.note.trim(),
        createdAt: new Date().toISOString(),
      };
      mockSubjectReviews = [r, ...mockSubjectReviews];
      mockSubjects = sortSubjectsByNextReview(
        mockSubjects.map((s) =>
          s.id === input.subjectId
            ? {
                ...s,
                lastReviewedAt: input.reviewedAt,
                nextReviewAt:
                  input.nextReviewAt !== undefined
                    ? input.nextReviewAt
                    : s.nextReviewAt,
              }
            : s,
        ),
      );
      return r;
    }
    return invoke("create_subject_review", { input });
  },

  async deleteSubjectReview(id: string): Promise<void> {
    if (!isTauriRuntime()) {
      mockSubjectReviews = mockSubjectReviews.filter((r) => r.id !== id);
      return;
    }
    return invoke("delete_subject_review", { id });
  },

  async exportBackupJson(): Promise<TymioBackup> {
    if (!isTauriRuntime()) {
      return {
        version: 1,
        exportedAt: new Date().toISOString(),
        subjects: [...mockSubjects],
        subjectReviews: [...mockSubjectReviews],
        tasks: [...mockTasks],
        presets: [...mockPresets],
        sessions: [...mockSessions],
        distractions: [...mockDistractions],
      };
    }
    return invoke("export_backup_json");
  },

  async importBackupJson(backup: TymioBackup): Promise<void> {
    if (!isTauriRuntime()) {
      mockSubjects = sortSubjectsByNextReview(backup.subjects ?? []);
      mockSubjectReviews = backup.subjectReviews ?? [];
      mockTasks = backup.tasks ?? [];
      mockSessions = backup.sessions ?? [];
      mockDistractions = backup.distractions ?? [];
      if (Array.isArray(backup.presets) && backup.presets.length > 0) {
        mockPresets.splice(0, mockPresets.length, ...backup.presets);
      }
      return;
    }
    return invoke("import_backup_json", { backup });
  },
};
