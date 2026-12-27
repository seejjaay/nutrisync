import { expect, test } from "@playwright/test";
import { enterAs, noSidewaysScroll, removeOwnDemoCopy } from "./demo";

removeOwnDemoCopy();

test("the station can show one kind of work, and never hides an urgent reading", async ({ page }) => {
  await enterAs(page, /Joy Santos/);
  const show = page.getByRole("group", { name: "Show" });
  const meal = page.getByRole("article", { name: "Snack for Teresa Navarro" });
  const alert = page.getByText("⚠ Temperature 38.4 is above the limit of 38");
  const ward = page.getByRole("heading", { name: "Patients in this ward" });
  await expect(meal).toBeVisible();

  await show.getByRole("button", { name: /^Medicines 1/ }).click();
  await expect(page.getByRole("button", { name: "✓ Given to Teresa" })).toBeVisible();
  await expect(meal).toBeHidden();
  await expect(ward).toBeHidden();
  await expect(alert).toBeVisible();
  await noSidewaysScroll(page);

  await show.getByRole("button", { name: /^Meals 1/ }).click();
  await expect(meal).toBeVisible();
  await expect(page.getByRole("button", { name: "✓ Given to Teresa" })).toBeHidden();

  await show.getByRole("button", { name: "All" }).click();
  await expect(meal).toBeVisible();
  await expect(ward).toBeVisible();
});

test("alerts can be narrowed to one kind", async ({ page }) => {
  await enterAs(page, /Elena Reyes/);
  await page.getByRole("link", { name: /^Alerts/ }).click();
  const show = page.getByRole("group", { name: "Show" });
  const passed = page.getByRole("region", { name: "Questions passed to you" });
  const unavailable = page.getByRole("region", { name: "Not available" });
  await expect(passed).toBeVisible();

  await show.getByRole("button", { name: /^Questions 1/ }).click();
  await expect(passed).toBeVisible();
  await expect(unavailable).toBeHidden();
  await noSidewaysScroll(page);

  await show.getByRole("button", { name: "All" }).click();
  await expect(unavailable).toBeVisible();
});
