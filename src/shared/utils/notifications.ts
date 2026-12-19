import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";
import { isTauriRuntime } from "../api/tauriClient";
import type { PhaseCompletedEvent } from "../types";
import { phaseLabel } from "./time";

export function playGentleChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99]; // C5 - E5 - G5
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.14;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.6);
    });
  } catch {
    // Ignorar si el navegador/WebView bloquea audio sin interacción
  }
}

export async function notifyPhaseCompleted(evt: PhaseCompletedEvent): Promise<void> {
  playGentleChime();

  const title =
    evt.completedPhase === "focus"
      ? "¡Pomodoro completado!"
      : "¡Descanso terminado!";
  const body = evt.autoStarted
    ? `Siguiente fase iniciada: ${phaseLabel(evt.nextPhase)}.`
    : `Siguiente fase lista: ${phaseLabel(evt.nextPhase)}.`;

  if (!isTauriRuntime()) {
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification(title, { body });
    }
    return;
  }

  try {
    let granted = await isPermissionGranted();
    if (!granted) {
      const perm = await requestPermission();
      granted = perm === "granted";
    }
    if (granted) {
      sendNotification({ title, body });
    }
  } catch {
    // Ignorar errores de notificación en entornos restringidos
  }
}
