import { defineConfig } from "@playwright/test";

// Runs on the installed Edge browser at phone width. Set BASE_URL to test a deployed copy.
export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  timeout: 120_000,
  // A local run talks to a database far away, so allow for it.
  expect: { timeout: process.env.BASE_URL ? 20_000 : 30_000 },
  fullyParallel: true,
  workers: 2,
  reporter: "list",
  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:5299",
    channel: "msedge",
    viewport: { width: Number(process.env.WIDTH ?? 375), height: 812 },
    hasTouch: true,
  },
  webServer: process.env.BASE_URL
    ? undefined
    : { command: "npx next start -p 5299", url: "http://localhost:5299", reuseExistingServer: false },
});
