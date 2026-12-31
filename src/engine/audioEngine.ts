import type { MusicPreset } from "../../shared/schema";
import { resolveMusicTrack, resolveMusicUrl } from "../../shared/musicCatalog";

/**
 * Seamless looping Google Lyria + custom uploaded MP3/M4A ambient audio player
 * with smooth fade-in, host volume control, and zero bandwidth cost until playback starts.
 */
export class AmbientChimePlayer {
  private audio: HTMLAudioElement | null = null;
  private fadeTimer: number | null = null;
  private activePreset: MusicPreset = "none";
  private activeCustomUrl = "";
  private activeSrc = "";
  private targetVolume = 0.68;
  private playing = false;

  public isPlaying(): boolean {
    return this.playing;
  }

  public getTrackLabel(preset: MusicPreset, customUrl?: string): string {
    if (customUrl?.trim()) return "Custom Host Soundtrack";
    const meta = resolveMusicTrack(preset);
    return meta ? `${meta.title} · Google Lyria` : "Silent";
  }

  public setVolume(vol: number): void {
    const clamped = Math.max(0.1, Math.min(1, Number.isFinite(vol) ? vol : 0.68));
    this.targetVolume = clamped;
    if (this.audio && this.playing && this.fadeTimer === null) {
      this.audio.volume = clamped;
    }
  }

  public setPreset(preset: MusicPreset, customUrl = ""): void {
    const trimmedCustom = customUrl.trim();
    const changed = this.activePreset !== preset || this.activeCustomUrl !== trimmedCustom;
    this.activePreset = preset;
    this.activeCustomUrl = trimmedCustom;

    if (!trimmedCustom && preset === "none") {
      this.stop();
      return;
    }
    if (this.playing && changed) {
      this.start(preset, trimmedCustom, this.targetVolume);
    }
  }

  public start(preset: MusicPreset, customUrl = "", volume?: number): boolean {
    if (typeof window === "undefined") {
      this.stop();
      return false;
    }
    if (typeof volume === "number") {
      this.targetVolume = Math.max(0.1, Math.min(1, volume));
    }

    const trimmedCustom = customUrl.trim();
    let url = "";
    if (trimmedCustom) {
      url = trimmedCustom;
    } else if (preset !== "none") {
      const meta = resolveMusicTrack(preset);
      if (meta) url = resolveMusicUrl(meta.src);
    }

    if (!url) {
      this.stop();
      return false;
    }

    this.activePreset = preset;
    this.activeCustomUrl = trimmedCustom;

    if (!this.audio) {
      this.audio = new Audio();
      this.audio.loop = true;
      this.audio.preload = "none";
      this.audio.crossOrigin = "anonymous";
    }

    if (this.activeSrc !== url) {
      this.audio.pause();
      this.audio.src = url;
      this.activeSrc = url;
      this.audio.currentTime = 0;
    }

    this.clearFade();
    this.audio.volume = Math.min(0.05, this.targetVolume);
    const playPromise = this.audio.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        this.playing = false;
      });
    }

    this.playing = true;
    this.fadeTo(this.targetVolume, 750);
    return true;
  }

  public stop(): void {
    this.clearFade();
    this.playing = false;
    if (!this.audio) return;
    const el = this.audio;
    el.pause();
    el.volume = 0;
  }

  public toggle(preset: MusicPreset, customUrl = "", volume?: number): boolean {
    const trimmedCustom = customUrl.trim();
    if (
      this.playing &&
      this.activePreset === preset &&
      this.activeCustomUrl === trimmedCustom
    ) {
      this.stop();
      return false;
    }
    return this.start(preset, trimmedCustom, volume);
  }

  public dispose(): void {
    this.clearFade();
    if (this.audio) {
      this.audio.pause();
      this.audio.src = "";
      this.audio = null;
    }
    this.activeSrc = "";
    this.activeCustomUrl = "";
    this.playing = false;
  }

  private clearFade(): void {
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
  }

  private fadeTo(targetVol: number, durationMs: number): void {
    if (!this.audio) return;
    const startVol = this.audio.volume;
    const steps = 15;
    const stepMs = Math.max(20, Math.round(durationMs / steps));
    let current = 0;
    this.fadeTimer = window.setInterval(() => {
      current += 1;
      if (!this.audio) {
        this.clearFade();
        return;
      }
      const ratio = Math.min(1, current / steps);
      this.audio.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * ratio));
      if (ratio >= 1) {
        this.clearFade();
      }
    }, stepMs);
  }
}
