import { describe, expect, it } from "vitest";
import { AudioReactiveSpace } from "@/presentation/audioReactive";
import { AudioManager } from "@/systems/AudioManager";
import type { AudioLevels } from "@/systems/audio/levels";

const LOUD: AudioLevels = { bass: 0.9, mid: 0.7, high: 0.6, level: 0.8 };
const FRAME = 1 / 60;

function run(
  space: AudioReactiveSpace,
  seconds: number,
  levels: AudioLevels | null,
): void {
  const frames = Math.round(seconds / FRAME);
  for (let i = 0; i < frames; i++) space.update(FRAME, levels);
}

describe("AudioReactiveSpace", () => {
  it("stays neutral while nothing plays", () => {
    const space = new AudioReactiveSpace();
    run(space, 3, null);
    expect(space.frame.swayX).toBe(0);
    expect(space.frame.swayY).toBe(0);
    expect(space.frame.rotation).toBe(0);
    expect(space.frame.brightness).toBe(1);
    expect(space.frame.twinkle).toBe(1);
    expect(space.frame.swarmGlow).toBe(1);
  });

  it("sways textures and brightens the background with bass", () => {
    const space = new AudioReactiveSpace();
    run(space, 1.5, LOUD);
    const frame = space.frame;
    expect(Math.abs(frame.swayX)).toBeGreaterThan(0.5);
    expect(Math.abs(frame.swayX)).toBeLessThanOrEqual(8.5);
    expect(frame.brightness).toBeGreaterThan(1.05);
    expect(frame.brightness).toBeLessThanOrEqual(1.35);
    expect(frame.twinkle).toBeGreaterThan(1.05);
    expect(frame.swarmGlow).toBeGreaterThan(1);
  });

  it("settles back to neutral when the music stops", () => {
    const space = new AudioReactiveSpace();
    run(space, 1.5, LOUD);
    run(space, 6, null);
    expect(space.frame.brightness).toBeCloseTo(1, 2);
    expect(Math.abs(space.frame.swayX)).toBeLessThan(0.3);
  });

  it("keeps the sway gentle on a huge frame delta", () => {
    const space = new AudioReactiveSpace();
    space.update(5, LOUD);
    expect(Math.abs(space.frame.swayX)).toBeLessThanOrEqual(8.5);
    expect(space.frame.brightness).toBeLessThanOrEqual(1.35);
  });

  it("clamps out-of-range levels", () => {
    const space = new AudioReactiveSpace();
    run(space, 2, { bass: 12, mid: 9, high: 9, level: 9 });
    expect(space.frame.brightness).toBeLessThanOrEqual(1.35);
    expect(space.frame.twinkle).toBeLessThanOrEqual(1.4);
  });

  it("resets to neutral", () => {
    const space = new AudioReactiveSpace();
    run(space, 1.5, LOUD);
    space.reset();
    expect(space.frame.brightness).toBe(1);
    expect(space.frame.swayX).toBe(0);
  });
});

describe("AudioManager.getLevels", () => {
  it("reports silence before a track starts", () => {
    const manager = new AudioManager();
    expect(manager.getLevels()).toEqual({
      bass: 0,
      mid: 0,
      high: 0,
      level: 0,
    });
    manager.destroy();
  });
});
