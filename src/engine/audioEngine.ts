import type { MusicPreset } from "../../shared/schema";

interface PresetPattern {
  notes: number[];
  wave: OscillatorType;
  intervalMs: number;
  gain: number;
  attack: number;
  release: number;
}

const PATTERNS: Record<Exclude<MusicPreset, "none">, PresetPattern> = {
  "royal-harp": {
    // Warm D-major pentatonic harp arpeggio
    notes: [293.66, 369.99, 440.0, 587.33, 659.25, 587.33, 440.0, 329.63],
    wave: "triangle",
    intervalMs: 680,
    gain: 0.055,
    attack: 0.04,
    release: 1.4,
  },
  "sitar-glow": {
    // Gentle Yaman-inspired resonant pluck
    notes: [261.63, 329.63, 369.99, 392.0, 493.88, 523.25, 392.0, 329.63],
    wave: "sine",
    intervalMs: 760,
    gain: 0.06,
    attack: 0.03,
    release: 1.7,
  },
  "piano-box": {
    // Soft lullaby music box in F major
    notes: [349.23, 440.0, 523.25, 659.25, 587.33, 523.25, 440.0, 392.0],
    wave: "sine",
    intervalMs: 720,
    gain: 0.05,
    attack: 0.02,
    release: 1.5,
  },
  "gala-chimes": {
    // Jazzy champagne Rhodes-like chime chord progression
    notes: [246.94, 311.13, 369.99, 466.16, 493.88, 369.99, 329.63, 293.66],
    wave: "triangle",
    intervalMs: 820,
    gain: 0.048,
    attack: 0.06,
    release: 1.8,
  },
};

export class AmbientChimePlayer {
  private ctx: AudioContext | null = null;
  private timer: number | null = null;
  private step = 0;
  private playing = false;
  private preset: MusicPreset = "royal-harp";

  public isPlaying(): boolean {
    return this.playing;
  }

  public setPreset(preset: MusicPreset): void {
    this.preset = preset;
    if (preset === "none") {
      this.stop();
    } else if (this.playing) {
      this.stop();
      this.start(preset);
    }
  }

  public start(preset?: MusicPreset): boolean {
    if (preset) this.preset = preset;
    if (this.preset === "none") return false;
    if (typeof window === "undefined") return false;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }

    if (this.timer !== null) {
      window.clearInterval(this.timer);
    }

    this.playing = true;
    const activePreset = this.preset;
    const pattern = PATTERNS[activePreset];
    this.playNote(pattern);
    this.timer = window.setInterval(() => {
      if (!this.playing) return;
      this.playNote(pattern);
    }, pattern.intervalMs);
    return true;
  }

  public stop(): void {
    this.playing = false;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  public toggle(preset?: MusicPreset): boolean {
    if (this.playing) {
      this.stop();
      return false;
    }
    return this.start(preset);
  }

  public dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }

  private playNote(pattern: PresetPattern): void {
    if (!this.ctx || this.ctx.state !== "running") return;
    const freq = pattern.notes[this.step % pattern.notes.length];
    this.step += 1;
    if (!freq) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const gainNode = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = pattern.wave;
    osc.frequency.setValueAtTime(freq, now);

    overtone.type = "sine";
    overtone.frequency.setValueAtTime(freq * 2, now);

    const overtoneGain = this.ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.18, now);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1600, now);

    gainNode.gain.setValueAtTime(0.0001, now);
    gainNode.gain.linearRampToValueAtTime(pattern.gain, now + pattern.attack);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + pattern.release);

    osc.connect(filter);
    overtone.connect(overtoneGain);
    overtoneGain.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(this.ctx.destination);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + pattern.release + 0.05);
    overtone.stop(now + pattern.release + 0.05);
  }
}
