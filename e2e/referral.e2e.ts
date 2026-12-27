import { expect, test } from "@playwright/test";
import { enterAs, noSidewaysScroll, removeOwnDemoCopy, switchTo } from "./demo";

removeOwnDemoCopy();

test("the family picks a time and the new doctor sends a note back", async ({ page }) => {
  await enterAs(page, /Liza Dela Cruz/);
  await page.getByRole("link", { name: /^Routine/ }).click();
  await page.getByRole("link", { name: /Referral to Dr\. Marco Villanueva/ }).click();
  await expect(page.getByRole("heading", { name: "What Dr. Marco Villanueva will see" })).toBeVisible();
  await noSidewaysScroll(page);
  await page.getByRole("radio").first().check();
  await page.getByRole("button", { name: "Book this time and share" }).click();
  await expect(page.getByText(/^Visit:/)).toBeVisible();

  await switchTo(page, /Marco Villanueva/);
  await page.getByRole("link", { name: /Rosa Dela Cruz/ }).click();
  await expect(page.getByRole("heading", { name: "Shared with Dr. Marco Villanueva" })).toBeVisible();
  await noSidewaysScroll(page);
  await page.getByRole("button", { name: "✓ Mark as seen" }).click();
  await page.getByLabel("Your note").fill("The plan looks right. No change for now.");
  await page.getByRole("button", { name: "Send note" }).click();
  await expect(page.getByRole("heading", { name: "Note from Dr. Marco Villanueva" })).toBeVisible();

  await switchTo(page, /Elena Reyes/);
  await page.getByRole("link", { name: /^Alerts/ }).click();
  await page.getByRole("link", { name: /Referral to Dr\. Marco Villanueva/ }).click();
  await expect(page.getByText("The plan looks right. No change for now.")).toBeVisible();
  await page.getByRole("button", { name: "✓ Mark as read" }).click();
  // Wait for the save to finish, not just for the label to change to "Saving".
  await expect(page.getByRole("button", { name: /Mark as read|Saving/ })).toHaveCount(0);
});

test("a doctor refers, and the new doctor offers times", async ({ page }) => {
  await enterAs(page, /Elena Reyes/);
  await page.getByRole("link", { name: /Miko Aquino/ }).click();
  await page.getByText("＋ Refer to another doctor").click();
  await page.locator('select[name="to"]').selectOption({ label: "Dr. Marco Villanueva" });
  await page.getByLabel(/^Reason/).fill("Please review the peanut allergy plan.");
  await page.getByRole("button", { name: "Send referral" }).click();
  await expect(page.getByRole("link", { name: /Referral to Dr\. Marco Villanueva/ })).toBeVisible();

  await switchTo(page, /Marco Villanueva/);
  await page.getByRole("link", { name: /Miko Aquino/ }).click();
  await expect(page.getByRole("heading", { name: /^Shared with/ })).toHaveCount(0);
  const soon = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel("Time 1").fill(`${soon}T10:00`);
  await page.getByRole("button", { name: "Send times to the family" }).click();
  await expect(page.getByRole("heading", { name: "Change the times you offered" })).toBeVisible();
  await noSidewaysScroll(page);

  // Miko is 9: it is his father who picks.
  await switchTo(page, /Miko Aquino/);
  await page.getByRole("link", { name: "My routine" }).click();
  await expect(page.getByRole("link", { name: /Referral to/ })).toHaveCount(0);
  await switchTo(page, /Ramon Aquino/);
  await page.getByRole("link", { name: /^Routine/ }).click();
  await page.getByRole("link", { name: /Referral to Dr\. Marco Villanueva/ }).click();
  await page.getByRole("radio").first().check();
  await page.getByRole("button", { name: "Book this time and share" }).click();
  await expect(page.getByText(/picked by Ramon Aquino/)).toBeVisible();
});
