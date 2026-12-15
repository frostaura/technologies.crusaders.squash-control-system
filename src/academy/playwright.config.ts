import { defineConfig, devices } from "@playwright/test";

/**
 * The academy's browser test, against the BUILT site (`dist/`, served by `vite preview`), on a
 * phone and a laptop. A runner that already has a browser points PLAYWRIGHT_CHROMIUM_PATH at it.
 */
const launchOptions = process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {};
const PORT = process.env.ACADEMY_PORT ?? "5180";

export default defineConfig({
  testDir: "./tests-e2e",
  fullyParallel: true,
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["github"], ["list"]] : [["list"]],
  use: { baseURL: `http://localhost:${PORT}`, trace: "off" },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"], launchOptions } },
    { name: "laptop", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 800 }, launchOptions } },
  ],
  webServer: {
    command: "npx vite preview",
    env: { ACADEMY_PORT: PORT },
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
