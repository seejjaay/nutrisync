import { expect, test } from "@playwright/test";
import { enterAs, noSidewaysScroll, removeOwnDemoCopy, switchTo } from "./demo";

removeOwnDemoCopy();

test("what a patient can't get reaches the care team", async ({ page }) => {
  await enterAs(page, /Rosa Dela Cruz/);

  // A food: pick one of the swaps offered.
  await page.getByRole("button", { name: "Not available: Lunch" }).click();
  const lunch = page.getByRole("group", { name: "Lunch is not available" });
  await lunch.getByRole("button", { name: "Tilapia, cooked" }).click();
  await lunch.getByRole("button", { name: /Choose/ }).first().click();
  await expect(page.getByText(/instead of Tilapia, cooked\. Your care team was told/)).toBeVisible();

  // A medicine with an approved alternative.
  await page.getByRole("button", { name: "Not available: Losartan 50 mg" }).click();
  await page.getByRole("button", { name: "Use this instead" }).click();
  await expect(page.getByRole("heading", { name: "Losartan 25 mg" })).toBeVisible();

  // One without: nothing is suggested.
  await page.getByRole("button", { name: "Not available: Metformin 500 mg" }).first().click();
  const metformin = page.getByRole("group", { name: "Metformin 500 mg is not available" });
  await expect(metformin.getByText("No alternative has been approved")).toBeVisible();
  await metformin.getByRole("button", { name: "Tell my care team" }).click();
  await expect(page.getByText("Check with them before changing this medicine")).toBeVisible();
  await noSidewaysScroll(page);

  await page.getByRole("link", { name: "Progress" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Your week" })).toBeVisible();
  await expect(page.getByText("Meals followed")).toBeVisible();
  await noSidewaysScroll(page);

  await switchTo(page, /Elena Reyes/);
  await expect(page.getByRole("link", { name: /Rosa Dela Cruz.*not available/ })).toBeVisible();
  await page.getByRole("link", { name: /^Alerts/ }).click();
  const reports = page.getByRole("region", { name: "Not available" });
  await expect(reports.getByText("Metformin 500 mg wasn’t available.")).toBeVisible();
  await expect(reports.getByText("No replacement. Please contact Rosa.")).toBeVisible();
  await noSidewaysScroll(page);
  await page.getByRole("button", { name: "Mark as seen: Metformin 500 mg for Rosa Dela Cruz" }).click();
  await expect(reports.getByText("Metformin 500 mg wasn’t available.")).toHaveCount(0);

  await page.getByRole("link", { name: /^Patients/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Patients" })).toBeVisible();
  await page.getByRole("link", { name: /Rosa Dela Cruz/ }).click();
  await page.getByRole("link", { name: "View progress" }).click();
  await expect(page.getByRole("heading", { name: "Day by day" })).toBeVisible();
  await noSidewaysScroll(page);
});
