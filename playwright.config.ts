import { defineConfig, devices } from "@playwright/test";
import { config as loadEnv } from "dotenv";

// The password reset spec reads the emailed code from the DB (`DATABASE_URL`). Inline env wins.
loadEnv({ path: ".env.local", quiet: true });

/**
 * End-to-end tests against the running app + seeded local database.
 * Prereqs: `pnpm db:up && pnpm db:migrate && pnpm db:seed` and a dev server on :3000
 * (or let this config start one). Sign-in uses the seed users (see CLAUDE.md).
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
    locale: "es-MX",
    timezoneId: "America/Mexico_City",
  },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "pnpm dev",
        url: "http://localhost:3000/login",
        reuseExistingServer: true,
        timeout: 120_000,
      },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
