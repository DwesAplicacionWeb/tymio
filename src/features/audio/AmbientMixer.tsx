import React, { useRef, useState } from "react";
import {
  CloudRain,
  Coffee,
  FolderOpen,
  Volume2,
  VolumeX,
  Waves,
} from "lucide-react";
import {
  ambientEngine,
  type AmbientTrackId,
} from "../../shared/audio/ambientEngine";

const TRACKS: {
  id: AmbientTrackId;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: "brown", label: "Ruido marrón", icon: Waves },
  { id: "rain", label: "Lluvia limpia", icon: CloudRain },
  { id: "cafe", label: "Biblioteca", icon: Coffee },
];

export const AmbientMixer: React.FC = () => {
  const [volumes, setVolumes] = useState<Record<AmbientTrackId, number>>(() =>
    ambientEngine.getVolumes(),
  );
  const [pauseOnBreak, setPauseOnBreak] = useState<boolean>(() =>
    ambientEngine.getPauseOnBreak(),
  );
  const [, setVersion] = useState(0);
  const fileInputs = useRef<Partial<Record<AmbientTrackId, HTMLInputElement | null>>>({});

  const anyPlaying = Object.values(volumes).some((v) => v > 0);

  const handleChange = (id: AmbientTrackId, value: number) => {
    ambientEngine.setVolume(id, value);
    setVolumes(ambientEngine.getVolumes());
  };

  const handleStopAll = () => {
    ambientEngine.stopAll();
    setVolumes(ambientEngine.getVolumes());
  };

  return (
    <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-3.5 space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
          <Volume2 className="h-3.5 w-3.5 text-sky-400" />
          Sonido ambiente
        </span>
        {anyPlaying && (
          <button
            type="button"
            onClick={handleStopAll}
            title="Silenciar todo"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-rose-400"
          >
            <VolumeX className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="space-y-2.5">
        {TRACKS.map(({ id, label, icon: Icon }) => {
          const customName = ambientEngine.getCustomName(id);
          return (
            <div key={id} className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-300">
                <span className="flex items-center gap-1.5 min-w-0">
                  <Icon className="h-3 w-3 shrink-0 text-slate-400" />
                  <span className="truncate" title={customName ?? label}>
                    {customName ?? label}
                  </span>
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    title="Cargar archivo de audio propio (.mp3, .ogg, .wav)"
                    onClick={() => fileInputs.current[id]?.click()}
                    className="rounded p-0.5 text-slate-500 hover:bg-slate-800 hover:text-slate-200"
                  >
                    <FolderOpen className="h-3 w-3" />
                  </button>
                  <input
                    ref={(el) => {
                      fileInputs.current[id] = el;
                    }}
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        ambientEngine.setCustomFile(id, file);
                        setVolumes(ambientEngine.getVolumes());
                        setVersion((v) => v + 1);
                      }
                      e.target.value = "";
                    }}
                  />
                  <span className="w-7 text-right text-slate-500 tabular-nums">
                    {Math.round(volumes[id] * 100)}%
                  </span>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={volumes[id]}
                onChange={(e) => handleChange(id, Number(e.target.value))}
                className="w-full h-1.5 accent-sky-400 cursor-pointer"
              />
            </div>
          );
        })}
      </div>

      <label className="flex items-center justify-between pt-1 border-t border-slate-800/80 text-[11px] text-slate-400 cursor-pointer">
        <span>Pausar en descansos</span>
        <input
          type="checkbox"
          checked={pauseOnBreak}
          onChange={(e) => {
            const val = e.target.checked;
            setPauseOnBreak(val);
            ambientEngine.setPauseOnBreak(val);
          }}
          className="h-3.5 w-3.5 accent-sky-400"
        />
      </label>
    </div>
  );
};
