import { SILENT_LEVELS, type AudioLevels } from "@/systems/audio/levels";

export type { AudioLevels } from "@/systems/audio/levels";
export { SILENT_LEVELS } from "@/systems/audio/levels";

export interface AudioReactiveFrame {
  swayX: number;
  swayY: number;
  rotation: number;
  brightness: number;
  twinkle: number;
  swarmGlow: number;
}

const ATTACK_RATE = 9;
const RELEASE_RATE = 2.2;
const MAX_DT = 0.1;
const SWAY_PX = 6;
const ROTATION_RAD = 0.008;
const BRIGHTNESS_GAIN = 0.35;
const TWINKLE_GAIN = 0.4;
const SWARM_GAIN = 0.25;

function approach(current: number, target: number, dt: number): number {
  const rate = target > current ? ATTACK_RATE : RELEASE_RATE;
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export class AudioReactiveSpace {
  readonly frame: AudioReactiveFrame = {
    swayX: 0,
    swayY: 0,
    rotation: 0,
    brightness: 1,
    twinkle: 1,
    swarmGlow: 1,
  };

  private bass = 0;
  private mid = 0;
  private high = 0;
  private level = 0;
  private elapsed = 0;

  update(dt: number, levels: AudioLevels | null): AudioReactiveFrame {
    const step = Math.min(Math.max(dt, 0), MAX_DT);
    this.elapsed += step;

    const src = levels ?? SILENT_LEVELS;
    const bass = clamp01(src.bass);
    const mid = clamp01(src.mid);
    const high = clamp01(src.high);
    const level = clamp01(src.level);

    this.bass = approach(this.bass, bass, step);
    this.mid = approach(this.mid, mid, step);
    this.high = approach(this.high, high, step);
    this.level = approach(this.level, level, step);

    const t = this.elapsed;
    const sway = this.bass * SWAY_PX;

    this.frame.swayX =
      Math.sin(t * 0.21) * sway + Math.sin(t * 0.07) * sway * 0.4;
    this.frame.swayY = Math.cos(t * 0.17) * sway * 0.7;
    this.frame.rotation = Math.sin(t * 0.13) * this.mid * ROTATION_RAD;
    this.frame.brightness = 1 + this.level * BRIGHTNESS_GAIN;
    this.frame.twinkle = 1 + this.high * TWINKLE_GAIN;
    this.frame.swarmGlow = 1 + (this.bass * 0.6 + this.mid * 0.4) * SWARM_GAIN;

    return this.frame;
  }

  reset(): void {
    this.bass = 0;
    this.mid = 0;
    this.high = 0;
    this.level = 0;
    this.elapsed = 0;
    this.frame.swayX = 0;
    this.frame.swayY = 0;
    this.frame.rotation = 0;
    this.frame.brightness = 1;
    this.frame.twinkle = 1;
    this.frame.swarmGlow = 1;
  }
}
