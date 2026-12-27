import { expect, test } from "@playwright/test";
import { enterAs, noSidewaysScroll, removeOwnDemoCopy, switchTo } from "./demo";

removeOwnDemoCopy();

test("5: a family asks for an online consultation and books it", async ({ page }) => {
  await enterAs(page, /Liza Dela Cruz/);
  await page.getByRole("link", { name: /^Messages/ }).click();
  await page.getByRole("link", { name: "Ask a dietitian" }).click();
  await page.getByLabel("Your question").fill("Is brown rice better than white rice for Mama?");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Sent to the dietitians" })).toBeVisible();
  await noSidewaysScroll(page);

  await switchTo(page, /Maria Lim/);
  await page.getByRole("link", { name: "Consults", exact: true }).click();
  const card = page.getByRole("listitem").filter({ hasText: "brown rice better" });
  await card.getByText("Offer times online").click();
  const day = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  await card.getByLabel("Time 1").fill(`${day}T14:00`);
  await card.getByLabel("Meeting link").fill("https://meet.example/nutrisync");
  await card.getByRole("button", { name: "Send times" }).click();
  await expect(card.getByText("Pick a time", { exact: true })).toBeVisible();
  await noSidewaysScroll(page);

  await switchTo(page, /Liza Dela Cruz/);
  await page.getByRole("link", { name: /^Messages/ }).click();
  await page.getByRole("link", { name: "Ask a dietitian" }).click();
  const mine = page.getByRole("listitem").filter({ hasText: "brown rice better" });
  await mine.getByRole("button", { name: "Book this time" }).click();
  await expect(mine.getByRole("link", { name: "Join the meeting" })).toBeVisible();
});

test("5: a nurse's passed-on question reaches the doctor", async ({ page }) => {
  await enterAs(page, /Elena Reyes/);
  await page.getByRole("link", { name: /^Alerts/ }).click();
  const passed = page.getByRole("region", { name: "Questions passed to you" });
  await expect(passed.getByText(/Can Mama have mango/)).toBeVisible();
  await noSidewaysScroll(page);
  await passed.getByRole("button", { name: "✓ Mark as answered" }).click();
  await expect(passed).toHaveCount(0);
});

test("6: tube feeding, intake and output are recorded", async ({ page }) => {
  await enterAs(page, /Joy Santos/);
  await expect(page.getByRole("heading", { name: "Tube and IV feeds due" })).toBeVisible();
  await page.getByRole("link", { name: "Record this feed" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Andres Bautista: feeding and fluids" })).toBeVisible();
  await expect(page.getByText("Fed: Tube (enteral)")).toBeVisible();
  await expect(page.getByText("In 250 mL · Out 320 mL").first()).toBeVisible();
  await page.getByRole("button", { name: /^Record .* feed$/ }).click();
  await expect(page.getByText(/250 mL given \(Joy Santos, RN\)/)).toBeVisible();
  await page.getByLabel("Amount (mL)").fill("200");
  await page.getByLabel("What").selectOption("out:urine");
  await page.getByRole("button", { name: "Record", exact: true }).click();
  await expect(page.getByText("In 500 mL · Out 520 mL").first()).toBeVisible();
  await noSidewaysScroll(page);
});

test("7: vital signs, limits and alerts", async ({ page }) => {
  await enterAs(page, /Joy Santos/);
  const vitals = page.getByRole("region", { name: "Vital signs" });
  await expect(vitals.getByText("⚠ Temperature 38.4 is above the limit of 38")).toBeVisible();
  await vitals.getByRole("link", { name: "Teresa Navarro" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Teresa Navarro: vital signs" })).toBeVisible();
  await expect(page.getByText("Measure every 4 hours")).toBeVisible();
  await page.getByLabel(/^Blood pressure, upper \(mmHg\)/).first().fill("152");
  await page.getByRole("button", { name: "Save reading" }).click();
  await expect(page.getByText("⚠ Blood pressure, upper 152 is above the limit of 140")).toBeVisible();
  await noSidewaysScroll(page);
});

test("the sign-in page carries the tagline", async ({ page }) => {
  await page.goto("/signin");
  await expect(page.getByText("Connecting Patient Care Through Nutrition and Technology.")).toBeVisible();
});
