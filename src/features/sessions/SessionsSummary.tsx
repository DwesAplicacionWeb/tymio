import React from "react";
import { Flame, ListTodo, Timer } from "lucide-react";
import { useTymioStore } from "../../app/useTymioStore";
import { formatMinutesHuman } from "../../shared/utils/time";

export const SessionsSummary: React.FC = () => {
  const sessions = useTymioStore((s) => s.sessions);

  const todayPrefix = new Date().toISOString().slice(0, 10);
  const todayFocusSessions = sessions.filter(
    (s) =>
      s.phase === "focus" &&
      s.status === "completed" &&
      s.endedAt.startsWith(todayPrefix),
  );
  const todayFocusMin = Math.round(
    todayFocusSessions.reduce((acc, s) => acc + s.actualSec, 0) / 60,
  );

  return (
    <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-3.5 space-y-2.5">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
        <Flame className="h-3.5 w-3.5 text-rose-400" />
        Resumen de hoy
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-slate-950/70 p-2.5">
          <div className="flex items-center gap-1 text-[11px] text-slate-400">
            <Timer className="h-3 w-3" />
            Pomodoros
          </div>
          <div className="mt-0.5 text-lg font-bold text-slate-100">
            {todayFocusSessions.length}
          </div>
        </div>
        <div className="rounded-xl bg-slate-950/70 p-2.5">
          <div className="flex items-center gap-1 text-[11px] text-slate-400">
            <ListTodo className="h-3 w-3" />
            Enfoque
          </div>
          <div className="mt-0.5 text-lg font-bold text-slate-100">
            {formatMinutesHuman(todayFocusMin)}
          </div>
        </div>
      </div>
    </div>
  );
};
