import { expect, test } from "@playwright/test";
import { enterAs, removeOwnDemoCopy } from "./demo";

removeOwnDemoCopy();

test("a nurse publishes a change, and the patient sees it and marks it done", async ({ page }) => {
  await enterAs(page, /Carla Mendoza/);
  await page.getByRole("link", { name: /Rosa Dela Cruz/ }).click();
  await page.getByRole("link", { name: "Edit routine" }).click();
  await page.getByRole("button", { name: "Edit Lunch" }).click();
  const lunch = page.getByRole("region", { name: "Lunch" });
  await lunch.getByLabel("Add a food").fill("carrot");
  await lunch.getByRole("button", { name: /Carrots, boiled/ }).click();
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Published" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

  await page.getByRole("link", { name: "Switch account" }).click();
  await page.getByRole("button", { name: /Rosa Dela Cruz/ }).click();
  await expect(page.getByText(/Carrots, boiled/)).toBeVisible();

  await page.getByRole("button", { name: /^Eaten: Breakfast/ }).click();
  const undo = page.getByRole("button", { name: "Undo Breakfast" });
  await expect(undo).toBeVisible();
  await expect(page.getByText("✓ Done by Rosa")).toBeVisible();
  await undo.click();
  await expect(page.getByRole("button", { name: /^Eaten: Breakfast/ })).toBeVisible();

  await page.getByRole("link", { name: "My routine" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "My routine" })).toBeVisible();
  await expect(page.getByText("If unavailable, approved instead:")).toBeVisible();
  await expect(page.getByRole("button", { name: /Edit|Publish/ })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

  // The builder's address sends a patient away.
  await page.goto("/demo/patients");
  await expect(page).toHaveURL(/\/demo\/today$/);
});

test("a food the patient is allergic to cannot be picked", async ({ page }) => {
  await enterAs(page, /Elena Reyes/);
  await page.getByRole("link", { name: /Miko Aquino/ }).click();
  await page.getByRole("link", { name: "Edit routine" }).click();
  await page.getByRole("button", { name: "Edit Snack" }).click();
  const snack = page.getByRole("region", { name: "Snack" });
  await snack.getByLabel("Add a food").fill("peanut");
  await expect(snack.getByRole("button", { name: /Peanut butter/ })).toBeDisabled();
  await expect(snack.getByText("⚠ Allergy").first()).toBeVisible();
});
