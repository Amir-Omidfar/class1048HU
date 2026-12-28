import { defineConfig, devices } from "@playwright/test";
import path from "node:path";

const FRONTEND = path.join(__dirname, "..");
const CI = !!process.env.CI;

export default defineConfig({
  testDir: __dirname,
  outputDir: path.join(FRONTEND, "test-results"),
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: CI ? 2 : 4,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: CI ? [["list"], ["html", { open: "never", outputFolder: path.join(FRONTEND, "playwright-report") }]] : "list",
  use: { baseURL: "http://localhost:3100", trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], launchOptions: { args: ["--autoplay-policy=no-user-gesture-required"] } } },
    { name: "safari", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: [
    {
      command: "node --require ts-node/register/transpile-only test/e2e-server.ts",
      cwd: path.join(FRONTEND, "../backend"),
      url: "http://localhost:55103/sections",
      gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
      timeout: 60_000,
    },
    {
      command: "npx next build && npx next start -p 3100",
      cwd: FRONTEND,
      url: "http://localhost:3100",
      env: { E2E: "1", NEXT_PUBLIC_API_URL: "http://localhost:55103", NEXT_TELEMETRY_DISABLED: "1" },
      timeout: 240_000,
    },
  ],
});
