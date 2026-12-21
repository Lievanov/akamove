import { test, expect } from "@playwright/test";

// The landing page's opening picture: a model studio whose lit station
// follows the buttons, with a pause control (moving content, WCAG 2.2.2).
test("the studio picture lights the station you pick and can be paused", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("img", { name: /studio in miniature/ })).toBeVisible();
  const stations = page.getByRole("group", { name: "Show an activity" });
  await stations.getByRole("button", { name: "Pilates" }).click();
  await expect(stations.getByRole("button", { name: "Pilates" })).toHaveAttribute("aria-pressed", "true");
  await expect(stations.getByRole("button", { name: "Salsa" })).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator('[data-station="pilates"] .mq-lit').first()).toBeAttached();
  await page.getByRole("button", { name: "Pause the animation" }).click();
  await expect(page.getByRole("button", { name: "Play the animation" })).toHaveAttribute("aria-pressed", "true");
});
