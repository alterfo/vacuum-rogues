import { test, expect, type Page } from "@playwright/test";
import { MainMenuPage } from "./page-objects/main-menu.page";
import { applyMockHeavySystems, waitForScene } from "./fixtures/mockHeavySystems";

const MUTED_KEY = "audioMuted";

async function enterFlight(page: Page): Promise<void> {
  const mainMenuPage = new MainMenuPage(page);
  await applyMockHeavySystems(page);
  await page.addInitScript(() => {
    window.localStorage.setItem(
      "sr_help_seen",
      JSON.stringify(["welcome", "RACE_SELECTION", "SPACE_FLIGHT", "STAR_MAP", "PLANET", "quest-journal", "combat", "refuel"]),
    );
  });
  await page.goto("/");
  await mainMenuPage.waitForMainMenu();
  await mainMenuPage.startNewGame();
  await mainMenuPage.selectRace("OUTLANDERS");
  await mainMenuPage.clickStartGame();
  await waitForScene(page, "SpaceFlightScene", 20_000);
}

async function muteButtonPoint(page: Page): Promise<{ x: number; y: number }> {
  const size = page.viewportSize();
  if (!size) throw new Error("no viewport");
  return { x: size.width - 20 - 26, y: size.height - 248 - 28 - 6 + 14 };
}

test.describe("Sound toggle in flight HUD", () => {
  test("sits on screen and mutes the music bus", async ({ page }) => {
    await enterFlight(page);

    const muted = await page.evaluate(
      (key) => window.localStorage.getItem(key),
      MUTED_KEY,
    );
    expect(muted).not.toBe("true");

    const point = await muteButtonPoint(page);
    await page.screenshot({
      path: "test-results/sound-toggle-on.png",
      clip: {
        x: point.x - 40,
        y: point.y - 30,
        width: 120,
        height: 80,
      },
    });

    await page.mouse.click(point.x, point.y);
    await expect
      .poll(() => page.evaluate((key) => window.localStorage.getItem(key), MUTED_KEY))
      .toBe("true");

    await page.mouse.click(point.x, point.y);
    await expect
      .poll(() => page.evaluate((key) => window.localStorage.getItem(key), MUTED_KEY))
      .toBe("false");
  });
});
