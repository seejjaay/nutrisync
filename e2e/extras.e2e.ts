import { expect, test } from "@playwright/test";
import { enterAs, noSidewaysScroll, removeOwnDemoCopy } from "./demo";

removeOwnDemoCopy();

test("lab results, vital charts and the station chime", async ({ page }) => {
  await enterAs(page, /Joy Santos/);
  const sound = page.getByRole("button", { name: /Sound/ });
  await sound.click();
  await expect(sound).toHaveText(/Sound on/);
  await noSidewaysScroll(page);

  await page.getByRole("link", { name: /Teresa Navarro.*Room 302/ }).click();
  await page.getByRole("link", { name: /^Lab results/ }).click();
  await expect(page.getByText("Potassium:")).toBeVisible();
  await page.getByRole("textbox", { name: "Test", exact: true }).fill("Creatinine");
  await page.getByRole("textbox", { name: "Result", exact: true }).fill("0.9");
  await page.getByRole("textbox", { name: "Unit", exact: true }).fill("mg/dL");
  await page.getByRole("button", { name: "Save result" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Creatinine:" })).toContainText("0.9 mg/dL");
  await noSidewaysScroll(page);

  await page.getByRole("link", { name: /Teresa Navarro$/ }).click();
  await page.getByRole("link", { name: /^Vital signs/ }).click();
  await expect(page.getByRole("img", { name: /^Temperature: 36.8, 36.9, 37.1, 38.4/ })).toBeVisible();
  await expect(page.getByText("Limit 38")).toBeVisible();
  await noSidewaysScroll(page);
});

test("a dish the care team adds can go into a meal, unless the patient is allergic", async ({ page }) => {
  await enterAs(page, /Anna Sy/);
  await page.getByRole("link", { name: /Teresa Navarro/ }).click();
  await page.getByRole("link", { name: "Edit routine" }).click();
  await page.getByRole("button", { name: /^Edit (Breakfast|Lunch|Dinner|Snack)$/ }).first().click();

  const add = async (name: string, allergen: string) => {
    await page.getByText("＋ Add a food that isn’t listed").click();
    const form = page.getByRole("group", { name: "New food" });
    await form.getByLabel("Name of the food").fill(name);
    await form.getByLabel("One portion is").fill("1 bowl");
    await form.getByLabel("Calories (kcal)").fill("180");
    await form.getByLabel(allergen).check();
    await form.getByRole("button", { name: "Save to our foods" }).click();
  };
  await add("Chicken tinola", "None of these");
  await expect(page.getByRole("status").filter({ hasText: "added to this meal" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove Chicken tinola" })).toBeVisible();
  await noSidewaysScroll(page);

  await page.getByText("＋ Add a food that isn’t listed").click();
  await add("Sinigang na hipon", "shellfish");
  await expect(page.getByRole("status").filter({ hasText: "allergic to shrimp" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove Sinigang na hipon" })).toHaveCount(0);
});
