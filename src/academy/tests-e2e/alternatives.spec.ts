import { expect, test } from "@playwright/test";

/**
 * Alternative interfaces: proposals that live only in the academy. Each prototype must open from
 * the menu, do a real thing for a player and for an administrator, and raise no error.
 */

function watch(page: import("@playwright/test").Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  return errors;
}

test("the menu offers the alternatives, and the gallery compares all three", async ({ page }) => {
  const errors = watch(page);
  await page.goto("./");
  await page.getByRole("link", { name: "Alternatives" }).click();
  await expect(page).toHaveURL(/#\/alternatives$/);
  await expect(page.getByRole("heading", { level: 1, name: "Alternative interfaces" })).toBeVisible();
  for (const name of ["Ask the club", "One thing at a time", "The clubhouse"]) {
    await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
  }
  await expect(page.getByRole("table")).toContainText("Approve new members");
  expect(errors).toEqual([]);
});

test("Ask the club books from a sentence, and an administrator approves an applicant", async ({ page }) => {
  const errors = watch(page);
  await page.goto("./#/alternatives/ask");
  const box = page.getByRole("textbox", { name: "Ask the club" });
  await box.fill("book a court tomorrow at 6");
  await box.press("Enter");
  await page.getByRole("button", { name: "Book", exact: true }).first().click();
  await expect(page.getByText(/^Booked Court \d, tomorrow/)).toBeVisible();

  await page.getByRole("radio", { name: "Administrator" }).click();
  await page.getByRole("button", { name: /Who's waiting/ }).click();
  await page.getByRole("button", { name: "Approve" }).first().click();
  await expect(page.getByText(/is in\. A welcome email/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("One thing at a time shows the code at game time and books through its questions", async ({ page }) => {
  const errors = watch(page);
  await page.goto("./#/alternatives/now");
  await page.getByRole("button", { name: "Skip to my next game" }).click();
  await expect(page.getByRole("heading", { name: "Show the box this code" })).toBeVisible();
  await page.getByRole("button", { name: "Scan it at the box" }).click();
  await expect(page.getByRole("status").first()).toContainText("lights are on");

  await page.getByRole("button", { name: "I want to…" }).click();
  await page.getByRole("button", { name: /Play/ }).click();
  await page.getByRole("button", { name: "Tomorrow" }).click();
  await page.getByRole("button", { name: "18:00" }).click();
  await page.getByRole("button", { name: "45 minutes" }).click();
  await page.getByRole("button", { name: /^Book it/ }).click();
  await expect(page.getByRole("status").first()).toContainText("Booked");

  await page.getByRole("radio", { name: "Administrator" }).click();
  await expect(page.getByText("A board needs a look")).toBeVisible();
  await page.getByRole("button", { name: "Mark resolved" }).click();
  await expect(page.getByRole("status").first()).toContainText("Marked resolved");
  expect(errors).toEqual([]);
});

test("The clubhouse books a free court at a dragged-to time, and the desk holds the applicants", async ({ page }) => {
  const errors = watch(page);
  await page.goto("./#/alternatives/clubhouse");
  await page.getByRole("button", { name: "Tomorrow 18:00" }).click();
  await page.getByRole("button", { name: /^Court 2:/ }).click();
  await page.getByRole("button", { name: /^Book Court 2/ }).click();
  await expect(page.getByRole("status").first()).toContainText("Booked Court 2, tomorrow 18:00");

  await page.getByRole("radio", { name: "Administrator" }).click();
  await page.getByRole("button", { name: /^The desk/ }).click();
  await expect(page.getByRole("tab", { name: /In-tray/ })).toBeVisible();
  await page.getByRole("button", { name: "Approve" }).first().click();
  await expect(page.getByRole("status").first()).toContainText("is in");
  expect(errors).toEqual([]);
});
