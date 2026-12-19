import React, { useState } from "react";
import { X } from "lucide-react";
import type { PomodoroPreset, SavePresetInput } from "../../shared/types";

interface PresetModalProps {
  initial?: PomodoroPreset | null;
  onClose: () => void;
  onSave: (input: SavePresetInput) => Promise<void>;
}

export const PresetModal: React.FC<PresetModalProps> = ({
  initial,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState(initial?.name ?? "");
  const [focusMin, setFocusMin] = useState(initial?.focusMin ?? 25);
  const [shortBreakMin, setShortBreakMin] = useState(initial?.shortBreakMin ?? 5);
  const [longBreakMin, setLongBreakMin] = useState(initial?.longBreakMin ?? 15);
  const [cyclesBeforeLong, setCyclesBeforeLong] = useState(
    initial?.cyclesBeforeLong ?? 4,
  );
  const [autoStartBreak, setAutoStartBreak] = useState(
    initial?.autoStartBreak ?? false,
  );
  const [autoStartFocus, setAutoStartFocus] = useState(
    initial?.autoStartFocus ?? false,
  );
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onSave({
        id: initial?.id,
        name: name.trim(),
        focusMin,
        shortBreakMin,
        longBreakMin,
        cyclesBeforeLong,
        autoStartBreak,
        autoStartFocus,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-lg font-semibold text-slate-100">
            {initial ? "Editar preset" : "Nuevo preset Pomodoro"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Nombre del preset
            </label>
            <input
              type="text"
              required
              placeholder="Ej: Estudio intenso 45/10"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 focus:border-rose-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Enfoque (min)
              </label>
              <input
                type="number"
                min={1}
                max={180}
                value={focusMin}
                onChange={(e) => setFocusMin(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 focus:border-rose-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Descanso corto (min)
              </label>
              <input
                type="number"
                min={1}
                max={60}
                value={shortBreakMin}
                onChange={(e) => setShortBreakMin(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 focus:border-rose-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Descanso largo (min)
              </label>
              <input
                type="number"
                min={1}
                max={90}
                value={longBreakMin}
                onChange={(e) => setLongBreakMin(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 focus:border-rose-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Ciclos antes de largo
              </label>
              <input
                type="number"
                min={1}
                max={12}
                value={cyclesBeforeLong}
                onChange={(e) => setCyclesBeforeLong(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 focus:border-rose-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 cursor-pointer">
              <span className="text-sm text-slate-300">
                Iniciar descanso automáticamente
              </span>
              <input
                type="checkbox"
                checked={autoStartBreak}
                onChange={(e) => setAutoStartBreak(e.target.checked)}
                className="h-4 w-4 accent-rose-500"
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 cursor-pointer">
              <span className="text-sm text-slate-300">
                Iniciar enfoque automáticamente
              </span>
              <input
                type="checkbox"
                checked={autoStartFocus}
                onChange={(e) => setAutoStartFocus(e.target.checked)}
                className="h-4 w-4 accent-rose-500"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || !name.trim()}
              className="rounded-xl bg-rose-500 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-600 disabled:opacity-50"
            >
              {saving ? "Guardando..." : "Guardar preset"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
