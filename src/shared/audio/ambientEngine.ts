export type AmbientTrackId = "brown" | "rain" | "cafe";

interface BrownNodes {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

const DEFAULT_AUDIO_URLS: Partial<Record<AmbientTrackId, string>> = {
  rain: "/audio/rain.ogg",
  cafe: "/audio/library.mp3",
};

class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private brownNodes: BrownNodes | null = null;
  private audioElements = new Map<AmbientTrackId, HTMLAudioElement>();
  private customUrls = new Map<AmbientTrackId, string>();
  private customNames = new Map<AmbientTrackId, string>();

  private volumes: Record<AmbientTrackId, number> = {
    brown: 0,
    rain: 0,
    cafe: 0,
  };
  private pausedForBreak = false;
  private pauseOnBreak = true;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createBrownNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const durationSec = 4;
    const bufferSize = ctx.sampleRate * durationSec;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.5;
    }
    return buffer;
  }

  private setBrownVolume(clamped: number): void {
    const effective = this.pausedForBreak ? 0 : clamped;
    if (effective === 0) {
      if (this.brownNodes) {
        this.brownNodes.source.stop();
        this.brownNodes.source.disconnect();
        this.brownNodes.gain.disconnect();
        this.brownNodes = null;
      }
      return;
    }

    const ctx = this.ensureContext();
    if (!this.brownNodes) {
      const source = ctx.createBufferSource();
      source.buffer = this.createBrownNoiseBuffer(ctx);
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 500;

      const gain = ctx.createGain();
      gain.gain.value = effective * 0.5;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start();

      this.brownNodes = { source, gain };
    } else {
      this.brownNodes.gain.gain.setTargetAtTime(
        effective * 0.5,
        ctx.currentTime,
        0.05,
      );
    }
  }

  private setAudioElementVolume(id: AmbientTrackId, clamped: number): void {
    const url = this.customUrls.get(id) ?? DEFAULT_AUDIO_URLS[id];
    if (!url) return;

    const effective = this.pausedForBreak ? 0 : clamped;
    let audio = this.audioElements.get(id);
    if (effective === 0) {
      if (audio) {
        audio.pause();
      }
      return;
    }

    if (!audio) {
      audio = new Audio(url);
      audio.loop = true;
      this.audioElements.set(id, audio);
    } else if (audio.src !== new URL(url, window.location.origin).href) {
      audio.src = url;
      audio.loop = true;
    }

    audio.volume = effective;
    if (audio.paused) {
      void audio.play().catch(() => {
        // Ignorar si el navegador requiere interacción previa
      });
    }
  }

  public setVolume(id: AmbientTrackId, volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this.volumes[id] = clamped;

    if (id === "brown" && !this.customUrls.has("brown")) {
      this.setBrownVolume(clamped);
    } else {
      this.setAudioElementVolume(id, clamped);
    }
  }

  public setCustomFile(id: AmbientTrackId, file: File): void {
    const prevUrl = this.customUrls.get(id);
    if (prevUrl) {
      URL.revokeObjectURL(prevUrl);
    }
    const nextUrl = URL.createObjectURL(file);
    this.customUrls.set(id, nextUrl);
    this.customNames.set(id, file.name);

    if (id === "brown") {
      this.setBrownVolume(0);
    }
    const existingAudio = this.audioElements.get(id);
    if (existingAudio) {
      existingAudio.pause();
      existingAudio.src = nextUrl;
      existingAudio.loop = true;
    }

    const vol = this.volumes[id] > 0 ? this.volumes[id] : 0.6;
    this.setVolume(id, vol);
  }

  public getCustomName(id: AmbientTrackId): string | undefined {
    return this.customNames.get(id);
  }

  public getVolumes(): Record<AmbientTrackId, number> {
    return { ...this.volumes };
  }

  public stopAll(): void {
    (["brown", "rain", "cafe"] as AmbientTrackId[]).forEach((id) =>
      this.setVolume(id, 0),
    );
  }

  public setPauseOnBreak(enabled: boolean): void {
    this.pauseOnBreak = enabled;
    if (!enabled && this.pausedForBreak) {
      this.setPausedForBreak(false);
    }
  }

  public getPauseOnBreak(): boolean {
    return this.pauseOnBreak;
  }

  public setPausedForBreak(isBreak: boolean): void {
    const shouldPause = this.pauseOnBreak && isBreak;
    if (this.pausedForBreak === shouldPause) return;
    this.pausedForBreak = shouldPause;
    (["brown", "rain", "cafe"] as AmbientTrackId[]).forEach((id) => {
      this.setVolume(id, this.volumes[id]);
    });
  }
}

export const ambientEngine = new AmbientSoundEngine();
