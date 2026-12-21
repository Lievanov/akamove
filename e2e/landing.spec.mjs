import { test, expect } from "@playwright/test";

// The landing page's opening picture: one person checks in, then takes
// each class; the buttons jump to a step, and it can be paused (moving
// content, WCAG 2.2.2).
test("the studio picture jumps to the step you pick and can be paused", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("img", { name: /studio in miniature/ })).toBeVisible();
  const steps = page.getByRole("group", { name: "Go to a step" });
  await expect(steps.getByRole("button", { name: "Check-in" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Pause the animation" }).click();
  await expect(page.getByRole("button", { name: "Play the animation" })).toHaveAttribute("aria-pressed", "true");
  await steps.getByRole("button", { name: "Pilates" }).click();
  await expect(steps.getByRole("button", { name: "Pilates" })).toHaveAttribute("aria-pressed", "true");
  await expect(steps.getByRole("button", { name: "Check-in" })).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator('[data-layer="pilates"] .mq-lit').first()).toBeAttached();
  await expect(page.locator('[data-layer="free"] .mq-lit')).toHaveCount(0);
});
