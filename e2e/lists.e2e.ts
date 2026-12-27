import { expect, test } from "@playwright/test";
import { enterAs, noSidewaysScroll, removeOwnDemoCopy, switchTo } from "./demo";

removeOwnDemoCopy();

test("patients are grouped by ward and show what needs attention", async ({ page }) => {
  await enterAs(page, /Anna Sy/);
  await expect(page.getByRole("heading", { name: "Ward 3A" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ward 3B" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Teresa Navarro.*reading over limit/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Noel Garcia.*No meal plan/ })).toBeVisible();
  await noSidewaysScroll(page);

  await page.getByRole("link", { name: "Team" }).click();
  await expect(page.getByRole("heading", { name: "Nurses" })).toBeVisible();
  await expect(page.getByRole("button", { name: /for Ben Cruz/ })).toBeVisible();
  await noSidewaysScroll(page);
});

test("the kitchen sees trays by mealtime, with what to make", async ({ page }) => {
  await enterAs(page, /Dante Ramos/);
  await expect(page.getByRole("heading", { name: /^Snack,/ }).first()).toBeVisible();
  await expect(page.getByText(/^\d trays?: .*Diabetic/).first()).toBeVisible();
  await noSidewaysScroll(page);

  await switchTo(page, /Maria Lim/);
  await page.getByRole("link", { name: "Consults", exact: true }).click();
  await expect(page.getByText("Offer times online")).toBeVisible();
  await noSidewaysScroll(page);
});
