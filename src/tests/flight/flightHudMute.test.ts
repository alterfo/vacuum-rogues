import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Container } from "pixi.js";

import type { Renderer } from "@/presentation/Renderer";
import type { GameEngine } from "@/systems/GameEngine";
import { FlightHud } from "@/presentation/flight/FlightHud";
import { MUTED_KEY, isAudioMuted } from "@/systems/settings/gameSettings";

class MemoryStore {
  private data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

function makeRenderer(uiLayer: Container, w = 800, h = 600): Renderer {
  return {
    app: { screen: { width: w, height: h } },
    stage: new Container(),
    uiLayer,
    gameLayer: new Container(),
  } as unknown as Renderer;
}

function build(setMuted = vi.fn()): {
  hud: FlightHud;
  setMuted: typeof setMuted;
} {
  const uiLayer = new Container();
  const renderer = makeRenderer(uiLayer);
  const gameEngine = {
    galaxy: { gameDays: 0 },
    audio: {
      playUiClick: () => {},
      playUiHover: () => {},
      playToast: () => {},
      setMuted,
    },
    questManager: {},
    player: { getReputation: () => 0 },
  } as unknown as GameEngine;
  return {
    hud: new FlightHud(renderer, gameEngine, uiLayer),
    setMuted,
  };
}

function muteButtonContainer(hud: FlightHud): Container | null {
  const h = hud as unknown as { muteButton: { container: Container } | null };
  return h.muteButton?.container ?? null;
}

function buttonLabel(hud: FlightHud): string {
  const h = hud as unknown as {
    muteButton: { container: Container } | null;
  };
  const container = h.muteButton?.container;
  if (!container) throw new Error("mute button missing");
  const texts = container.children.filter(
    (c): c is Container & { text: string } => "text" in c,
  );
  return texts.map((c) => c.text).join("");
}

describe("FlightHud — sound toggle", () => {
  let store: MemoryStore;

  beforeEach(() => {
    store = new MemoryStore();
    vi.stubGlobal("localStorage", store);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows a sound button next to the speed button", () => {
    const { hud, setMuted } = build();
    hud.initialize();

    const button = muteButtonContainer(hud);
    expect(button).not.toBeNull();
    expect(button?.visible).toBe(true);
    expect(setMuted).toHaveBeenCalledWith(false);

    hud.destroy();
  });

  it("mutes audio, persists the flag and flips the label", () => {
    const { hud, setMuted } = build();
    hud.initialize();

    expect(buttonLabel(hud)).toContain("ON");
    hud.toggleMute();

    expect(hud.isMuted()).toBe(true);
    expect(setMuted).toHaveBeenLastCalledWith(true);
    expect(isAudioMuted(store)).toBe(true);
    expect(buttonLabel(hud)).toContain("OFF");

    hud.toggleMute();
    expect(hud.isMuted()).toBe(false);
    expect(store.getItem(MUTED_KEY)).toBe("false");

    hud.destroy();
  });

  it("restores the saved mute flag on start", () => {
    store.setItem(MUTED_KEY, "true");
    const { hud, setMuted } = build();
    hud.initialize();

    expect(hud.isMuted()).toBe(true);
    expect(setMuted).toHaveBeenCalledWith(true);
    expect(buttonLabel(hud)).toContain("OFF");

    hud.destroy();
  });

  it("keeps one button after a font-scale rebuild", () => {
    const { hud } = build();
    hud.initialize();

    hud.refreshFontScale();

    expect(muteButtonContainer(hud)).not.toBeNull();
    hud.destroy();
  });
});
