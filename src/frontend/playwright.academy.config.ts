import { defineConfig } from "@playwright/test";

/**
 * The academy's screenshot suite (`npm run academy:shots`).
 *
 * <p>
 * Not a test of the product: it drives the same dev build the e2e suite drives, answers the API
 * from friendly demo fixtures, and writes one PNG per screen into `src/academy/public/shots/` for
 * the training site. It still FAILS a shot whose screen is in an error, loading or empty state, or
 * that asked the API for something the fixtures do not answer — a shot of a broken page is worse
 * than no shot.
 * </p>
 *
 * <p>
 * The conventions are `playwright.config.ts`'s, copied rather than imported so neither file's
 * project list leaks into the other: the browser runs in America/New_York (screens must write
 * the club's time, not the reader's), Node runs in UTC, `PW_PORT` moves the dev server, and
 * `PLAYWRIGHT_CHROMIUM_PATH` points at a browser the runner already has.
 * </p>
 *
 * <p>
 * One project. Each shot's device (Pixel 7 for a member's phone, a 1280 × 800 laptop for the
 * admin console) is set per `describe` block in the spec, so a key runs exactly once.
 * </p>
 */
const launchOptions = process.env.PLAYWRIGHT_CHROMIUM_PATH
  ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH }
  : {};

const BROWSER_ZONE = "America/New_York";
process.env.TZ = "UTC";

const PORT = process.env.PW_PORT ?? "4173";
const LOCAL_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./academy-shots",
  fullyParallel: true,
  // A shot that only passes on a retry captured a page that was not ready the first time.
  retries: 0,
  forbidOnly: !!process.env.CI,
  timeout: 60_000,

  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? LOCAL_URL,
    timezoneId: BROWSER_ZONE,
    colorScheme: "light",
    contextOptions: { reducedMotion: "reduce" },
    trace: "retain-on-failure",
    launchOptions,
  },

  projects: [{ name: "academy" }],

  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "npm run dev",
        env: { VITE_DEV_PORT: PORT },
        url: LOCAL_URL,
        reuseExistingServer: process.env.PW_REUSE_SERVER === "1",
        timeout: 60_000,
      },
});
