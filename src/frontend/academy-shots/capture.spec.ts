import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { devices, type Page } from "@playwright/test";
import { SESSION_ANON, memberCodeRoutes, serveApi, signIn, singleTap, test, expect, type ApiRoute } from "../e2e/fixtures";
import { SHOTS, type Shot } from "./shots";
import * as demo from "./demoData";

/**
 * The academy's screenshots: one test per key in `SHOTS`, each serving friendly demo data for
 * Crusaders Squash Club, opening its screen, waiting for it to settle, and writing
 * `src/academy/public/shots/<key>.png`.
 *
 * <p>
 * <b>A shot of a broken page fails.</b> Every API call the screen makes must be answered by the
 * demo routes — the shared fixture's strict 501 is recorded, as is any other error status the
 * demo did not mean to give — and the screen must show no error, loading or empty state before it
 * is captured. Only a shot that was asked to show an empty state may show one.
 * </p>
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, "../../academy/public/shots");

const PHONE = devices["Pixel 7"];
const PHONE_USE = {
  viewport: PHONE.viewport,
  userAgent: PHONE.userAgent,
  isMobile: PHONE.isMobile,
  hasTouch: PHONE.hasTouch,
  deviceScaleFactor: Math.min(PHONE.deviceScaleFactor, 2),
};
const LAPTOP_USE = {
  viewport: { width: 1280, height: 800 },
  screen: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
  isMobile: false,
  hasTouch: false,
};

/** Error statuses a demo route gives ON PURPOSE (a live stream the screens fall back from). */
const MEANT: readonly RegExp[] = [
  /^503 POST \/api\/v1\/wallet\/stream-ticket$/,
  // The device contract v3 routes the shared fixture answers 404 — what an API without them says.
  /^404 GET \/api\/v1\/admin\/devices\/(network|member-codes)/,
];

type Recorded = { failures: string[] };

/**
 * `serveApi` with the demo's routes, plus a record of every answer that would make the shot a
 * picture of a broken page. A shot's own routes come first and win over the shared table for the
 * same method and path.
 */
async function serveDemo(page: Page, own: ApiRoute[], base: ApiRoute[]): Promise<Recorded> {
  const key = (r: ApiRoute) => `${(r.method ?? "GET").toUpperCase()} ${r.path}`;
  const mine = new Set(own.map(key));
  const routes = [...own, ...base.filter((r) => !mine.has(key(r)))];
  const recorded: Recorded = { failures: [] };
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (!url.pathname.startsWith("/api/")) return;
    const line = `${response.status()} ${response.request().method()} ${url.pathname}`;
    if (response.status() >= 400 && !MEANT.some((m) => m.test(line))) recorded.failures.push(line);
  });
  page.on("pageerror", (error) => { recorded.failures.push(`page error: ${error.message}`); });
  await serveApi(page, routes);
  // Registered after `serveApi`, so Playwright asks these first: a read whose answer depends on
  // its query string (the members list by status, the ledger by member). Anything else falls
  // through to the strict table.
  for (const q of demo.queryRoutes()) {
    await page.route(`**${q.path}**`, async (r) => {
      const url = new URL(r.request().url());
      if (r.request().method() !== "GET" || url.pathname !== q.path) return r.fallback();
      await r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(q.answer(url.searchParams)) });
    });
  }
  const stream = demo.controlBoardStream();
  await page.route(`**${stream.path}?**`, (r) => r.fulfill({ status: 200, contentType: stream.contentType, body: stream.body }));
  return recorded;
}

/** The screen is at rest: no route skeleton, spinner, busy region or error block, fonts in. */
async function settle(page: Page, recorded: Recorded, options: { allowEmpty?: boolean } = {}) {
  await page.evaluate(() => document.fonts.ready.then(() => null));
  const unsettled = (allowEmpty: boolean) => page.evaluate((allowEmpty) => {
    // A button's working layer is always in the DOM, faded to opacity 0 at rest.
    const visible = (el: Element) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const describe = (what: string) => (el: Element) =>
      `${what}: <${el.tagName.toLowerCase()}> "${(el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 120)}"`;
    const pick = (selector: string, what: string, needVisible = true) =>
      [...document.querySelectorAll(selector)].filter((el) => !needVisible || visible(el)).map(describe(what));
    return [
      ...pick('[data-slot="skeleton"], [data-slot="spinner"], [aria-busy="true"], [data-testid="boot-splash"]', "busy"),
      ...pick('[data-state-block="loading"]', "loading", false),
      ...pick('[data-state-block="error"], [data-chunk-unavailable]', "error", false),
      ...[...document.querySelectorAll('[role="alert"]')].filter((el) => /hit a problem/i.test(el.textContent ?? "")).map(describe("crash")),
      ...(allowEmpty ? [] : pick('main [data-state-block="empty"]', "empty")),
    ];
  }, allowEmpty);
  await expect.poll(async () => [...recorded.failures, ...await unsettled(Boolean(options.allowEmpty))], { timeout: 15_000, message: "the screen settled" }).toEqual([]);
  // Late layout (a lazy chart, a scroll-into-view) lands, and images decode.
  await page.waitForTimeout(500);
  await page.evaluate(async () => {
    await Promise.all([...document.images].map((img) => (img.complete ? null : img.decode().catch(() => null))));
  });
  await page.evaluate(() => document.fonts.ready.then(() => null));
}

/** Nothing the shot shows may say "credit" or carry the fixture's "no route" answer. */
async function checkWording(page: Page) {
  const text = await page.evaluate(() => document.body.innerText);
  expect(text, "the fixture's 501 answer leaked into the screen").not.toMatch(/no route for/i);
  expect(text, "no 'credit' wording in the product").not.toMatch(/\bcredits?\b|\bcr\b/i);
}

async function capture(page: Page, shot: Shot, recorded: Recorded, options: { allowEmpty?: boolean } = {}) {
  await settle(page, recorded, options);
  await checkWording(page);
  expect(recorded.failures, "every API call the screen made was answered by the demo").toEqual([]);
  mkdirSync(OUT, { recursive: true });
  await page.screenshot({ path: resolve(OUT, `${shot.key}.png`), animations: "disabled", caret: "hide" });
}

/**
 * The dev server's sign-in card carries a "Dev shortcuts" block that a production build drops
 * (`import.meta.env.DEV`). The academy shows the product, so the block is hidden for the shot.
 */
async function hideDevShortcut(page: Page) {
  const block = page.locator("div", { has: page.locator("> p", { hasText: /^Dev shortcuts$/ }) });
  await expect(block).toHaveCount(1);
  await block.evaluate((el) => { (el as HTMLElement).style.display = "none"; });
}

type Plan = {
  signedIn: boolean;
  routes: ApiRoute[];
  go: (page: Page) => Promise<void>;
  allowEmpty?: boolean;
};

const route = (path: string, body: unknown, method = "GET"): ApiRoute => ({ path, body, method });

/** What each shot serves and where it goes. */
const PLANS: Record<string, Plan> = {
  "m-login": {
    signedIn: false,
    routes: [route("/api/v1/whoami", SESSION_ANON), route("/api/v1/session", SESSION_ANON)],
    go: async (page) => {
      await page.goto("/login");
      await expect(page.getByRole("button", { name: /sign in/i }).first()).toBeVisible();
      await hideDevShortcut(page);
    },
  },
  "m-register": {
    signedIn: false,
    routes: [route("/api/v1/whoami", SESSION_ANON), route("/api/v1/session", SESSION_ANON)],
    go: async (page) => {
      await page.goto("/register");
      await expect(page.locator("main form, main").first()).toBeVisible();
    },
  },
  "m-get-started": {
    signedIn: true,
    routes: [],
    go: async (page) => { await page.goto("/get-started"); },
  },
  "m-how-it-works": {
    signedIn: true,
    routes: [],
    go: async (page) => { await page.goto("/how-it-works"); },
  },
  "m-my-code": {
    signedIn: true,
    routes: [],
    go: async (page) => {
      await page.goto("/my-code");
      await expect(page.getByRole("article", { name: "Your member pass" })).toBeVisible();
      await expect(page.getByLabel("Your code", { exact: true })).toHaveText(/\S/);
    },
  },
  "m-bookings": {
    signedIn: true,
    routes: [],
    go: async (page) => {
      await page.goto("/bookings");
      await page.locator('[role="grid"]').first().waitFor();
      await page.locator('[role="grid"] button[aria-label^="Book "]').first().waitFor();
    },
  },
  "m-book-sheet": {
    signedIn: true,
    routes: [],
    go: async (page) => {
      await page.goto("/bookings");
      await singleTap(page);
      await page.locator('[role="grid"] button[aria-label^="Book "]').first().click();
      await expect(page.getByRole("dialog")).toBeVisible();
    },
  },
  "m-booking-detail": {
    signedIn: true,
    routes: [],
    go: async (page) => { await page.goto(`/bookings/${demo.BOOKING}`); },
  },
  "m-invites": {
    signedIn: true,
    routes: [],
    go: async (page) => { await page.goto("/bookings/invites"); },
  },
  "m-inbox": {
    signedIn: true,
    routes: [],
    go: async (page) => { await page.goto("/inbox"); },
  },
  "m-wallet": {
    signedIn: true,
    routes: [],
    go: async (page) => { await page.goto("/wallet"); },
  },
  "m-buy": {
    signedIn: true,
    routes: [],
    go: async (page) => { await page.goto("/wallet/buy"); },
  },
  "m-activity": {
    signedIn: true,
    routes: [],
    go: async (page) => { await page.goto("/wallet/activity"); },
  },
  "m-profile": {
    signedIn: true,
    routes: [],
    go: async (page) => { await page.goto("/profile"); },
  },
  "m-results": {
    signedIn: true,
    routes: [],
    go: async (page) => { await page.goto("/profile/results"); },
  },

  "a-overview": { signedIn: true, routes: [], go: async (page) => { await page.goto("/admin"); } },
  "a-members": { signedIn: true, routes: [], go: async (page) => { await page.goto("/admin/members"); } },
  "a-member-detail": { signedIn: true, routes: [], go: async (page) => { await page.goto(`/admin/members/${demo.FOCUS_MEMBER}`); } },
  "a-member-wallet": { signedIn: true, routes: [], go: async (page) => { await page.goto(`/admin/members/${demo.FOCUS_MEMBER}/wallet`); } },
  "a-groups": { signedIn: true, routes: [], go: async (page) => { await page.goto("/admin/groups"); } },
  "a-packages": { signedIn: true, routes: [], go: async (page) => { await page.goto("/admin/packages"); } },
  "a-bookings": { signedIn: true, routes: [], go: async (page) => { await page.goto("/admin/bookings"); } },
  "a-transactions": { signedIn: true, routes: [], go: async (page) => { await page.goto("/admin/transactions"); } },
  "a-reports": { signedIn: true, routes: [], go: async (page) => { await page.goto("/admin/reports"); } },
  "a-control-board": {
    signedIn: true,
    routes: [],
    go: async (page) => {
      await page.goto("/admin/monitoring");
      await expect(page.getByText(/^Live · the club pushes changes/)).toBeVisible();
    },
  },
  "a-faults": { signedIn: true, routes: [], go: async (page) => { await page.goto("/admin/monitoring/faults"); } },
  "a-devices": { signedIn: true, routes: [], go: async (page) => { await page.goto("/admin/monitoring/devices"); } },
  "a-doors": { signedIn: true, routes: [], go: async (page) => { await page.goto("/admin/monitoring/doors"); } },
  "a-changes": { signedIn: true, routes: [], go: async (page) => { await page.goto("/admin/monitoring/changes"); } },
  "a-schedules": { signedIn: true, routes: [], go: async (page) => { await page.goto("/admin/schedules"); } },
  "a-courts": { signedIn: true, routes: [], go: async (page) => { await page.goto("/admin/courts"); } },
  "a-settings": { signedIn: true, routes: [], go: async (page) => { await page.goto("/admin/settings"); } },
  "a-webhooks": { signedIn: true, routes: [], go: async (page) => { await page.goto("/admin/webhooks"); } },
  "a-results": { signedIn: true, routes: [], go: async (page) => { await page.goto("/admin/results"); } },
};

async function run(page: Page, shot: Shot) {
  const plan = PLANS[shot.key];
  expect(plan, `a plan for ${shot.key}`).toBeTruthy();
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
  await page.clock.setFixedTime(demo.NOW_MS);
  if (plan.signedIn) await signIn(page);
  const base = shot.device === "phone" ? demo.memberRoutes() : demo.adminRoutes();
  const recorded = await serveDemo(page, [...plan.routes, ...memberCodeRoutes()], base);
  await plan.go(page);
  await capture(page, shot, recorded, { allowEmpty: plan.allowEmpty });
}

test.describe("phone — a member", () => {
  test.use(PHONE_USE);
  for (const shot of SHOTS.filter((s) => s.device === "phone")) {
    test(`${shot.key}: ${shot.title}`, async ({ page }) => { await run(page, shot); });
  }
});

test.describe("laptop — an administrator", () => {
  test.use(LAPTOP_USE);
  for (const shot of SHOTS.filter((s) => s.device === "laptop")) {
    test(`${shot.key}: ${shot.title}`, async ({ page }) => { await run(page, shot); });
  }
});
