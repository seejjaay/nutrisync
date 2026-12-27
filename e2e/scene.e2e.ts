import { expect, test } from "@playwright/test";
import { noSidewaysScroll } from "./demo";

test("the sign-in picture answers when its pieces are pressed", async ({ page }) => {
  await page.goto("/signin");
  const bubble = page.getByRole("status");
  await page.getByRole("button", { name: "Say hello to the nurse" }).click({ position: { x: 100, y: 40 } });
  await expect(bubble).toHaveText("Hi! I’m here to help.");
  await page.getByRole("button", { name: "Plate of food" }).click();
  await expect(bubble).toHaveText("Yum! Lunch is served.");
  await page.getByRole("button", { name: "Glass of water" }).press("Enter");
  await expect(bubble).toHaveText("Sip, sip. Fluids get logged.");
  await page.getByRole("button", { name: "Medicines" }).click();
  await expect(bubble).toHaveText("Medicine time, right on schedule.");
  await noSidewaysScroll(page);
});

test("with reduced motion the picture holds still but still answers", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/signin");
  await page.getByRole("button", { name: "Plate of food" }).click();
  await expect(page.getByRole("status")).toHaveText("Yum! Lunch is served.");
  const moving = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length);
  expect(moving).toBe(0);
});
