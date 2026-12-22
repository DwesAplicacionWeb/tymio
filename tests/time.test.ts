import { describe, expect, it } from "vitest";
import {
  addDaysToDateISO,
  calcDailyPomodoroStats,
  calcProgress,
  formatMinutesHuman,
  formatMMSS,
  getEffectiveTaskPriority,
  getReviewStatus,
  isHolidaySeason,
  isTaskUrgent72h,
  phaseLabel,
  sortSubjectsByNextReview,
  sortTasksByPriorityAndDeadline,
} from "../src/shared/utils/time";
import type { StudySession, Subject, Task } from "../src/shared/types";

describe("time utils", () => {
  it("formats seconds as MM:SS", () => {
    expect(formatMMSS(1500)).toBe("25:00");
    expect(formatMMSS(65)).toBe("01:05");
    expect(formatMMSS(0)).toBe("00:00");
    expect(formatMMSS(-10)).toBe("00:00");
  });

  it("calculates progress between 0 and 1", () => {
    expect(calcProgress(1500, 1500)).toBe(0);
    expect(calcProgress(750, 1500)).toBe(0.5);
    expect(calcProgress(0, 1500)).toBe(1);
    expect(calcProgress(10, 0)).toBe(0);
  });

  it("returns localized phase labels", () => {
    expect(phaseLabel("focus")).toBe("Enfoque");
    expect(phaseLabel("short_break")).toBe("Descanso corto");
    expect(phaseLabel("long_break")).toBe("Descanso largo");
  });

  it("formats human-readable minutes", () => {
    expect(formatMinutesHuman(45)).toBe("45 min");
    expect(formatMinutesHuman(60)).toBe("1h");
    expect(formatMinutesHuman(95)).toBe("1h 35m");
  });
});

describe("subject review scheduling", () => {
  it("adds days to an ISO date", () => {
    expect(addDaysToDateISO("2026-12-19", 3)).toBe("2026-12-22");
    expect(addDaysToDateISO("2026-12-30", 3)).toBe("2027-01-02");
  });

  it("sorts subjects by nearest nextReviewAt with unscheduled last", () => {
    const mk = (id: string, nextReviewAt: string | null, createdAt: string): Subject => ({
      id,
      name: id,
      color: "#f43f5e",
      weeklyGoalMin: 300,
      lastReviewedAt: null,
      nextReviewAt,
      archived: false,
      createdAt,
    });

    const sorted = sortSubjectsByNextReview([
      mk("sin-fecha", null, "2026-12-01T10:00:00Z"),
      mk("lejana", "2026-12-28", "2026-12-02T10:00:00Z"),
      mk("atrasada", "2026-12-17", "2026-12-03T10:00:00Z"),
      mk("hoy", "2026-12-19", "2026-12-04T10:00:00Z"),
    ]);

    expect(sorted.map((s) => s.id)).toEqual([
      "atrasada",
      "hoy",
      "lejana",
      "sin-fecha",
    ]);
  });

  it("computes review status labels accurately", () => {
    expect(getReviewStatus("2026-12-17", "2026-12-19")).toEqual({
      kind: "overdue",
      label: "Atrasado 2 días",
      diffDays: -2,
    });
    expect(getReviewStatus("2026-12-19", "2026-12-19")).toEqual({
      kind: "today",
      label: "Repasar hoy",
      diffDays: 0,
    });
    expect(getReviewStatus("2026-12-20", "2026-12-19")).toEqual({
      kind: "soon",
      label: "Mañana",
      diffDays: 1,
    });
    expect(getReviewStatus(null, "2026-12-19")).toEqual({
      kind: "unscheduled",
      label: "Sin fecha",
      diffDays: null,
    });
    expect(getReviewStatus("0020-12-19", "2026-12-19")).toEqual({
      kind: "unscheduled",
      label: "Sin fecha",
      diffDays: null,
    });
    expect(getReviewStatus("invalid", "2026-12-19")).toEqual({
      kind: "unscheduled",
      label: "Sin fecha",
      diffDays: null,
    });
  });
});

describe("daily pomodoro stats with fractions", () => {
  it("sums completed and partial focus sessions for today only", () => {
    const todayLocal = new Date(2026, 11, 22, 14, 0, 0).toISOString();
    const yesterdayLocal = new Date(2026, 11, 21, 14, 0, 0).toISOString();
    const mkSession = (
      id: string,
      phase: StudySession["phase"],
      status: StudySession["status"],
      plannedSec: number,
      actualSec: number,
      endedAt: string,
    ): StudySession => ({
      id,
      taskId: null,
      subjectId: null,
      presetId: "preset-classic",
      phase,
      startedAt: endedAt,
      endedAt,
      plannedSec,
      actualSec,
      status,
    });

    const stats = calcDailyPomodoroStats(
      [
        mkSession("1", "focus", "completed", 1500, 1500, todayLocal), // +1.0 (25m)
        mkSession("2", "focus", "abandoned", 1500, 750, todayLocal), // +0.5 (12.5m)
        mkSession("3", "short_break", "completed", 300, 300, todayLocal), // ignored
        mkSession("4", "focus", "completed", 1500, 1500, yesterdayLocal), // ignored
      ],
      "2026-12-22",
    );

    expect(stats.pomodoros).toBe(1.5);
    expect(stats.formattedPomodoros).toBe("1.5");
    expect(stats.focusMinutes).toBe(38);
  });

  it("formats whole numbers without decimals", () => {
    const todayLocal = new Date(2026, 11, 22, 14, 0, 0).toISOString();
    const stats = calcDailyPomodoroStats(
      [
        {
          id: "1",
          taskId: null,
          subjectId: null,
          presetId: "preset-classic",
          phase: "focus",
          startedAt: todayLocal,
          endedAt: todayLocal,
          plannedSec: 1500,
          actualSec: 1500,
          status: "completed",
        },
        {
          id: "2",
          taskId: null,
          subjectId: null,
          presetId: "preset-classic",
          phase: "focus",
          startedAt: todayLocal,
          endedAt: todayLocal,
          plannedSec: 1500,
          actualSec: 750,
          status: "abandoned",
        },
        {
          id: "3",
          taskId: null,
          subjectId: null,
          presetId: "preset-classic",
          phase: "focus",
          startedAt: todayLocal,
          endedAt: todayLocal,
          plannedSec: 1500,
          actualSec: 750,
          status: "abandoned",
        },
      ],
      "2026-12-22",
    );
    expect(stats.pomodoros).toBe(2);
    expect(stats.formattedPomodoros).toBe("2");
  });
});

describe("task priority and 72h deadline promotion", () => {
  it("promotes tasks under 72h to high priority and places them first", () => {
    const nowMs = new Date(2026, 11, 19, 12, 0, 0).getTime(); // 2026-12-19 12:00
    const mkTask = (
      id: string,
      priority: number,
      dueDate: string | null,
      status: "todo" | "done" = "todo",
    ): Task => ({
      id,
      subjectId: null,
      title: id,
      notes: "",
      priority,
      estPomodoros: 1,
      donePomodoros: 0,
      status,
      dueDate,
      isReview: false,
      createdAt: "2026-12-19T10:00:00Z",
    });

    const lowUrgent = mkTask("baja-urgente", 1, "2026-12-21"); // ~60h (<72h)
    const highLater = mkTask("alta-lejana", 3, "2026-12-30");
    const medNoDate = mkTask("media-sin-fecha", 2, null);
    const doneUrgent = mkTask("hecha", 3, "2026-12-20", "done");

    expect(isTaskUrgent72h(lowUrgent.dueDate, nowMs)).toBe(true);
    expect(isTaskUrgent72h(highLater.dueDate, nowMs)).toBe(false);
    expect(getEffectiveTaskPriority(lowUrgent, nowMs)).toBe(3);

    const sorted = sortTasksByPriorityAndDeadline(
      [medNoDate, doneUrgent, highLater, lowUrgent],
      nowMs,
    );
    expect(sorted.map((t) => t.id)).toEqual([
      "baja-urgente",
      "alta-lejana",
      "media-sin-fecha",
      "hecha",
    ]);
  });
});

describe("holiday season detection", () => {
  it("is active from Dec 15 through Jan 7 inclusive", () => {
    expect(isHolidaySeason(new Date(2026, 11, 14))).toBe(false);
    expect(isHolidaySeason(new Date(2026, 11, 15))).toBe(true);
    expect(isHolidaySeason(new Date(2026, 11, 25))).toBe(true);
    expect(isHolidaySeason(new Date(2027, 0, 1))).toBe(true);
    expect(isHolidaySeason(new Date(2027, 0, 7))).toBe(true);
    expect(isHolidaySeason(new Date(2027, 0, 8))).toBe(false);
  });
});
