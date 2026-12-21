import { test, expect } from "@playwright/test";
import { PASSWORD } from "./fixtures.mjs";
import { adminClient, makeStudio, makeUser } from "./helpers.mjs";

// Backlog 008: language is per person and independent of the studio's
// country. Each test uses its own user so the seeded fixtures keep no
// saved language (the Spanish specs rely on the domain deciding).
const EN = "http://localhost:3100";
const SV = "http://sv.localhost:3100";

async function login(page, origin, email) {
  await page.goto(`${origin}/login`);
  const spanish = origin === SV;
  await page.getByLabel(spanish ? "Correo electrónico" : "Email").fill(email);
  await page.getByLabel(spanish ? "Contraseña" : "Password").fill(PASSWORD);
  await page.getByRole("button", { name: spanish ? "Iniciar sesión" : "Sign in", exact: true }).click();
}

async function pick(page, comboboxName, option) {
  await page.getByRole("combobox", { name: comboboxName }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

const profileLocale = async (userId) =>
  (await adminClient().from("profiles").select("locale").eq("id", userId).single()).data.locale;

const studioOf = async (userId) =>
  (await adminClient().from("user_tenant").select("tenant:tenant_id(market)").eq("user_id", userId).single()).data.tenant;

test("onboarding: a US studio run in Spanish", async ({ page }) => {
  const user = await makeUser("lang-us-es");
  await login(page, EN, user.email);
  await expect(page).toHaveURL(/onboarding\/create-tenant/, { timeout: 20_000 });
  await expect(page.getByRole("combobox", { name: "Country" })).toHaveText("United States");

  await pick(page, "Language", "Español");
  await expect(page.getByRole("heading", { name: "Tu país e idioma" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  // Still the US, on the English domain.
  await expect(page.getByRole("combobox", { name: "País" })).toHaveText("Estados Unidos");

  await page.getByLabel("Nombre del estudio").fill("Salsa Indy");
  await page.getByRole("button", { name: "Comenzar mi prueba gratuita" }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
  await expect(page.getByRole("heading", { name: /^Hoy/ }).first()).toBeVisible();

  expect(await profileLocale(user.id)).toBe("es");
  expect((await studioOf(user.id)).market).toBe("us");

  // Payments are the US ones: Stripe, in Spanish.
  await page.goto(`${EN}/dashboard/settings/membership`);
  await expect(page.getByRole("heading", { name: "Tu plan" })).toBeVisible();
  await expect(page.getByText(/Pagas por adelantado con Wompi/)).toHaveCount(0);
});

test("onboarding: an El Salvador studio run in English, kept on another device", async ({ page, browser }) => {
  const user = await makeUser("lang-sv-en");
  await login(page, SV, user.email);
  await expect(page).toHaveURL(/onboarding\/create-tenant/, { timeout: 20_000 });
  await expect(page.getByRole("combobox", { name: "País" })).toHaveText("El Salvador");

  await pick(page, "Idioma", "English");
  await expect(page.getByRole("heading", { name: "Your country and language" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Country" })).toHaveText("El Salvador");
  await expect(page.getByRole("combobox", { name: "Timezone" })).toHaveText(/El Salvador/);

  await page.getByLabel("Studio Name").fill("Bachata San Salvador");
  await page.getByRole("button", { name: "Start my free trial" }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
  expect(await profileLocale(user.id)).toBe("en");
  expect((await studioOf(user.id)).market).toBe("sv");

  await page.goto(`${SV}/dashboard/settings/membership`);
  await expect(page.getByText(/You pay upfront with Wompi/).first()).toBeVisible();

  // A fresh device on the Spanish domain: signed out it's Spanish, then
  // the saved language takes over.
  const other = await browser.newContext();
  const fresh = await other.newPage();
  await login(fresh, SV, user.email);
  await expect(fresh.getByRole("heading", { name: /^Today/ }).first()).toBeVisible();
  await expect(fresh.locator("html")).toHaveAttribute("lang", "en");
  await other.close();
});

test("admins change their language in Settings, staff in the sidebar", async ({ page, browser }) => {
  const admin = await makeUser("lang-admin");
  const staff = await makeUser("lang-staff");
  const tenantId = await makeStudio("Language Studio", { plan: "studio" });
  await adminClient().from("user_tenant").insert([
    { user_id: admin.id, tenant_id: tenantId, role: "admin" },
    { user_id: staff.id, tenant_id: tenantId, role: "staff" },
  ]);

  await login(page, EN, admin.email);
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
  await expect(page.getByRole("heading", { name: /^Today/ }).first()).toBeVisible();
  // Admins have it in Settings, not in the sidebar.
  await expect(page.getByRole("combobox", { name: "Language" })).toHaveCount(0);
  await page.goto(`${EN}/dashboard/settings`);
  await pick(page, "Language", "Español");
  await expect(page.getByRole("heading", { name: "Tu idioma" })).toBeVisible();
  await expect.poll(() => profileLocale(admin.id)).toBe("es");

  const staffContext = await browser.newContext();
  const staffPage = await staffContext.newPage();
  await login(staffPage, EN, staff.email);
  await expect(staffPage.getByRole("heading", { name: /^Today/ }).first()).toBeVisible();
  await pick(staffPage, "Language", "Español");
  await expect(staffPage.getByRole("heading", { name: /^Hoy/ }).first()).toBeVisible();
  await expect.poll(() => profileLocale(staff.id)).toBe("es");
  await staffContext.close();
});

test("server messages follow the language cookie", async ({ request }) => {
  const res = await request.post(`${EN}/api/billing/portal`, { data: {}, headers: { Cookie: "NEXT_LOCALE=es" } });
  expect(await res.json()).toEqual({ error: "Necesitas iniciar sesión para administrar la facturación." });
});
