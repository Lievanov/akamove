import { test, expect } from "@playwright/test";
import { PASSWORD } from "./fixtures.mjs";
import { adminClient, makeStudio, makeUser } from "./helpers.mjs";

// Backlog 008: language is per person and independent of the studio's
// country. Each test uses its own user so the seeded fixtures keep no
// saved language (the Spanish specs rely on the domain deciding).
const EN = `http://localhost:${process.env.E2E_PORT ?? 3100}`;
const SV = `http://sv.localhost:${process.env.E2E_PORT ?? 3100}`;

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

test("onboarding: El Salvador is the country, the US is not offered yet", async ({ page }) => {
  const user = await makeUser("lang-sv-es");
  await login(page, EN, user.email);
  await expect(page).toHaveURL(/onboarding\/create-tenant/, { timeout: 20_000 });
  await expect(page.getByRole("combobox", { name: "Country" })).toHaveText("El Salvador");
  await page.getByRole("combobox", { name: "Country" }).click();
  await expect(page.getByRole("option", { name: "United States (coming soon)" })).toHaveAttribute("data-disabled", "");
  await page.keyboard.press("Escape");

  // The language is a separate choice: Spanish, on the English domain.
  await pick(page, "Language", "Español");
  await expect(page.getByRole("heading", { name: "Tu país e idioma" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.getByRole("combobox", { name: "País" })).toHaveText("El Salvador");

  await page.getByLabel("Nombre del estudio").fill("Salsa San Miguel");
  await page.getByRole("button", { name: "Comenzar mi prueba gratuita" }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
  await expect(page.getByRole("heading", { name: /^Hoy/ }).first()).toBeVisible();
  expect(await profileLocale(user.id)).toBe("es");
  // Also in the auth metadata, which picks the language of Supabase's emails.
  await expect
    .poll(async () => (await adminClient().auth.admin.getUserById(user.id)).data.user.user_metadata.locale)
    .toBe("es");
  expect((await studioOf(user.id)).market).toBe("sv");
});

test("onboarding: Pro Studio is paid monthly with Wompi, even with Yearly picked", async ({ page }) => {
  const user = await makeUser("lang-sv-pro");
  await login(page, SV, user.email);
  await expect(page).toHaveURL(/onboarding\/create-tenant/, { timeout: 20_000 });
  await page.getByLabel("Nombre del estudio").fill("Mambo Santa Ana");
  await page.getByRole("switch", { name: /Elige un plan/ }).click();
  await expect(page.getByText(/en el siguiente paso, con Wompi/)).toBeVisible();

  // Yearly is the default; Studio's yearly price fits in one Wompi payment.
  await expect(page.getByRole("radio", { name: /^Studio/ })).toContainText("$765");
  const pro = page.getByRole("radio", { name: /^Pro Studio/ });
  await expect(pro).toContainText("$150");
  await expect(pro).toContainText("Wompi acepta hasta $1,000 por pago");
  await pro.click();

  const checkout = page.waitForRequest("**/api/billing/checkout");
  await page.getByRole("button", { name: "Continuar al pago" }).click();
  expect((await checkout).postDataJSON()).toMatchObject({ plan: "pro studio", interval: "month" });
  // Nothing refused: it goes on to the invoice details.
  await expect(page.getByRole("dialog")).toBeVisible({ timeout: 20_000 });
});

test("signed out, the EN/ES switch changes the site and is remembered", async ({ page }) => {
  await page.goto(`${EN}/`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Class passes, check-in and payments");
  await page.getByRole("button", { name: "Español" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Pases, check-in y pagos");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Pases, check-in y pagos");
  await page.goto(`${EN}/delete-account`);
  await expect(page.getByRole("heading", { name: "Eliminar tu cuenta" })).toBeVisible();
  await page.goto(`${EN}/`);
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Class passes, check-in and payments");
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
