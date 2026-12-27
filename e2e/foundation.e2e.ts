import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

process.loadEnvFile(".env.local");
const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const run = `e${Date.now().toString(36)}`;
const PASSWORD = "correct-horse-battery";
const clinics: string[] = [];

function firstDoctor(tag: string) {
  const out = execFileSync(process.execPath, ["scripts/create-doctor.mjs", `Dr. ${tag}`, `${tag}.${run}@test.invalid`, `Test ${tag} ${run}`], { encoding: "utf8" });
  clinics.push(out.match(/Clinic id: (\S+)/)![1]);
  return { email: `${tag}.${run}@test.invalid`, invite: new URL(out.match(/(http\S+\/invite\/\S+)/)![1]).pathname };
}

test.afterAll(async () => {
  if (clinics.length) await db.from("clinics").delete().in("id", clinics);
});

async function setPassword(page: Page, invite: string) {
  await page.goto(invite);
  await page.getByLabel("New password").fill(PASSWORD);
  await page.getByLabel("Type it again").fill(PASSWORD);
  await page.getByRole("button", { name: "Save password" }).click();
}

async function inviteFrom(page: Page, name: string) {
  await page.getByRole("button", { name: `Sign-in link for ${name}` }).click();
  return new URL(await page.getByRole("textbox", { name: `Sign-in link for ${name}` }).inputValue()).pathname;
}

test("a real clinic: first doctor, a patient, and what the patient can reach", async ({ page, browser }) => {
  const doctor = firstDoctor("alpha");
  await setPassword(page, doctor.invite);
  await expect(page).toHaveURL(/\/patients$/);
  await expect(page.getByText("No patients yet")).toBeVisible();

  await page.getByLabel("Full name").fill("Nora Santos");
  await page.getByLabel("Date of birth").fill("1970-05-02");
  await page.getByLabel(/^Email/).fill(`nora.${run}@test.invalid`);
  await page.getByLabel("Food allergies").fill("shrimp, peanut");
  await page.getByRole("button", { name: "Save patient" }).click();
  await page.getByRole("link", { name: /Nora Santos/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Nora Santos" })).toBeVisible();
  const patientUrl = new URL(page.url()).pathname;
  const invite = await inviteFrom(page, "Nora Santos");

  const patient = await (await browser.newContext()).newPage();
  await setPassword(patient, invite);
  await expect(patient).toHaveURL(/\/today$/);
  await expect(patient.getByText("No routine yet")).toBeVisible();
  await expect(patient.getByText("Food: shrimp")).toBeVisible();

  // Care team pages send a patient home, whatever they type.
  await patient.goto(patientUrl);
  await expect(patient).toHaveURL(/\/today$/);
  await patient.goto("/team");
  await expect(patient).toHaveURL(/\/today$/);

  // The same browser has no way into demo mode's pages with a real sign-in.
  await patient.goto("/demo/today");
  await expect(patient).toHaveURL(/\/demo$/);
  await patient.goto("/account");
  await expect(patient.getByRole("link", { name: "Switch to demo mode" })).toHaveCount(0);

  // Another clinic's doctor cannot open her, even with the exact address.
  const other = await (await browser.newContext()).newPage();
  await setPassword(other, firstDoctor("bravo").invite);
  await expect(other).toHaveURL(/\/patients$/);
  await other.goto(patientUrl);
  await expect(other.getByRole("heading", { name: "That page isn't here" })).toBeVisible();

  // Signing out and back in with the password.
  await patient.getByRole("button", { name: "Sign out" }).click();
  await expect(patient).toHaveURL(/\/signin$/);
  await patient.getByLabel("Email").fill(`nora.${run}@test.invalid`);
  await patient.getByLabel("Password").fill("wrong-password-here");
  await patient.getByRole("button", { name: "Sign in" }).click();
  await expect(patient.getByRole("alert").filter({ hasText: "don't match" })).toBeVisible();
  await patient.getByLabel("Password").fill(PASSWORD);
  await patient.getByRole("button", { name: "Sign in" }).click();
  await expect(patient).toHaveURL(/\/today$/);
});

test("demo mode: switch in, switch account, and switch back", async ({ page }) => {
  await page.goto("/signin");
  await page.getByRole("link", { name: "Try demo mode" }).click();
  await page.getByRole("button", { name: /Elena Reyes/ }).click();
  await expect(page).toHaveURL(/\/demo\/patients$/);
  await expect(page.getByRole("complementary", { name: "Demo mode" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Rosa Dela Cruz/ })).toBeVisible();

  await page.getByRole("link", { name: "Switch account" }).click();
  await page.getByRole("button", { name: /Rosa Dela Cruz/ }).click();
  await expect(page).toHaveURL(/\/demo\/today$/);
  await expect(page.getByText("Food: peanut")).toHaveCount(0);
  await expect(page.getByText("Medicine: Penicillin")).toBeVisible();

  await page.getByRole("link", { name: "Switch to real mode" }).click();
  await expect(page).toHaveURL(/\/signin$/);
  await expect(page.getByRole("complementary", { name: "Demo mode" })).toHaveCount(0);

  // Remove this test's own demo copy, never whichever is newest: tests run side by side.
  const token = (await page.context().cookies()).find((c) => c.name === "ns_demo_session")!.value;
  const { data } = await db.from("sessions").select("accounts(clinic_id)")
    .eq("token_hash", createHash("sha256").update(token).digest("hex")).single();
  clinics.push((data!.accounts as unknown as { clinic_id: string }).clinic_id);
});

test("internal and unknown addresses are not pages", async ({ page }) => {
  for (const address of ["/real/signin", "/nothing-here", "/demo/nothing-here", "/404"]) {
    const response = await page.goto(address);
    expect(response?.status(), address).toBe(404);
  }
});

test("no page scrolls sideways at this width", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: /Elena Reyes/ }).click();
  await expect(page).toHaveURL(/\/demo\/patients$/);
  const mine = page.url();
  for (const address of ["/signin", "/demo", mine, "/demo/team", "/demo/account"]) {
    await page.goto(address);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), address).toBeLessThanOrEqual(0);
  }
  await page.goto(mine);
  await page.getByRole("link", { name: /Rosa Dela Cruz/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Rosa Dela Cruz");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
