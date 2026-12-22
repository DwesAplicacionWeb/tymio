import type { StudySession, Subject, Task, TimerPhase } from "../types";

export function formatMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function calcProgress(remainingSec: number, totalSec: number): number {
  if (totalSec <= 0) return 0;
  const elapsed = Math.max(0, totalSec - remainingSec);
  return Math.min(1, elapsed / totalSec);
}

export function phaseLabel(phase: TimerPhase): string {
  switch (phase) {
    case "focus":
      return "Enfoque";
    case "short_break":
      return "Descanso corto";
    case "long_break":
      return "Descanso largo";
  }
}

export function formatMinutesHuman(totalMinutes: number): string {
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export function formatLocalDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getTodayDateISO(): string {
  return formatLocalDateISO(new Date());
}

export function addDaysToDateISO(baseDateISO: string, days: number): string {
  const [y, m, d] = baseDateISO.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function sortSubjectsByNextReview(subjects: Subject[]): Subject[] {
  return [...subjects].sort((a, b) => {
    const aDate = a.nextReviewAt?.trim() || null;
    const bDate = b.nextReviewAt?.trim() || null;
    if (aDate && bDate) {
      const cmp = aDate.localeCompare(bDate);
      if (cmp !== 0) return cmp;
      return a.createdAt.localeCompare(b.createdAt);
    }
    if (aDate && !bDate) return -1;
    if (!aDate && bDate) return 1;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export interface ReviewStatusInfo {
  kind: "overdue" | "today" | "soon" | "upcoming" | "unscheduled";
  label: string;
  diffDays: number | null;
}

export function getReviewStatus(
  nextReviewAt: string | null,
  todayISO: string = getTodayDateISO(),
): ReviewStatusInfo {
  if (
    !nextReviewAt ||
    !/^\d{4}-\d{2}-\d{2}$/.test(nextReviewAt.trim())
  ) {
    return { kind: "unscheduled", label: "Sin fecha", diffDays: null };
  }

  const [ty, tm, td] = todayISO.split("-").map(Number);
  const [ny, nm, nd] = nextReviewAt.trim().split("-").map(Number);
  if (ny < 1900 || ny > 2100) {
    return { kind: "unscheduled", label: "Sin fecha", diffDays: null };
  }
  const todayMs = Date.UTC(ty, tm - 1, td);
  const nextMs = Date.UTC(ny, nm - 1, nd);
  if (Number.isNaN(todayMs) || Number.isNaN(nextMs)) {
    return { kind: "unscheduled", label: "Sin fecha", diffDays: null };
  }
  const diffDays = Math.round((nextMs - todayMs) / 86_400_000);

  if (diffDays < 0) {
    const abs = Math.abs(diffDays);
    return {
      kind: "overdue",
      label: abs === 1 ? "Atrasado 1 día" : `Atrasado ${abs} días`,
      diffDays,
    };
  }
  if (diffDays === 0) {
    return { kind: "today", label: "Repasar hoy", diffDays: 0 };
  }
  if (diffDays === 1) {
    return { kind: "soon", label: "Mañana", diffDays: 1 };
  }
  if (diffDays <= 3) {
    return { kind: "soon", label: `En ${diffDays} días`, diffDays };
  }
  return { kind: "upcoming", label: `En ${diffDays} días`, diffDays };
}

const SEVENTY_TWO_HOURS_MS = 72 * 3600 * 1000;

export function isTaskUrgent72h(
  dueDate: string | null,
  nowMs: number = Date.now(),
): boolean {
  if (!dueDate || !dueDate.trim()) return false;
  const [y, m, d] = dueDate.split("-").map(Number);
  if (!y || !m || !d) return false;
  // Fin del día de la fecha límite en hora local
  const deadlineMs = new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
  return deadlineMs - nowMs < SEVENTY_TWO_HOURS_MS;
}

export function getEffectiveTaskPriority(
  task: Pick<Task, "priority" | "dueDate" | "status">,
  nowMs: number = Date.now(),
): number {
  if (task.status !== "done" && isTaskUrgent72h(task.dueDate, nowMs)) {
    return 3;
  }
  return task.priority;
}

export function sortTasksByPriorityAndDeadline(
  tasks: Task[],
  nowMs: number = Date.now(),
): Task[] {
  return [...tasks].sort((a, b) => {
    const aDone = a.status === "done";
    const bDone = b.status === "done";
    if (aDone !== bDone) return aDone ? 1 : -1;

    const aUrgent = !aDone && isTaskUrgent72h(a.dueDate, nowMs);
    const bUrgent = !bDone && isTaskUrgent72h(b.dueDate, nowMs);
    if (aUrgent !== bUrgent) return aUrgent ? -1 : 1;

    if (aUrgent && bUrgent && a.dueDate && b.dueDate) {
      const cmp = a.dueDate.localeCompare(b.dueDate);
      if (cmp !== 0) return cmp;
    }

    const aPrio = getEffectiveTaskPriority(a, nowMs);
    const bPrio = getEffectiveTaskPriority(b, nowMs);
    if (aPrio !== bPrio) return bPrio - aPrio;

    if (a.dueDate && b.dueDate) {
      const cmp = a.dueDate.localeCompare(b.dueDate);
      if (cmp !== 0) return cmp;
    } else if (a.dueDate && !b.dueDate) {
      return -1;
    } else if (!a.dueDate && b.dueDate) {
      return 1;
    }

    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function isHolidaySeason(date: Date = new Date()): boolean {
  const month = date.getMonth();
  const day = date.getDate();
  return (month === 11 && day >= 15) || (month === 0 && day <= 7);
}

export interface DailyPomodoroStats {
  pomodoros: number;
  formattedPomodoros: string;
  focusMinutes: number;
}

export function calcDailyPomodoroStats(
  sessions: StudySession[],
  todayISO: string = getTodayDateISO(),
): DailyPomodoroStats {
  let rawPomodoros = 0;
  let totalSec = 0;

  for (const s of sessions) {
    if (s.phase !== "focus") continue;
    const endedDate = new Date(s.endedAt);
    if (Number.isNaN(endedDate.getTime())) continue;
    if (formatLocalDateISO(endedDate) !== todayISO) continue;

    if (s.status === "completed") {
      rawPomodoros += 1;
      totalSec += Math.max(0, s.actualSec);
    } else if (s.status === "abandoned") {
      const fraction =
        s.plannedSec > 0 ? Math.min(1, Math.max(0, s.actualSec) / s.plannedSec) : 0;
      rawPomodoros += fraction;
      totalSec += Math.max(0, s.actualSec);
    }
  }

  const pomodoros = Math.round(rawPomodoros * 100) / 100;
  const formattedPomodoros = Number.isInteger(pomodoros)
    ? String(pomodoros)
    : pomodoros.toFixed(2).replace(/\.?0+$/, "");

  return {
    pomodoros,
    formattedPomodoros,
    focusMinutes: Math.round(totalSec / 60),
  };
}
