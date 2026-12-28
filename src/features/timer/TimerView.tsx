import React, { useState } from "react";
import {
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Sliders,
  Trash2,
  Zap,
} from "lucide-react";
import { useTymioStore } from "../../app/useTymioStore";
import { isTauriRuntime, tauriClient } from "../../shared/api/tauriClient";
import { calcProgress, formatMMSS, phaseLabel } from "../../shared/utils/time";
import type { PomodoroPreset } from "../../shared/types";
import { PresetModal } from "./PresetModal";

const RING_RADIUS = 126;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export const TimerView: React.FC = () => {
  const {
    snapshot,
    presets,
    tasks,
    subjects,
    startTimer,
    pauseTimer,
    resetTimer,
    skipPhase,
    selectPreset,
    selectActiveTask,
    savePreset,
    deletePreset,
  } = useTymioStore();

  const [showPresetModal, setShowPresetModal] = useState(false);
  const [editingPreset, setEditingPreset] = useState<PomodoroPreset | null>(null);

  const progress = calcProgress(snapshot.remainingSec, snapshot.totalSec);
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - progress);

  const phaseColors = {
    focus: {
      ring: "stroke-rose-500",
      badge: "bg-rose-500/15 text-rose-300 border-rose-500/30",
      btn: "bg-rose-500 hover:bg-rose-600 shadow-rose-500/25",
    },
    short_break: {
      ring: "stroke-emerald-400",
      badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
      btn: "bg-emerald-500 hover:bg-emerald-600 shadow-emerald-500/25",
    },
    long_break: {
      ring: "stroke-sky-400",
      badge: "bg-sky-500/15 text-sky-300 border-sky-500/30",
      btn: "bg-sky-500 hover:bg-sky-600 shadow-sky-500/25",
    },
  }[snapshot.phase];

  const activeTasks = tasks.filter((t) => t.status !== "done");
  const activeTask = tasks.find((t) => t.id === snapshot.activeTaskId);
  const activeSubject = activeTask?.subjectId
    ? subjects.find((s) => s.id === activeTask.subjectId)
    : undefined;

  return (
    <div className="flex flex-col items-center justify-center h-full max-w-2xl mx-auto py-4 px-6">
      {/* Selector de Presets */}
      <div className="flex flex-wrap items-center justify-center gap-2 mb-6">
        {presets.map((preset) => {
          const isSelected = preset.id === snapshot.activePresetId;
          return (
            <div key={preset.id} className="group relative flex items-center">
              <button
                type="button"
                onClick={() => selectPreset(preset.id)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition border ${
                  isSelected
                    ? "bg-slate-800 border-slate-600 text-slate-100 shadow-sm"
                    : "bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700"
                }`}
              >
                {preset.name}
              </button>
              <button
                type="button"
                title="Editar preset"
                onClick={() => {
                  setEditingPreset(preset);
                  setShowPresetModal(true);
                }}
                className="ml-1 hidden group-hover:inline-flex rounded-md p-1 text-slate-500 hover:text-sky-400"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              {!preset.isDefault && (
                <button
                  type="button"
                  title="Eliminar preset"
                  onClick={() => deletePreset(preset.id)}
                  className="hidden group-hover:inline-flex rounded-md p-1 text-slate-500 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => setShowPresetModal(true)}
          className="inline-flex items-center gap-1 rounded-xl border border-dashed border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-400 hover:border-slate-500 hover:text-slate-200"
        >
          <Plus className="h-3.5 w-3.5" />
          Personalizar
        </button>
      </div>

      {/* Anillo del Temporizador */}
      <div className="relative flex items-center justify-center mb-6">
        <svg className="h-72 w-72 -rotate-90" viewBox="0 0 280 280">
          <circle
            cx="140"
            cy="140"
            r={RING_RADIUS}
            fill="none"
            strokeWidth="10"
            className="stroke-slate-800/80"
          />
          <circle
            cx="140"
            cy="140"
            r={RING_RADIUS}
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={strokeDashoffset}
            className={`${phaseColors.ring} transition-[stroke-dashoffset] duration-300 ease-linear`}
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            className={`mb-2 rounded-full border px-3 py-0.5 text-xs font-medium ${phaseColors.badge}`}
          >
            {phaseLabel(snapshot.phase)}
          </span>

          <div className="font-mono text-6xl font-bold tracking-tight text-slate-50 tabular-nums">
            {formatMMSS(snapshot.remainingSec)}
          </div>

          <div className="mt-2 text-xs text-slate-400">
            Ciclo{" "}
            <span className="font-semibold text-slate-200">
              {(snapshot.completedFocusCycles % snapshot.cyclesBeforeLong) + 1}
            </span>{" "}
            de {snapshot.cyclesBeforeLong}
          </div>
        </div>
      </div>

      {/* Controles */}
      <div className="flex items-center gap-4 mb-8">
        <button
          type="button"
          onClick={resetTimer}
          title="Reiniciar fase"
          className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white transition"
        >
          <RotateCcw className="h-5 w-5" />
        </button>

        {snapshot.status === "running" ? (
          <button
            type="button"
            onClick={pauseTimer}
            className={`flex h-14 items-center gap-2.5 rounded-2xl px-8 text-base font-semibold text-white shadow-lg transition ${phaseColors.btn}`}
          >
            <Pause className="h-5 w-5 fill-current" />
            Pausar
          </button>
        ) : (
          <button
            type="button"
            onClick={startTimer}
            className={`flex h-14 items-center gap-2.5 rounded-2xl px-8 text-base font-semibold text-white shadow-lg transition ${phaseColors.btn}`}
          >
            <Play className="h-5 w-5 fill-current" />
            {snapshot.status === "paused" ? "Reanudar" : "Iniciar"}
          </button>
        )}

        <button
          type="button"
          onClick={skipPhase}
          title="Saltar a la siguiente fase"
          className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white transition"
        >
          <SkipForward className="h-5 w-5" />
        </button>

        {import.meta.env.DEV && !isTauriRuntime() && (
          <button
            type="button"
            onClick={() => tauriClient.debugCompletePhase()}
            title="Solo pruebas web: completar fase ahora"
            className="inline-flex h-12 items-center gap-1.5 rounded-2xl border border-dashed border-amber-500/40 bg-amber-500/10 px-3 text-xs font-medium text-amber-300 hover:bg-amber-500/20 transition"
          >
            <Zap className="h-4 w-4" />
            Simular fin
          </button>
        )}
      </div>

      {/* Selector de Tarea Activa */}
      <div className="w-full max-w-md rounded-2xl border border-slate-800/90 bg-slate-900/70 p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
            <Sliders className="h-3.5 w-3.5" />
            Tarea enfocada ahora
          </span>
          {activeSubject && (
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium bg-slate-800 text-slate-200"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: activeSubject.color }}
              />
              {activeSubject.name}
            </span>
          )}
        </div>

        <select
          value={snapshot.activeTaskId ?? ""}
          onChange={(e) => selectActiveTask(e.target.value || null)}
          className="w-full rounded-xl border border-slate-700/80 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-rose-500 focus:outline-none"
        >
          <option value="">Sin tarea específica (estudio libre)</option>
          {activeTasks.map((task) => (
            <option key={task.id} value={task.id}>
              {task.title} ({task.donePomodoros}/{task.estPomodoros} 🍅)
            </option>
          ))}
        </select>
      </div>

      {showPresetModal && (
        <PresetModal
          initial={editingPreset}
          onClose={() => {
            setShowPresetModal(false);
            setEditingPreset(null);
          }}
          onSave={async (input) => {
            const saved = await savePreset(input);
            await selectPreset(saved.id);
          }}
        />
      )}
    </div>
  );
};
