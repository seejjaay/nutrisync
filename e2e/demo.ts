import { createHash } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

process.loadEnvFile(".env.local");
export const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

export async function enterAs(page: Page, name: RegExp) {
  await page.goto("/demo");
  await page.getByRole("button", { name }).click();
  await expect(page).toHaveURL(/\/demo\/(patients|today|station|kitchen)$/);
}

export async function switchTo(page: Page, name: RegExp) {
  await page.getByRole("link", { name: "Switch account" }).click();
  await page.getByRole("button", { name }).click();
  await expect(page).toHaveURL(/\/demo\/(patients|today|station|kitchen)$/);
}

/** Each test makes its own demo copy; this removes that one and no other. */
export const removeOwnDemoCopy = () =>
  test.afterEach(async ({ context }) => {
    const token = (await context.cookies()).find((c) => c.name === "ns_demo_session")?.value;
    if (!token) return;
    const { data } = await db.from("sessions").select("accounts(clinic_id)")
      .eq("token_hash", createHash("sha256").update(token).digest("hex")).maybeSingle();
    const clinic = (data?.accounts as unknown as { clinic_id: string } | undefined)?.clinic_id;
    if (clinic) await db.from("clinics").delete().eq("id", clinic).eq("kind", "demo");
  });

export const noSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), page.url()).toBeLessThanOrEqual(0);
