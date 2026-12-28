import React, { useEffect, useRef, useState } from "react";
import {
  CheckSquare,
  Clock,
  Download,
  ExternalLink,
  Lightbulb,
  Pause,
  PictureInPicture2,
  Play,
  RefreshCw,
  RotateCcw,
  SkipForward,
  Snowflake,
  Upload,
  X,
} from "lucide-react";
import { check } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { useTymioStore } from "./useTymioStore";
import { isTauriRuntime, tauriClient } from "../shared/api/tauriClient";
import { ambientEngine } from "../shared/audio/ambientEngine";
import { notifyPhaseCompleted } from "../shared/utils/notifications";
import {
  addDaysToDateISO,
  formatMMSS,
  getTodayDateISO,
  isHolidaySeason,
  phaseLabel,
} from "../shared/utils/time";
import type { TymioBackup } from "../shared/types";
import { SnowfallOverlay } from "../shared/components/SnowfallOverlay";
import { DateInput } from "../shared/components/DateInput";
import { TimerView } from "../features/timer/TimerView";
import { TasksView } from "../features/tasks/TasksView";
import { SessionsSummary } from "../features/sessions/SessionsSummary";
import { AmbientMixer } from "../features/audio/AmbientMixer";
import { ParkingLotModal } from "../features/distractions/ParkingLotModal";

type Tab = "timer" | "tasks";

export const App: React.FC = () => {
  const holidaySeason = isHolidaySeason();
  const [snowEnabled, setSnowEnabled] = useState(holidaySeason);
  const [activeTab, setActiveTab] = useState<Tab>("timer");
  const [showParkingLot, setShowParkingLot] = useState(false);
  const [showWebWidgetFallback, setShowWebWidgetFallback] = useState(false);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [updateStatus, setUpdateStatus] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<{
    version: string;
    isSimulated?: boolean;
    install: () => Promise<void>;
  } | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const runUpdateCheck = async (silent: boolean) => {
    if (!isTauriRuntime()) {
      if (!silent) {
        if (import.meta.env.DEV) {
          setAvailableUpdate({
            version: "0.1.7",
            isSimulated: true,
            install: async () => {
              await new Promise((r) => window.setTimeout(r, 900));
            },
          });
          setUpdateStatus(null);
        } else {
          setUpdateStatus("Solo disponible en la app .exe");
          window.setTimeout(() => setUpdateStatus(null), 2500);
        }
      }
      return;
    }

    if (!silent) {
      setCheckingUpdate(true);
      setUpdateStatus("Buscando...");
    }
    try {
      const update = await check();
      if (!update) {
        if (!silent) {
          setUpdateStatus("Ya tienes la última versión");
          window.setTimeout(() => setUpdateStatus(null), 3000);
        }
      } else {
        setUpdateStatus(null);
        setAvailableUpdate({
          version: update.version,
          install: async () => {
            await update.downloadAndInstall();
            await relaunch();
          },
        });
      }
    } catch {
      if (!silent) {
        setUpdateStatus("No se pudo comprobar");
        window.setTimeout(() => setUpdateStatus(null), 3000);
      }
    } finally {
      if (!silent) {
        setCheckingUpdate(false);
      }
    }
  };

  const handleInstallUpdate = async () => {
    if (!availableUpdate) return;
    setInstallingUpdate(true);
    try {
      await availableUpdate.install();
      if (availableUpdate.isSimulated) {
        setAvailableUpdate(null);
        setUpdateStatus("Actualización simulada completada");
        window.setTimeout(() => setUpdateStatus(null), 3000);
      }
    } catch {
      setUpdateStatus("Error al instalar actualización");
      window.setTimeout(() => setUpdateStatus(null), 3000);
    } finally {
      setInstallingUpdate(false);
    }
  };

  useEffect(() => {
    if (isTauriRuntime()) {
      void runUpdateCheck(true);
    } else if (import.meta.env.DEV) {
      // Simulación automática en localhost para ver cómo aparece al abrir Tymio
      const timer = window.setTimeout(() => {
        setAvailableUpdate({
          version: "0.1.7",
          isSimulated: true,
          install: async () => {
            await new Promise((r) => window.setTimeout(r, 900));
          },
        });
      }, 600);
      return () => window.clearTimeout(timer);
    }
  }, []);
  const {
    init,
    snapshot,
    subjects,
    setSnapshot,
    refreshData,
    distractions,
    pendingReviewPrompt,
    setPendingReviewPrompt,
    pendingTaskEstimatePrompt,
    setPendingTaskEstimatePrompt,
    updateSubjectReview,
    updateTask,
    startTimer,
    pauseTimer,
    resetTimer,
    skipPhase,
    exportBackup,
    importBackup,
  } = useTymioStore();

  useEffect(() => {
    ambientEngine.setPausedForBreak(snapshot.phase !== "focus");
  }, [snapshot.phase]);

  const pendingDistractions = distractions.filter((d) => !d.resolved).length;

  useEffect(() => {
    void init();

    let unlistenTick: (() => void) | undefined;
    let unlistenComplete: (() => void) | undefined;
    let unlistenSessionRecorded: (() => void) | undefined;
    let unlistenEstimateReached: (() => void) | undefined;
    let unlistenParking: (() => void) | undefined;

    void tauriClient.onTimerTick((snap) => {
      setSnapshot(snap);
    }).then((fn) => {
      unlistenTick = fn;
    });

    void tauriClient.onPhaseCompleted((evt) => {
      void notifyPhaseCompleted(evt);
      void refreshData();
    }).then((fn) => {
      unlistenComplete = fn;
    });

    void tauriClient.onSessionRecorded(() => {
      void refreshData();
    }).then((fn) => {
      unlistenSessionRecorded = fn;
    });

    void tauriClient.onTaskEstimateReached((evt) => {
      void refreshData();
      setPendingTaskEstimatePrompt(evt);
    }).then((fn) => {
      unlistenEstimateReached = fn;
    });

    void tauriClient.onOpenParkingLot(() => {
      setShowParkingLot(true);
    }).then((fn) => {
      unlistenParking = fn;
    });

    return () => {
      unlistenTick?.();
      unlistenComplete?.();
      unlistenSessionRecorded?.();
      unlistenEstimateReached?.();
      unlistenParking?.();
    };
  }, [init, setSnapshot, refreshData, setPendingTaskEstimatePrompt]);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-950 text-slate-100">
      {holidaySeason && snowEnabled && <SnowfallOverlay />}

      {/* Sidebar */}
      <aside className="flex w-64 shrink-0 flex-col justify-between border-r border-slate-800/80 bg-slate-950 p-4 overflow-y-auto">
        <div>
          <div className="flex items-center justify-between px-2 pt-2.5 pb-2 mb-5">
            <div className="flex items-center gap-2.5">
              <div className="relative flex h-8 w-8 items-center justify-center">
                {holidaySeason && (
                  <svg
                    viewBox="0 0 32 32"
                    className="pointer-events-none absolute -top-3.5 -right-2.5 h-6 w-6 rotate-12 drop-shadow-sm z-10"
                    aria-hidden="true"
                  >
                    <path
                      d="M4 22 C6 10, 16 4, 26 10 C22 12, 20 16, 20 22 Z"
                      fill="#dc2626"
                    />
                    <path
                      d="M20 10 C24 8, 28 11, 27 16"
                      fill="none"
                      stroke="#dc2626"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                    />
                    <rect
                      x="3"
                      y="20"
                      width="19"
                      height="5"
                      rx="2.5"
                      fill="#f8fafc"
                    />
                    <circle cx="27" cy="17" r="3" fill="#f8fafc" />
                  </svg>
                )}
                <img
                  src="/logo.png"
                  alt="Tymio"
                  className="h-8 w-8 rounded-xl object-cover shadow-md"
                />
              </div>
              <div>
                <h1 className="text-base font-bold tracking-tight text-slate-100 leading-none">
                  Tymio
                </h1>
                <span className="text-[11px] text-slate-400">Estudio & Foco</span>
              </div>
            </div>

            {holidaySeason && (
              <button
                type="button"
                onClick={() => setSnowEnabled((v) => !v)}
                title={snowEnabled ? "Desactivar nieve" : "Activar nieve"}
                className={`rounded-lg p-1.5 transition ${
                  snowEnabled
                    ? "bg-sky-500/15 text-sky-300 hover:bg-sky-500/25"
                    : "text-slate-500 hover:bg-slate-900 hover:text-slate-300"
                }`}
              >
                <Snowflake className="h-4 w-4" />
              </button>
            )}
          </div>

          <nav className="space-y-1">
            <button
              type="button"
              onClick={() => setActiveTab("timer")}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                activeTab === "timer"
                  ? "bg-slate-800/90 text-white"
                  : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
              }`}
            >
              <Clock className="h-4 w-4 text-rose-400" />
              Temporizador
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("tasks")}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                activeTab === "tasks"
                  ? "bg-slate-800/90 text-white"
                  : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
              }`}
            >
              <CheckSquare className="h-4 w-4 text-sky-400" />
              Asignaturas y Tareas
            </button>

            <button
              type="button"
              onClick={() => setShowParkingLot(true)}
              className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-slate-400 hover:bg-slate-900 hover:text-slate-200 transition"
            >
              <span className="flex items-center gap-2.5">
                <Lightbulb className="h-4 w-4 text-amber-400" />
                Parking Lot
              </span>
              {pendingDistractions > 0 && (
                <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                  {pendingDistractions}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={async () => {
                if (isTauriRuntime()) {
                  await tauriClient.toggleWidgetWindow();
                } else {
                  const opened = await tauriClient.toggleWidgetWindow();
                  if (!opened) {
                    setShowWebWidgetFallback((v) => !v);
                  }
                }
              }}
              title="Ctrl+Alt+W"
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-400 hover:bg-slate-900 hover:text-slate-200 transition"
            >
              <PictureInPicture2 className="h-4 w-4 text-emerald-400" />
              Mini-widget
            </button>
          </nav>
        </div>

        <div className="space-y-3 pt-4">
          <AmbientMixer />
          <SessionsSummary />

          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-3 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Copia de seguridad
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={async () => {
                  const data = await exportBackup();
                  const blob = new Blob([JSON.stringify(data, null, 2)], {
                    type: "application/json",
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `tymio-backup-${getTodayDateISO()}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                  setBackupMessage("Backup exportado");
                  window.setTimeout(() => setBackupMessage(null), 2500);
                }}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-800 bg-slate-950 px-2 py-1.5 text-[11px] font-medium text-slate-300 hover:bg-slate-800"
              >
                <Download className="h-3 w-3" />
                Exportar
              </button>

              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-800 bg-slate-950 px-2 py-1.5 text-[11px] font-medium text-slate-300 hover:bg-slate-800"
              >
                <Upload className="h-3 w-3" />
                Importar
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const text = await file.text();
                    const parsed = JSON.parse(text) as TymioBackup;
                    await importBackup(parsed);
                    setBackupMessage("Backup importado");
                  } catch {
                    setBackupMessage("JSON inválido");
                  }
                  e.target.value = "";
                  window.setTimeout(() => setBackupMessage(null), 2500);
                }}
              />
            </div>
            {backupMessage && (
              <p className="text-[11px] text-emerald-400 text-center">
                {backupMessage}
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={checkingUpdate}
            onClick={() => void runUpdateCheck(false)}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-800/80 bg-slate-900/60 px-3 py-2 text-[11px] font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50 transition"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${checkingUpdate ? "animate-spin" : ""}`}
            />
            {updateStatus ?? "Buscar actualizaciones"}
          </button>

          <a
            href="https://github.com/DwesAplicacionWeb/tymio"
            target="_blank"
            rel="noreferrer"
            className="flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] text-slate-500 hover:text-slate-300 transition"
          >
            <ExternalLink className="h-3 w-3" />
            GitHub · v0.1.7
          </a>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-hidden bg-gradient-to-br from-slate-950 via-slate-950 to-slate-900">
        {activeTab === "timer" ? (
          <TimerView />
        ) : (
          <TasksView onStartTaskFocus={() => setActiveTab("timer")} />
        )}
      </main>

      {showParkingLot && (
        <ParkingLotModal onClose={() => setShowParkingLot(false)} />
      )}

      {availableUpdate && (
        <div className="fixed top-4 right-4 z-50 flex flex-wrap items-center gap-3 rounded-2xl border border-sky-500/40 bg-slate-950/95 px-4 py-3 shadow-2xl backdrop-blur max-w-[92vw]">
          <div className="flex items-center gap-2.5 text-xs text-slate-200">
            <RefreshCw
              className={`h-4 w-4 shrink-0 text-sky-400 ${
                installingUpdate ? "animate-spin" : ""
              }`}
            />
            <div>
              <span className="font-semibold text-sky-300">
                ¡Nueva versión v{availableUpdate.version} disponible!
              </span>
              {availableUpdate.isSimulated && (
                <span className="ml-1.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                  simulación
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={installingUpdate}
              onClick={() => void handleInstallUpdate()}
              className="rounded-lg bg-sky-500 px-3 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-60 transition"
            >
              {installingUpdate ? "Descargando..." : "Actualizar ahora"}
            </button>
            <button
              type="button"
              disabled={installingUpdate}
              onClick={() => setAvailableUpdate(null)}
              className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:bg-slate-700 disabled:opacity-60 transition"
            >
              Más tarde
            </button>
          </div>
        </div>
      )}

      {pendingTaskEstimatePrompt && (
        <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 flex flex-wrap items-center gap-3 rounded-2xl border border-amber-500/40 bg-slate-950/95 px-4 py-3 shadow-2xl backdrop-blur max-w-[92vw]">
          <div className="text-xs text-slate-200">
            <span className="font-semibold text-amber-300">
              Estimación alcanzada:
            </span>{" "}
            <span className="font-medium text-slate-100">
              {pendingTaskEstimatePrompt.title}
            </span>{" "}
            <span className="text-slate-400 tabular-nums">
              ({pendingTaskEstimatePrompt.donePomodoros}/
              {pendingTaskEstimatePrompt.estPomodoros} 🍅)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={async () => {
                const evt = pendingTaskEstimatePrompt;
                setPendingTaskEstimatePrompt(null);
                await updateTask({ id: evt.taskId, status: "done" });
              }}
              className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-emerald-400 transition"
            >
              Marcar completada
            </button>
            <button
              type="button"
              onClick={async () => {
                const evt = pendingTaskEstimatePrompt;
                setPendingTaskEstimatePrompt(null);
                await updateTask({
                  id: evt.taskId,
                  estPomodoros: evt.estPomodoros + 1,
                });
              }}
              className="rounded-lg bg-sky-500/20 border border-sky-500/40 px-2.5 py-1 text-[11px] font-medium text-sky-300 hover:bg-sky-500/30 transition"
            >
              +1 Pomodoro
            </button>
            <button
              type="button"
              onClick={() => setPendingTaskEstimatePrompt(null)}
              className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:bg-slate-700 transition"
            >
              Dejar sin terminar
            </button>
          </div>
        </div>
      )}

      {pendingReviewPrompt && (() => {
        const sub = subjects.find((s) => s.id === pendingReviewPrompt.subjectId);
        const todayISO = getTodayDateISO();
        const scheduleNext = async (dateISO: string) => {
          if (!sub) return;
          await updateSubjectReview({
            id: sub.id,
            lastReviewedAt: sub.lastReviewedAt ?? todayISO,
            nextReviewAt: dateISO,
          });
          setPendingReviewPrompt(null);
        };
        return (
          <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-500/40 bg-slate-950/95 px-4 py-3 shadow-2xl backdrop-blur max-w-[92vw]">
            <div className="text-xs text-slate-200">
              <span className="font-semibold text-emerald-300">
                ¡Repaso de {sub?.name ?? "asignatura"} registrado!
              </span>{" "}
              <span className="text-slate-400">
                ({pendingReviewPrompt.taskTitle})
              </span>
              <span className="ml-2 text-slate-300">Próximo repaso:</span>
            </div>

            <div className="flex items-center gap-1.5">
              {[1, 3, 7, 14].map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => void scheduleNext(addDaysToDateISO(todayISO, days))}
                  className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-emerald-500 hover:text-slate-950 transition"
                >
                  +{days}d
                </button>
              ))}
              <DateInput
                value={sub?.nextReviewAt ?? ""}
                onChange={(val) => {
                  if (val) void scheduleNext(val);
                }}
                title="Elegir fecha de próximo repaso"
                compact
              />
              <button
                type="button"
                onClick={() => setPendingReviewPrompt(null)}
                title="Cerrar"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        );
      })()}

      {showWebWidgetFallback && (
        <div className="fixed bottom-4 right-4 z-40 flex items-center gap-4 rounded-2xl border border-slate-700 bg-slate-950/95 px-4 py-2.5 shadow-2xl backdrop-blur">
          <div className="flex items-center gap-2.5">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                snapshot.phase === "focus"
                  ? "bg-rose-500"
                  : snapshot.phase === "short_break"
                    ? "bg-emerald-400"
                    : "bg-sky-400"
              }`}
            />
            <div>
              <div className="font-mono text-xl font-bold leading-none text-slate-50 tabular-nums">
                {formatMMSS(snapshot.remainingSec)}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                {phaseLabel(snapshot.phase)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {snapshot.status === "running" ? (
              <button
                type="button"
                onClick={() => void pauseTimer()}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500 text-white hover:bg-rose-600"
              >
                <Pause className="h-4 w-4 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startTimer()}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500 text-white hover:bg-rose-600"
              >
                <Play className="h-4 w-4 fill-current" />
              </button>
            )}
            <button
              type="button"
              onClick={() => void resetTimer()}
              title="Reiniciar fase"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void skipPhase()}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowWebWidgetFallback(false)}
              className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-800 hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
