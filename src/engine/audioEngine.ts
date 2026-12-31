import type { MusicPreset } from "../../shared/schema";
import { resolveMusicTrack, resolveMusicUrl } from "../../shared/musicCatalog";

/**
 * Seamless looping Google Lyria ambient audio player with smooth fade-in / fade-out
 * and zero network bandwidth cost until the guest opens the cover or presses Play.
 */
export class AmbientChimePlayer {
  private audio: HTMLAudioElement | null = null;
  private fadeTimer: number | null = null;
  private activePreset: MusicPreset = "none";
  private activeSrc = "";
  private playing = false;

  public isPlaying(): boolean {
    return this.playing;
  }

  public getTrackLabel(preset: MusicPreset): string {
    const meta = resolveMusicTrack(preset);
    return meta ? `${meta.title} · Google Lyria` : "Silent";
  }

  public setPreset(preset: MusicPreset): void {
    this.activePreset = preset;
    if (preset === "none") {
      this.stop();
      return;
    }
    if (this.playing) {
      this.start(preset);
    }
  }

  public start(preset: MusicPreset): boolean {
    if (preset === "none" || typeof window === "undefined") {
      this.stop();
      return false;
    }
    const meta = resolveMusicTrack(preset);
    if (!meta) {
      this.stop();
      return false;
    }

    const url = resolveMusicUrl(meta.src);
    this.activePreset = preset;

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
    this.audio.volume = 0.04;
    const playPromise = this.audio.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        this.playing = false;
      });
    }

    this.playing = true;
    this.fadeTo(0.62, 750);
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

  public toggle(preset: MusicPreset): boolean {
    if (this.playing && this.activePreset === preset) {
      this.stop();
      return false;
    }
    return this.start(preset);
  }

  public dispose(): void {
    this.clearFade();
    if (this.audio) {
      this.audio.pause();
      this.audio.src = "";
      this.audio = null;
    }
    this.activeSrc = "";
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
