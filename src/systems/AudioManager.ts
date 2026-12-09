import { logger } from "@/utils/logger";
import { SILENT_LEVELS, type AudioLevels } from "./audio/levels";

export type TrackKey =
  | "explore_calm"
  | "explore_wonder"
  | "tension_low"
  | "combat"
  | "combat_boss"
  | "overmind"
  | "planet_hub"
  | "market"
  | "equipment_shop"
  | "governor_dialogue"
  | "text_quest"
  | "station_pirate"
  | "station_science"
  | "menu_main"
  | "news_alert";

export type SfxKey =
  | "warp"
  | "buy"
  | "sell"
  | "hit"
  | "land"
  | "reward"
  | "alarm"
  | "explosion"
  | "rankup"
  | "ui_click"
  | "ui_hover"
  | "toast";

const FADE_DURATION_MS = 1000;

export class AudioManager {
  private ctx: AudioContext | null = null;
  private currentTrackKey: TrackKey | null = null;
  private currentSource: AudioBufferSourceNode | null = null;
  private currentGain: GainNode | null = null;
  private cache = new Map<string, AudioBuffer>();
  private failedUrls = new Set<string>();
  private muted = false;
  private musicVolume = 0.7;
  private sfxVolume = 1.0;

  private analyser: AnalyserNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> | null = null;
  private levels: AudioLevels = { ...SILENT_LEVELS };
  private levelsAt = 0;

  private getContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    try {
      this.ctx = new AudioContext();
      return this.ctx;
    } catch {
      logger.warn("AudioManager: Web Audio API unavailable");
      return null;
    }
  }

  private async loadBuffer(url: string): Promise<AudioBuffer | null> {
    const cached = this.cache.get(url);
    if (cached) return cached;
    if (this.failedUrls.has(url)) return null;

    const ctx = this.getContext();
    if (!ctx) return null;

    try {
      const response = await fetch(url);
      if (!response.ok) {
        logger.warn(`AudioManager: audio not found at ${url}`);
        this.failedUrls.add(url);
        return null;
      }
      const arrayBuffer = await response.arrayBuffer();
      const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
      this.cache.set(url, audioBuffer);
      return audioBuffer;
    } catch {
      logger.warn(`AudioManager: failed to load ${url}`);
      this.failedUrls.add(url);
      return null;
    }
  }

  private resolveUrl(prefix: "mus" | "sfx", key: string): string {
    const base = import.meta.env?.BASE_URL || "/";
    const root = base.endsWith("/") ? base : `${base}/`;
    return `${root}audio/${prefix}_${key}.ogg`;
  }

  async playTrack(key: TrackKey): Promise<void> {
    if (this.currentTrackKey === key) return;

    const prevKey = this.currentTrackKey;
    this.currentTrackKey = key;

    const ctx = this.getContext();
    if (!ctx || this.muted) {
      this.currentTrackKey = prevKey;
      return;
    }

    if (ctx.state === "suspended") {
      await ctx.resume().catch(() => {});
    }

    const buffer = await this.loadBuffer(this.resolveUrl("mus", key));
    if (!buffer) {
      this.currentTrackKey = prevKey;
      return;
    }
    if (this.currentTrackKey !== key) return;

    this.fadeOutCurrent(ctx);

    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(0, ctx.currentTime);
    gainNode.gain.linearRampToValueAtTime(
      this.musicVolume,
      ctx.currentTime + FADE_DURATION_MS / 1000,
    );
    const analyser = this.ensureAnalyser(ctx);
    if (analyser) {
      gainNode.connect(analyser);
    } else {
      gainNode.connect(ctx.destination);
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(gainNode);
    source.start();

    this.currentSource = source;
    this.currentGain = gainNode;
    this.currentTrackKey = key;
  }

  stopTrack(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    this.fadeOutCurrent(ctx);
    this.currentTrackKey = null;
  }

  async playSfx(key: SfxKey): Promise<void> {
    const ctx = this.getContext();
    if (!ctx || this.muted) return;

    if (ctx.state === "suspended") {
      await ctx.resume().catch(() => {});
    }

    const buffer = await this.loadBuffer(this.resolveUrl("sfx", key));
    if (!buffer) return;

    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(this.sfxVolume, ctx.currentTime);
    gainNode.connect(ctx.destination);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = false;
    source.connect(gainNode);
    source.start();
    source.onended = () => {
      source.disconnect();
      gainNode.disconnect();
    };
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.stopTrack();
  }

  getMusicVolume(): number {
    return this.musicVolume;
  }

  private ensureAnalyser(ctx: AudioContext): AnalyserNode | null {
    if (this.analyser) return this.analyser;
    try {
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.6;
      analyser.connect(ctx.destination);
      this.analyser = analyser;
      this.freqBins = new Uint8Array(analyser.frequencyBinCount);
      return analyser;
    } catch {
      logger.warn("AudioManager: analyser unavailable");
      return null;
    }
  }

  getLevels(): AudioLevels {
    const analyser = this.analyser;
    const bins = this.freqBins;
    if (!analyser || !bins || !this.ctx || !this.currentGain || this.muted) {
      return SILENT_LEVELS;
    }
    const now =
      typeof performance !== "undefined" ? performance.now() : Date.now();
    if (now - this.levelsAt < 30) return this.levels;
    this.levelsAt = now;

    analyser.getByteFrequencyData(bins);
    const binHz = this.ctx.sampleRate / 2 / bins.length;
    const band = (fromHz: number, toHz: number): number => {
      const start = Math.max(0, Math.floor(fromHz / binHz));
      const end = Math.min(bins.length, Math.ceil(toHz / binHz));
      if (end <= start) return 0;
      let sum = 0;
      for (let i = start; i < end; i++) sum += bins[i];
      return sum / (end - start) / 255;
    };

    const bass = Math.min(1, band(20, 180) * 1.8);
    const mid = Math.min(1, band(180, 2000) * 1.9);
    const high = Math.min(1, band(2000, 9000) * 2.2);
    this.levels = {
      bass,
      mid,
      high,
      level: Math.min(1, (bass * 0.45 + mid * 0.4 + high * 0.15) * 1.6),
    };
    return this.levels;
  }

  setMusicVolume(volume: number): void {
    this.musicVolume = Math.max(0, Math.min(1, volume));
    if (this.currentGain && this.ctx) {
      this.currentGain.gain.setValueAtTime(
        this.musicVolume,
        this.ctx.currentTime,
      );
    }
  }

  setSfxVolume(volume: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, volume));
  }

  playUiClick(): void {
    this.playSfx("ui_click").catch(() => {});
  }

  playUiHover(): void {
    this.playSfx("ui_hover").catch(() => {});
  }

  playToast(): void {
    this.playSfx("toast").catch(() => {});
  }

  destroy(): void {
    this.fadeOutCurrent(this.ctx);
    this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.currentTrackKey = null;
    this.cache.clear();
    this.failedUrls.clear();
  }

  private fadeOutCurrent(ctx: AudioContext | null): void {
    if (!ctx || !this.currentGain || !this.currentSource) return;
    const gain = this.currentGain;
    const source = this.currentSource;
    gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(
      0,
      ctx.currentTime + FADE_DURATION_MS / 1000,
    );
    setTimeout(() => {
      try {
        source.stop();
      } catch {
        // already stopped
      }
    }, FADE_DURATION_MS + 50);
    this.currentSource = null;
    this.currentGain = null;
  }
}
