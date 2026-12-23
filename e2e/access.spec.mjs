import { test, expect } from "@playwright/test";
import { authFile } from "./fixtures.mjs";

// Role + plan access rules (app/dashboard/access.js).
const ADMIN_ONLY = ["/dashboard/settings", "/dashboard/periods", "/dashboard/instructors", "/dashboard/locations", "/dashboard/punch-passes/types"];

test.describe("admin on a paid plan", () => {
  test.use({ storageState: authFile("proAdmin") });

  for (const path of ADMIN_ONLY) {
    test(`can open ${path}`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(path);
      await expect(page.getByText("This page is for studio admins")).toHaveCount(0);
    });
  }

  test("old punch pass addresses lead to the new pages", async ({ page }) => {
    await page.goto("/dashboard/settings/punch-passes");
    await expect(page).toHaveURL("/dashboard/punch-passes/types");
    await page.goto("/dashboard/payments?tab=punch-passes");
    await expect(page).toHaveURL(/\/dashboard\/punch-passes(\?|$)/);
    await page.getByRole("link", { name: "Pass types" }).click();
    await expect(page.getByRole("row", { name: /10-class pass/ })).toBeVisible();
  });

  test("sees seeded students", async ({ page }) => {
    await page.goto("/dashboard/students");
    await expect(page.getByRole("heading", { name: "Students" })).toBeVisible();
    await expect(page.getByText("Lopez").first()).toBeVisible();
  });
});

test.describe("staff on a paid plan", () => {
  test.use({ storageState: authFile("proStaff") });

  for (const path of ADMIN_ONLY) {
    test(`is denied ${path}`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/dashboard\/access-denied/);
      await expect(page.getByText("This page is for studio admins")).toBeVisible();
    });
  }

  test("sees sold punch passes without the pass types tab", async ({ page }) => {
    await page.goto("/dashboard/punch-passes");
    await expect(page.getByRole("heading", { name: "Punch passes", exact: true })).toBeVisible();
    await expect(page).toHaveURL("/dashboard/punch-passes");
    await expect(page.getByRole("link", { name: "Pass types" })).toHaveCount(0);
  });

  test("can open students and events", async ({ page }) => {
    await page.goto("/dashboard/students");
    await expect(page.getByRole("heading", { name: "Students" })).toBeVisible();
    await page.goto("/dashboard/events");
    await expect(page).toHaveURL("/dashboard/events");
  });
});

test.describe("starter plan (expired trial)", () => {
  test.describe("staff", () => {
    test.use({ storageState: authFile("starterStaff") });

    test("is blocked from the whole dashboard", async ({ page }) => {
      await page.goto("/dashboard/students");
      await expect(page.getByRole("heading", { name: "Ask your studio admin for access" })).toBeVisible();
    });
  });

  test.describe("admin", () => {
    test.use({ storageState: authFile("starterAdmin") });

    test("can still use the dashboard", async ({ page }) => {
      await page.goto("/dashboard/students");
      await expect(page.getByRole("heading", { name: "Students" })).toBeVisible();
    });
  });
});
