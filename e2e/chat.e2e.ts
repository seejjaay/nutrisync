import { expect, test } from "@playwright/test";
import { enterAs, noSidewaysScroll, removeOwnDemoCopy, switchTo } from "./demo";

removeOwnDemoCopy();

test("family and care team talk, and private stays private", async ({ page }) => {
  await enterAs(page, /Liza Dela Cruz/);
  await page.getByRole("link", { name: /^Messages/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Messages" })).toBeVisible();
  await noSidewaysScroll(page);
  await page.getByRole("link", { name: /Rosa Dela Cruz’s care group/ }).click();
  await page.getByLabel("Your message").fill("We found the tilapia today.");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("list", { name: "Messages in this conversation" }).getByText("We found the tilapia today.")).toBeVisible();
  await expect(page.getByLabel("Your message")).toHaveValue("");
  await noSidewaysScroll(page);

  await page.goto("/demo/messages");
  await page.getByRole("link", { name: /Dr\. Elena Reyes/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Dr. Elena Reyes" })).toBeVisible();
  await expect(page.getByText("Only the two of you can read this.")).toBeVisible();
  const privateAddress = new URL(page.url()).pathname;

  // Rosa cannot open her daughter's private thread, even with the exact address.
  await switchTo(page, /Rosa Dela Cruz/);
  await page.goto(privateAddress);
  await expect(page.getByRole("heading", { name: "That page isn't here" })).toBeVisible();

  await page.goto("/demo/messages");
  await expect(page.getByRole("link", { name: /My care group/ })).toContainText("We found the tilapia today.");
});

test("a patient under 18 cannot open messages, even by address", async ({ page }) => {
  await enterAs(page, /Elena Reyes/);
  await page.getByRole("link", { name: /^Messages/ }).click();
  await page.getByRole("link", { name: /Miko Aquino’s care group/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Miko Aquino’s care group" })).toBeVisible();
  const group = new URL(page.url()).pathname;

  await switchTo(page, /Miko Aquino/);
  await expect(page.getByRole("link", { name: /^Messages/ })).toHaveCount(0);
  for (const address of [group, "/demo/messages"]) {
    await page.goto(address);
    await expect(page).toHaveURL(/\/demo\/today$/);
  }
});

test("the routine prints as one clean sheet", async ({ page }) => {
  await enterAs(page, /Rosa Dela Cruz/);
  await page.getByRole("link", { name: "My routine" }).click();
  await page.getByRole("link", { name: "Print this routine" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Rosa Dela Cruz" })).toBeVisible();
  await expect(page.getByText("Check the app for the latest version.")).toBeVisible();
  await expect(page.getByText("Instead of Losartan 50 mg")).toBeVisible();
  await noSidewaysScroll(page);

  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("button", { name: "Print" })).toBeHidden();
  await expect(page.getByRole("complementary", { name: "Demo mode" })).toBeHidden();
  // One sheet of A4.
  const pdf = await page.pdf({ format: "A4", margin: { top: "12mm", bottom: "12mm", left: "12mm", right: "12mm" } });
  expect(pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g)).toHaveLength(1);
});
