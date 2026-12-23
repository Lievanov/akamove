import { test, expect } from "@playwright/test";

// The landing page's opening picture: one person checks in, then takes
// each class; the buttons jump to a step, and it can be paused (moving
// content, WCAG 2.2.2).
test("the studio picture jumps to the step you pick and can be paused", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("img", { name: /studios in miniature/ })).toBeVisible();
  const steps = page.getByRole("group", { name: "Go to a step" });
  await expect(steps.getByRole("button", { name: "Check-in" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Pause the animation" }).click();
  await expect(page.getByRole("button", { name: "Play the animation" })).toBeVisible();
  await steps.getByRole("button", { name: "Pilates" }).click();
  await expect(steps.getByRole("button", { name: "Pilates" })).toHaveAttribute("aria-pressed", "true");
  await expect(steps.getByRole("button", { name: "Check-in" })).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator('[data-layer="pilates"] .mq-lit').first()).toBeAttached();
  await expect(page.locator('[data-layer="free"] .mq-lit')).toHaveCount(0);
  // each step is its own set: only the one in use shows
  await expect(page.locator('[data-set="pilates"]')).toBeVisible();
  await expect(page.locator('[data-set="checkin"]')).toBeHidden();
  // the pass card belongs to the studio on show: each sells its own
  const pass = page.locator(".rp-pass");
  await expect(pass).toContainText("Pilates studio");
  await expect(pass).toContainText("2 classes left");
  await expect(pass).toContainText("5-class pass");
  await steps.getByRole("button", { name: "Weights" }).click();
  await expect(pass).toContainText("9 classes left");
  await steps.getByRole("button", { name: "Climbing" }).click();
  await expect(pass).toContainText("Climbing gym");
  await expect(pass).toContainText("4 classes left");
});

test("with reduced motion the studio picture stands still until you press play", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto("/");
  const play = page.getByRole("button", { name: "Play the animation" });
  await expect(play).toBeVisible();
  const person = page.locator('[data-layer="checkin"]');
  const still = await person.innerHTML();
  await page.waitForTimeout(500);
  expect(await person.innerHTML()).toBe(still);
  await play.click();
  await expect.poll(() => person.innerHTML()).not.toBe(still);
  await context.close();
});

test("the studio picture shows a person before any script runs", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.locator('[data-layer="checkin"] .mq-lit').first()).toBeVisible();
  await context.close();
});

test("a student with no classes left buys a pass on the phone", async ({ browser }) => {
  // reduced motion: the demo waits, so the taps are the visitor's own
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto("/");
  const section = page.locator("section", { has: page.getByRole("heading", { name: "When the classes run out" }) });
  await section.getByRole("button", { name: "Buy a pass" }).click();
  const pay = section.getByRole("button", { name: "Choose a pass" });
  await expect(pay).toHaveAttribute("aria-disabled", "true");
  await section.getByText("20 classes").click();
  await section.getByRole("button", { name: "Pay $80.00 by card" }).click();
  await expect(section.getByText("Payment received")).toBeVisible();
  await expect(section.getByText("20-class pass")).toBeVisible();
  await expect(section.getByText("of 20 classes left")).toBeVisible();
  await expect(section.getByText("coming soon")).toBeVisible();
  await context.close();
});

test("the purchase plays by itself when it comes into view, and can be paused", async ({ page }) => {
  await page.goto("/");
  const section = page.locator("section", { has: page.getByRole("heading", { name: "When the classes run out" }) });
  await section.getByRole("note").scrollIntoViewIfNeeded();
  await section.getByRole("button", { name: "Pause" }).click();
  await expect(section.getByRole("button", { name: "Watch the purchase" })).toBeVisible();
  await section.getByRole("button", { name: "Watch the purchase" }).click();
  await expect(section.getByText("12-class pass")).toBeVisible({ timeout: 10000 });
  await expect(section.getByRole("button", { name: "Watch again" })).toBeVisible();
});
