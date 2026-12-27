import { create } from "zustand";
import { tauriClient } from "../shared/api/tauriClient";
import { getTodayDateISO } from "../shared/utils/time";
import type {
  CreateSubjectInput,
  CreateSubjectReviewInput,
  CreateTaskInput,
  Distraction,
  PomodoroPreset,
  SavePresetInput,
  StudySession,
  Subject,
  SubjectReview,
  Task,
  TaskEstimateReachedEvent,
  TimerSnapshot,
  TymioBackup,
  UpdateSubjectInput,
  UpdateSubjectReviewInput,
  UpdateTaskInput,
} from "../shared/types";

interface TymioStore {
  initialized: boolean;
  snapshot: TimerSnapshot;
  presets: PomodoroPreset[];
  subjects: Subject[];
  subjectReviews: SubjectReview[];
  tasks: Task[];
  sessions: StudySession[];
  distractions: Distraction[];
  selectedSubjectFilter: string | null;
  pendingReviewPrompt: { subjectId: string; taskTitle: string } | null;
  pendingTaskEstimatePrompt: TaskEstimateReachedEvent | null;

  init: () => Promise<void>;
  refreshData: () => Promise<void>;
  setSnapshot: (snapshot: TimerSnapshot) => void;
  setSelectedSubjectFilter: (subjectId: string | null) => void;
  setPendingReviewPrompt: (evt: { subjectId: string; taskTitle: string } | null) => void;
  setPendingTaskEstimatePrompt: (evt: TaskEstimateReachedEvent | null) => void;

  // Timer actions
  startTimer: () => Promise<void>;
  pauseTimer: () => Promise<void>;
  resetTimer: () => Promise<void>;
  skipPhase: () => Promise<void>;
  selectPreset: (presetId: string) => Promise<void>;
  selectActiveTask: (taskId: string | null) => Promise<void>;

  // Presets CRUD
  savePreset: (input: SavePresetInput) => Promise<PomodoroPreset>;
  deletePreset: (id: string) => Promise<void>;

  // Subjects CRUD
  createSubject: (input: CreateSubjectInput) => Promise<Subject>;
  updateSubject: (input: UpdateSubjectInput) => Promise<Subject>;
  updateSubjectReview: (input: UpdateSubjectReviewInput) => Promise<Subject>;
  deleteSubject: (id: string) => Promise<void>;

  // Subject Reviews (history + notes)
  createSubjectReview: (input: CreateSubjectReviewInput) => Promise<SubjectReview>;
  deleteSubjectReview: (id: string) => Promise<void>;

  // Backup
  exportBackup: () => Promise<TymioBackup>;
  importBackup: (backup: TymioBackup) => Promise<void>;

  // Tasks CRUD
  createTask: (input: CreateTaskInput) => Promise<Task>;
  updateTask: (input: UpdateTaskInput) => Promise<Task>;
  deleteTask: (id: string) => Promise<void>;

  // Distractions (Parking Lot)
  createDistraction: (content: string) => Promise<Distraction>;
  toggleDistraction: (id: string) => Promise<void>;
  deleteDistraction: (id: string) => Promise<void>;
}

const initialSnapshot: TimerSnapshot = {
  status: "idle",
  phase: "focus",
  remainingSec: 25 * 60,
  totalSec: 25 * 60,
  completedFocusCycles: 0,
  cyclesBeforeLong: 4,
  activePresetId: "preset-classic",
  activeTaskId: null,
};

export const useTymioStore = create<TymioStore>((set, get) => ({
  initialized: false,
  snapshot: initialSnapshot,
  presets: [],
  subjects: [],
  subjectReviews: [],
  tasks: [],
  sessions: [],
  distractions: [],
  selectedSubjectFilter: null,
  pendingReviewPrompt: null,
  pendingTaskEstimatePrompt: null,

  init: async () => {
    const [
      snapshot,
      presets,
      subjects,
      subjectReviews,
      tasks,
      sessions,
      distractions,
    ] = await Promise.all([
      tauriClient.getTimerSnapshot(),
      tauriClient.listPresets(),
      tauriClient.listSubjects(),
      tauriClient.listSubjectReviews(),
      tauriClient.listTasks(),
      tauriClient.listRecentSessions(50),
      tauriClient.listDistractions(),
    ]);
    set({
      initialized: true,
      snapshot,
      presets,
      subjects,
      subjectReviews,
      tasks,
      sessions,
      distractions,
    });
  },

  refreshData: async () => {
    const [subjects, subjectReviews, tasks, sessions] = await Promise.all([
      tauriClient.listSubjects(),
      tauriClient.listSubjectReviews(),
      tauriClient.listTasks(),
      tauriClient.listRecentSessions(50),
    ]);
    set({ subjects, subjectReviews, tasks, sessions });
  },

  setSnapshot: (snapshot) => set({ snapshot }),

  setSelectedSubjectFilter: (subjectId) => set({ selectedSubjectFilter: subjectId }),

  setPendingReviewPrompt: (evt) => set({ pendingReviewPrompt: evt }),

  setPendingTaskEstimatePrompt: (evt) => set({ pendingTaskEstimatePrompt: evt }),

  startTimer: async () => {
    const snapshot = await tauriClient.timerStart();
    set({ snapshot });
  },

  pauseTimer: async () => {
    const snapshot = await tauriClient.timerPause();
    set({ snapshot });
  },

  resetTimer: async () => {
    const snapshot = await tauriClient.timerReset();
    set({ snapshot });
    await get().refreshData();
  },

  skipPhase: async () => {
    const snapshot = await tauriClient.timerSkip();
    set({ snapshot });
  },

  selectPreset: async (presetId) => {
    const snapshot = await tauriClient.timerSelectPreset(presetId);
    set({ snapshot });
  },

  selectActiveTask: async (taskId) => {
    const snapshot = await tauriClient.timerSelectTask(taskId);
    set({ snapshot });
  },

  savePreset: async (input) => {
    const saved = await tauriClient.savePreset(input);
    const presets = await tauriClient.listPresets();
    set({ presets });
    return saved;
  },

  deletePreset: async (id) => {
    await tauriClient.deletePreset(id);
    const presets = await tauriClient.listPresets();
    set({ presets });
  },

  createSubject: async (input) => {
    const created = await tauriClient.createSubject(input);
    const subjects = await tauriClient.listSubjects();
    set({ subjects });
    return created;
  },

  updateSubject: async (input) => {
    const updated = await tauriClient.updateSubject(input);
    const subjects = await tauriClient.listSubjects();
    set({ subjects });
    return updated;
  },

  updateSubjectReview: async (input) => {
    const updated = await tauriClient.updateSubjectReview(input);
    const subjects = await tauriClient.listSubjects();
    set({ subjects });
    return updated;
  },

  deleteSubject: async (id) => {
    await tauriClient.deleteSubject(id);
    const [subjects, tasks] = await Promise.all([
      tauriClient.listSubjects(),
      tauriClient.listTasks(),
    ]);
    set({
      subjects,
      tasks,
      selectedSubjectFilter:
        get().selectedSubjectFilter === id ? null : get().selectedSubjectFilter,
    });
  },

  createTask: async (input) => {
    const created = await tauriClient.createTask(input);
    const tasks = await tauriClient.listTasks();
    set({ tasks });
    return created;
  },

  updateTask: async (input) => {
    const previous = get().tasks.find((t) => t.id === input.id);
    const updated = await tauriClient.updateTask(input);

    const becameDone =
      previous?.status !== "done" && updated.status === "done";
    if (becameDone && updated.isReview && updated.subjectId) {
      const todayISO = getTodayDateISO();
      const note = updated.title;
      const alreadyExists = get().subjectReviews.some(
        (r) =>
          r.subjectId === updated.subjectId &&
          r.reviewedAt === todayISO &&
          r.note === note,
      );
      if (!alreadyExists) {
        await tauriClient.createSubjectReview({
          subjectId: updated.subjectId,
          reviewedAt: todayISO,
          note,
          pomodoros: updated.donePomodoros > 0 ? updated.donePomodoros : null,
        });
      }
      const [subjects, subjectReviews, tasks] = await Promise.all([
        tauriClient.listSubjects(),
        tauriClient.listSubjectReviews(),
        tauriClient.listTasks(),
      ]);
      set({
        subjects,
        subjectReviews,
        tasks,
        pendingReviewPrompt: {
          subjectId: updated.subjectId,
          taskTitle: updated.title,
        },
      });
      return updated;
    }

    const tasks = await tauriClient.listTasks();
    set({ tasks });
    return updated;
  },

  deleteTask: async (id) => {
    await tauriClient.deleteTask(id);
    if (get().snapshot.activeTaskId === id) {
      await get().selectActiveTask(null);
    }
    const tasks = await tauriClient.listTasks();
    set({ tasks });
  },

  createDistraction: async (content) => {
    const created = await tauriClient.createDistraction({ content });
    const distractions = await tauriClient.listDistractions();
    set({ distractions });
    return created;
  },

  toggleDistraction: async (id) => {
    await tauriClient.toggleDistraction(id);
    const distractions = await tauriClient.listDistractions();
    set({ distractions });
  },

  deleteDistraction: async (id) => {
    await tauriClient.deleteDistraction(id);
    const distractions = await tauriClient.listDistractions();
    set({ distractions });
  },

  createSubjectReview: async (input) => {
    const created = await tauriClient.createSubjectReview(input);
    const [subjects, subjectReviews] = await Promise.all([
      tauriClient.listSubjects(),
      tauriClient.listSubjectReviews(),
    ]);
    set({ subjects, subjectReviews });
    return created;
  },

  deleteSubjectReview: async (id) => {
    await tauriClient.deleteSubjectReview(id);
    const subjectReviews = await tauriClient.listSubjectReviews();
    set({ subjectReviews });
  },

  exportBackup: async () => {
    return tauriClient.exportBackupJson();
  },

  importBackup: async (backup) => {
    await tauriClient.importBackupJson(backup);
    await get().init();
  },
}));
