import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** The content the build produced — the test walks what was actually published. */
const content = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../src/generated/content.json"), "utf8"),
) as { order: string[]; flows: Record<string, { id: string; title: string; steps: unknown[]; path: string; screen?: string }>; shots: Record<string, { src?: string }> };

const firstPlayer = content.order.find((id) => id.startsWith("PLY-"))!;
const firstAdmin = content.order.find((id) => id.startsWith("ADM-"))!;

test("the home page offers both paths and nothing on it errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "Learn it step by step." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Players", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Administrators", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a player walks a lesson step by step, finishes it, and the path remembers", async ({ page }) => {
  const flow = content.flows[firstPlayer];
  await page.goto("./#/path/players");
  await page.getByRole("link", { name: "Start: " + firstPlayer }).click();
  await expect(page).toHaveURL(new RegExp(`#/flow/${firstPlayer}$`));
  await expect(page.getByRole("heading", { level: 1, name: flow.title })).toBeVisible();
  await expect(page.getByText(`of ${flow.steps.length}`, { exact: false }).first()).toBeVisible();

  for (let n = 2; n <= flow.steps.length; n++) {
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page).toHaveURL(new RegExp(`#/flow/${firstPlayer}/step/${n}$`));
    await expect(page.locator('li[aria-current="step"]')).toHaveCount(1);
  }
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page.getByRole("button", { name: "Done" })).toHaveAttribute("aria-pressed", "true");

  await page.goto("./#/path/players");
  await expect(page.getByText(/^1 of \d+ done$/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/^1 of \d+ done$/)).toBeVisible();
});

test("the step is the address: Back walks the steps", async ({ page }) => {
  const flow = content.flows[firstAdmin];
  test.skip(flow.steps.length < 2, "needs a flow of two steps");
  await page.goto(`./#/flow/${firstAdmin}/step/2`);
  await expect(page.locator('li[aria-current="step"]')).toContainText(/./);
  await expect(page.getByText(/Step\s*2\s*of/)).toBeVisible();
  await page.getByRole("button", { name: "Previous" }).click();
  await expect(page).toHaveURL(new RegExp(`#/flow/${firstAdmin}/step/1$`));
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`#/flow/${firstAdmin}/step/2$`));
});

test("search finds a lesson by a word in its title", async ({ page }) => {
  const flow = content.flows[firstAdmin];
  const word = flow.title.split(/\s+/).find((w) => w.length > 4) ?? flow.title;
  await page.goto("./#/search");
  await page.getByLabel("Search the academy").fill(word);
  await expect(page.getByRole("link", { name: new RegExp(flow.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).first()).toBeVisible();
});

test("every lesson opens, and every captured picture it names loads", async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const id of content.order) {
    await page.goto(`./#/flow/${id}`);
    await expect(page.getByRole("heading", { level: 1, name: content.flows[id].title })).toBeVisible();
    const screen = content.flows[id].screen;
    if (screen && content.shots[screen]?.src) {
      const img = page.locator(`img[src="${content.shots[screen].src}"]`);
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    }
  }
  expect(errors).toEqual([]);
});

test("an unknown address says so and offers the way home", async ({ page }) => {
  await page.goto("./#/flow/PLY-99");
  await expect(page.getByRole("heading", { name: "Nothing here" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to the academy's home" })).toBeVisible();
});
