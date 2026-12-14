import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);
/** A second app server with accounts turned on, talking to a local Supabase stand-in (tests/e2e/cloud.spec.ts). */
export const CLOUD_PORT = Number(process.env.E2E_CLOUD_PORT ?? 3101);
export const MOCK_SUPABASE_PORT = Number(process.env.MOCK_SUPABASE_PORT ?? 54399);

// Chromium needs a UTF-8 locale on Linux to save downloads with Hebrew
// file names; minimal containers often have none set.
if (process.platform === "linux" && !process.env.LANG && !process.env.LC_ALL) process.env.LANG = "C.UTF-8";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  retries: 0,
  reporter: [["list"]],
  expect: { toHaveScreenshot: { animations: "disabled" } },
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      // Run `npm run build` first (the test:e2e script does this). Local-only: no cloud settings.
      command: `npx next start -p ${PORT}`,
      port: PORT,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { SUPABASE_URL: "", SUPABASE_PUBLISHABLE_KEY: "" },
    },
    {
      command: `node tests/e2e/mock-supabase.mjs ${MOCK_SUPABASE_PORT}`,
      port: MOCK_SUPABASE_PORT,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `npx next start -p ${CLOUD_PORT}`,
      port: CLOUD_PORT,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { SUPABASE_URL: `http://localhost:${MOCK_SUPABASE_PORT}`, SUPABASE_PUBLISHABLE_KEY: "test-publishable-key" },
    },
  ],
});
