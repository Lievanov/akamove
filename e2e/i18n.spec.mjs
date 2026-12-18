import { test, expect } from "@playwright/test";

// Backlog 007: the domain picks the language. sv.localhost stands in for
// the .sv domain (browsers resolve *.localhost to this machine).
const PORT = 3100;

test("the English domain serves English", async ({ page }) => {
  await page.goto(`http://localhost:${PORT}/login`);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("a .sv domain serves Spanish", async ({ page }) => {
  await page.goto(`http://sv.localhost:${PORT}/login`);
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    /estudios de baile/
  );
});
