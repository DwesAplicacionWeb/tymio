import React, { useEffect, useRef, useState } from "react";
import { CheckCircle2, Circle, Lightbulb, Plus, Trash2, X } from "lucide-react";
import { useTymioStore } from "../../app/useTymioStore";

interface ParkingLotModalProps {
  onClose: () => void;
}

export const ParkingLotModal: React.FC<ParkingLotModalProps> = ({ onClose }) => {
  const {
    distractions,
    createDistraction,
    toggleDistraction,
    deleteDistraction,
  } = useTymioStore();
  const [content, setContent] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    await createDistraction(content.trim());
    setContent("");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Lightbulb className="h-5 w-5 text-amber-400" />
            <h3 className="text-lg font-semibold text-slate-100">
              Parking Lot de distracciones
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="text-xs text-slate-400 mb-4">
          Anota aquí cualquier idea o tarea que te distraiga y vuelve a tu
          Pomodoro. Atajo global: <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] text-slate-200">Ctrl+Alt+D</kbd>.
        </p>

        <form onSubmit={handleSubmit} className="flex gap-2 mb-4">
          <input
            ref={inputRef}
            type="text"
            placeholder="Ej: Buscar PDF del tema 4, responder correo..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!content.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Anotar
          </button>
        </form>

        <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
          {distractions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 py-8 text-center text-xs text-slate-500">
              Sin distracciones anotadas. ¡Mente despejada!
            </div>
          ) : (
            distractions.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2.5"
              >
                <button
                  type="button"
                  onClick={() => toggleDistraction(item.id)}
                  className="flex items-center gap-2.5 min-w-0 text-left"
                >
                  {item.resolved ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <Circle className="h-4 w-4 shrink-0 text-slate-500" />
                  )}
                  <span
                    className={`truncate text-sm ${
                      item.resolved
                        ? "line-through text-slate-500"
                        : "text-slate-200"
                    }`}
                  >
                    {item.content}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => deleteDistraction(item.id)}
                  className="rounded-md p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
