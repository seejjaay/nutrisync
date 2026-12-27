import { expect, test } from "@playwright/test";
import { enterAs, noSidewaysScroll, removeOwnDemoCopy, switchTo } from "./demo";

removeOwnDemoCopy();

test("a meal problem holds the tray until the dietitian releases it", async ({ page }) => {
  await enterAs(page, /Joy Santos/);
  await expect(page.getByRole("heading", { level: 1, name: "Ward 3A station" })).toBeVisible();
  const meal = page.getByRole("article", { name: "Snack for Teresa Navarro" });
  await expect(meal.getByText("⚠ Allergy: shrimp")).toBeVisible();
  await expect(meal.getByText("Low salt")).toBeVisible();
  await expect(meal.getByText("Ward 3A, room 302")).toBeVisible();
  await expect(page.getByText("no tray. Fed Tube")).toBeVisible();
  // Medicines due are recorded at the station too.
  const given = page.getByRole("button", { name: "✓ Given to Teresa" });
  await given.click();
  await expect(given).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Saving" })).toHaveCount(0);
  await noSidewaysScroll(page);

  await meal.getByRole("button", { name: /^Report a problem/ }).click();
  await meal.getByLabel("Describe it").fill("Sore mouth, cannot chew the apple today.");
  await meal.getByRole("button", { name: "Hold this meal" }).click();
  await expect(meal.getByText("⚠ On hold: Wrong food")).toBeVisible();
  await expect(meal.getByRole("button", { name: /^Eaten:/ })).toBeDisabled();

  await switchTo(page, /Dante Ramos/);
  await expect(page.getByRole("heading", { level: 1, name: "Kitchen" })).toBeVisible();
  const tray = page.getByRole("article", { name: "Snack for Teresa Navarro" });
  await expect(tray.getByRole("button", { name: /^Tray ready/ })).toBeDisabled();
  await tray.getByLabel("Reply about Snack for Teresa Navarro").fill("We can mash it.");
  await tray.getByRole("button", { name: "Send" }).click();
  await expect(tray.getByText("We can mash it.")).toBeVisible();
  await noSidewaysScroll(page);
  // The kitchen has no way into a patient's record.
  await page.goto("/demo/patients");
  await expect(page).toHaveURL(/\/demo\/kitchen$/);

  await switchTo(page, /Maria Lim/);
  await page.getByRole("link", { name: /^Alerts/ }).click();
  await expect(page.getByText("We can mash it.")).toBeVisible();
  await page.getByRole("button", { name: "Release: Snack for Teresa Navarro" }).click();
  await expect(page.getByRole("button", { name: "Release: Snack for Teresa Navarro" })).toHaveCount(0);

  await switchTo(page, /Dante Ramos/);
  await tray.getByRole("button", { name: /^Tray ready/ }).click();
  await expect(tray.getByText(/Tray ready \(Dante Ramos\)/)).toBeVisible();

  await switchTo(page, /Joy Santos/);
  await meal.getByRole("button", { name: /^Checked:/ }).click();
  await expect(meal.getByText(/Checked \(Joy Santos/)).toBeVisible();
  await meal.getByRole("button", { name: /^Eaten:/ }).click();
  await expect(meal).toHaveCount(0);
});

test("notices follow a transfer once the new ward confirms", async ({ page }) => {
  await enterAs(page, /Ben Cruz/);
  await expect(page.getByRole("article", { name: "Snack for Grace Tolentino" })).toBeVisible();
  await expect(page.getByRole("article", { name: /Teresa/ })).toHaveCount(0);

  await switchTo(page, /Joy Santos/);
  await page.getByRole("button", { name: "✓ Confirm Noel has arrived" }).click();
  await expect(page.getByRole("link", { name: /Noel Garcia/ })).toBeVisible();
  await expect(page.getByText("Noel Garcia, room 310: no meal plan yet.")).toBeVisible();
  await page.getByRole("link", { name: /Teresa Navarro.*Room 302/ }).click();
  await expect(page.getByRole("heading", { name: "Meal profile" })).toBeVisible();
  await page.getByText("Move to another ward or room").click();
  await page.locator('select[name="ward"]').selectOption({ label: "Ward 3B" });
  await page.getByLabel("Room").fill("104");
  await page.getByRole("button", { name: "Move", exact: true }).click();
  await expect(page.getByText(/Moving to Ward 3B, room 104/)).toBeVisible();
  await noSidewaysScroll(page);

  await switchTo(page, /Ben Cruz/);
  await expect(page.getByRole("article", { name: /Teresa/ })).toHaveCount(0);
  await page.getByRole("button", { name: "✓ Confirm Teresa has arrived" }).click();
  await expect(page.getByRole("article", { name: "Snack for Teresa Navarro" }).getByText("Ward 3B, room 104")).toBeVisible();
});

test("an admitted patient only views, and the hospital's own pages fit the screen", async ({ page }) => {
  await enterAs(page, /Teresa Navarro/);
  await expect(page.getByText(/the nurses record meals and medicines/)).toBeVisible();
  await expect(page.getByRole("button", { name: /^Eaten:/ })).toHaveCount(0);
  await noSidewaysScroll(page);

  await switchTo(page, /Anna Sy/);
  await page.getByRole("link", { name: "Team" }).click();
  await page.getByText("＋ Add a ward").click();
  await page.getByLabel("Ward name").fill("Ward 4C");
  await page.getByRole("button", { name: "Save ward" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Ward added" })).toBeVisible();
  await noSidewaysScroll(page);

  await page.getByRole("link", { name: /^Patients/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Patients" })).toBeVisible();
  await page.getByRole("link", { name: /Teresa Navarro/ }).click();
  await page.getByRole("link", { name: "Edit routine" }).click();
  await expect(page.getByRole("heading", { name: "Diet and feeding" })).toBeVisible();
  await expect(page.getByLabel("Prescribed diet")).toHaveValue("Low salt");
  await noSidewaysScroll(page);
});
