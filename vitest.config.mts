import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: { alias: { "server-only": here("./test/empty.ts"), "@": here(".") } },
  test: {
    include: ["lib/**/*.test.ts", "test/**/*.test.ts"],
    setupFiles: ["./test/env.ts"],
    // The database is remote, so allow for the distance.
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
