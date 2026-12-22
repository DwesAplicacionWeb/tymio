import React, { useEffect, useState } from "react";
import { Maximize2, Pause, Play, RotateCcw, SkipForward, X } from "lucide-react";
import { tauriClient } from "../shared/api/tauriClient";
import { formatMMSS, phaseLabel } from "../shared/utils/time";
import type { TimerSnapshot } from "../shared/types";

export const WidgetApp: React.FC = () => {
  const [snap, setSnap] = useState<TimerSnapshot>({
    status: "idle",
    phase: "focus",
    remainingSec: 25 * 60,
    totalSec: 25 * 60,
    completedFocusCycles: 0,
    cyclesBeforeLong: 4,
    activePresetId: "preset-classic",
    activeTaskId: null,
  });

  useEffect(() => {
    void tauriClient.getTimerSnapshot().then(setSnap);
    let unlisten: (() => void) | undefined;
    void tauriClient.onTimerTick(setSnap).then((fn) => {
      unlisten = fn;
    });
    return () => unlisten?.();
  }, []);

  const dotColor = {
    focus: "bg-rose-500",
    short_break: "bg-emerald-400",
    long_break: "bg-sky-400",
  }[snap.phase];

  return (
    <div
      data-tauri-drag-region
      className="flex h-screen w-screen items-center justify-between border border-slate-800 bg-slate-950/95 px-3.5 py-2 shadow-2xl"
    >
      <div data-tauri-drag-region className="flex items-center gap-2.5 min-w-0">
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotColor}`} />
        <div data-tauri-drag-region className="min-w-0">
          <div className="font-mono text-2xl font-bold leading-none text-slate-50 tabular-nums">
            {formatMMSS(snap.remainingSec)}
          </div>
          <div className="mt-1 truncate text-[11px] text-slate-400">
            {phaseLabel(snap.phase)}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        {snap.status === "running" ? (
          <button
            type="button"
            onClick={() => void tauriClient.timerPause().then(setSnap)}
            title="Pausar"
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500 text-white hover:bg-rose-600"
          >
            <Pause className="h-4 w-4 fill-current" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void tauriClient.timerStart().then(setSnap)}
            title="Iniciar / Reanudar"
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500 text-white hover:bg-rose-600"
          >
            <Play className="h-4 w-4 fill-current" />
          </button>
        )}

        <button
          type="button"
          onClick={() => void tauriClient.timerReset().then(setSnap)}
          title="Reiniciar fase"
          className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => void tauriClient.timerSkip().then(setSnap)}
          title="Saltar fase"
          className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800"
        >
          <SkipForward className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => void tauriClient.showMainWindow()}
          title="Abrir ventana principal"
          className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => void tauriClient.toggleWidgetWindow()}
          title="Ocultar widget"
          className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-800 hover:text-slate-200"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
