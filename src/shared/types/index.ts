export type TimerPhase = "focus" | "short_break" | "long_break";
export type TimerStatus = "idle" | "running" | "paused";
export type TaskStatus = "todo" | "in_progress" | "done";

export interface Subject {
  id: string;
  name: string;
  color: string;
  weeklyGoalMin: number;
  lastReviewedAt: string | null;
  nextReviewAt: string | null;
  archived: boolean;
  createdAt: string;
}

export interface CreateSubjectInput {
  name: string;
  color: string;
  weeklyGoalMin: number;
  nextReviewAt?: string | null;
}

export interface UpdateSubjectInput {
  id: string;
  name: string;
  color: string;
  weeklyGoalMin?: number;
}

export interface UpdateSubjectReviewInput {
  id: string;
  lastReviewedAt: string | null;
  nextReviewAt: string | null;
}

export interface SubjectReview {
  id: string;
  subjectId: string;
  reviewedAt: string;
  note: string;
  pomodoros: number | null;
  createdAt: string;
}

export interface CreateSubjectReviewInput {
  subjectId: string;
  reviewedAt: string;
  note: string;
  pomodoros?: number | null;
  nextReviewAt?: string | null;
}

export interface Task {
  id: string;
  subjectId: string | null;
  title: string;
  notes: string;
  priority: number; // 1 = Baja, 2 = Media, 3 = Alta
  estPomodoros: number;
  donePomodoros: number;
  status: TaskStatus;
  dueDate: string | null;
  isReview: boolean;
  createdAt: string;
}

export interface CreateTaskInput {
  subjectId: string | null;
  title: string;
  notes?: string;
  priority?: number;
  estPomodoros: number;
  dueDate?: string | null;
  isReview?: boolean;
}

export interface UpdateTaskInput {
  id: string;
  subjectId?: string | null;
  title?: string;
  notes?: string;
  priority?: number;
  estPomodoros?: number;
  status?: TaskStatus;
  dueDate?: string | null;
  isReview?: boolean;
}

export interface PomodoroPreset {
  id: string;
  name: string;
  focusMin: number;
  shortBreakMin: number;
  longBreakMin: number;
  cyclesBeforeLong: number;
  autoStartBreak: boolean;
  autoStartFocus: boolean;
  isDefault: boolean;
}

export interface SavePresetInput {
  id?: string;
  name: string;
  focusMin: number;
  shortBreakMin: number;
  longBreakMin: number;
  cyclesBeforeLong: number;
  autoStartBreak: boolean;
  autoStartFocus: boolean;
}

export interface StudySession {
  id: string;
  taskId: string | null;
  subjectId: string | null;
  presetId: string | null;
  phase: TimerPhase;
  startedAt: string;
  endedAt: string;
  plannedSec: number;
  actualSec: number;
  status: "completed" | "abandoned";
}

export interface TimerSnapshot {
  status: TimerStatus;
  phase: TimerPhase;
  remainingSec: number;
  totalSec: number;
  completedFocusCycles: number;
  cyclesBeforeLong: number;
  activePresetId: string;
  activeTaskId: string | null;
}

export interface PhaseCompletedEvent {
  completedPhase: TimerPhase;
  nextPhase: TimerPhase;
  autoStarted: boolean;
  taskId: string | null;
}

export interface TaskEstimateReachedEvent {
  taskId: string;
  title: string;
  donePomodoros: number;
  estPomodoros: number;
  isReview: boolean;
  subjectId: string | null;
}

export interface Distraction {
  id: string;
  content: string;
  resolved: boolean;
  createdAt: string;
}

export interface CreateDistractionInput {
  content: string;
}

export interface TymioBackup {
  version: number;
  exportedAt: string;
  subjects: Subject[];
  subjectReviews: SubjectReview[];
  tasks: Task[];
  presets: PomodoroPreset[];
  sessions: StudySession[];
  distractions: Distraction[];
}
