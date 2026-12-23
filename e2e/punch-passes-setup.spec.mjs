import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { login, uniqueEmail } from "./helpers.mjs";
import { PASSWORD } from "./fixtures.mjs";

// A brand-new studio that charges by punch pass: the sale form says where
// pass types are created, and creating one completes the checklist's
// pricing step without any default class prices.
const admin = () =>
  createClient("http://127.0.0.1:54321", process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });

const must = ({ data, error }) => {
  if (error) throw error;
  return data;
};

test("a pass-only studio sets up its first pass type", async ({ page }) => {
  const db = admin();
  const email = uniqueEmail("pass-only");
  const { user } = must(
    await db.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true })
  );
  const tenant = must(
    await db.from("tenant").insert({ name: "Pass Only", plan: "studio" }).select("id").single()
  );
  must(await db.from("user_tenant").insert({ user_id: user.id, tenant_id: tenant.id, role: "admin" }));
  const student = must(
    await db
      .from("student")
      .insert({ first_name: "Paz", last_name: "Solo", tenant_id: tenant.id })
      .select("id")
      .single()
  );

  await login(page, email);
  await page.goto("/dashboard");
  const priceStep = page.getByRole("listitem").filter({ hasText: "Set your prices" });
  await expect(priceStep.getByRole("link", { name: "Create a pass type" })).toBeVisible();

  await page.goto(`/dashboard/payments/${student.id}?sell=punch-pass`);
  await page.getByRole("link", { name: "Create a pass type" }).click();
  await expect(page).toHaveURL("/dashboard/punch-passes/types");

  await page.getByRole("button", { name: "Add pass type" }).click();
  await page.getByLabel("Name").fill("8-class pass");
  await page.getByLabel("Entries").fill("8");
  await page.getByLabel("Price").fill("64");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("row", { name: /8-class pass/ })).toBeVisible();

  await page.goto("/dashboard");
  await expect(priceStep).toBeVisible();
  await expect(priceStep.getByRole("link")).toHaveCount(0);

  await page.goto(`/dashboard/payments/${student.id}?sell=punch-pass`);
  await expect(page.getByRole("button", { name: "Sell pass" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Create a pass type" })).toHaveCount(0);
});
