import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

process.loadEnvFile(".env.local");
const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

// Each test makes its own demo copy, and removes it afterwards.
async function enterAs(page: Page, name: RegExp) {
  await page.goto("/demo");
  await page.getByRole("button", { name }).click();
  await expect(page).toHaveURL(/\/demo\/(patients|today)$/);
}
test.afterEach(async ({ context }) => {
  const token = (await context.cookies()).find((c) => c.name === "ns_demo_session")?.value;
  if (!token) return;
  const { createHash } = await import("node:crypto");
  const { data } = await db.from("sessions").select("accounts(clinic_id)")
    .eq("token_hash", createHash("sha256").update(token).digest("hex")).maybeSingle();
  const clinic = (data?.accounts as unknown as { clinic_id: string } | undefined)?.clinic_id;
  if (clinic) await db.from("clinics").delete().eq("id", clinic).eq("kind", "demo");
});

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
