import { test, expect } from "@playwright/test";
import { PASSWORD, USERS } from "./fixtures.mjs";
import { adminClient, makeStudent, makeStudio, makeUser } from "./helpers.mjs";

// Backlog 007: the domain picks the language. sv.localhost stands in for
// the .sv domain (browsers resolve *.localhost to this machine). Sessions
// are per origin, so these sign in on sv.localhost themselves.
// Each test walks several dashboard pages, each compiled on first visit.
test.describe.configure({ timeout: 60_000 });

const PORT = process.env.E2E_PORT ?? 3100;
const SV = `http://sv.localhost:${PORT}`;

const loginInSpanish = async (page, email) => {
  await page.goto(`${SV}/login`);
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click();
};

test("the English domain serves English", async ({ page }) => {
  await page.goto(`http://localhost:${PORT}/login`);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
});

test("a .sv domain serves Spanish", async ({ page }) => {
  await page.goto(`${SV}/login`);
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    /estudios de baile/
  );
  await expect(page.getByRole("heading", { name: "Bienvenido de nuevo" })).toBeVisible();
});

test("the dashboard shell is in Spanish", async ({ page }) => {
  await loginInSpanish(page, USERS.proAdmin.email);
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
  const nav = page.getByRole("navigation", { name: "Panel" });
  await expect(nav.getByRole("link", { name: "Estudiantes" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Configuración" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Hoy/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cerrar sesión" })).toBeVisible();
});

test("onboarding is in Spanish", async ({ page }) => {
  await loginInSpanish(page, USERS.noStudio.email);
  await expect(page).toHaveURL(/\/onboarding/);
  await expect(page.getByRole("heading", { name: "Crea tu estudio" })).toBeVisible();
  await expect(page.getByLabel("Zona horaria")).toBeVisible();
});

test("students, a student's page and notes are in Spanish", async ({ page }) => {
  await loginInSpanish(page, USERS.proAdmin.email);
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });

  await page.goto(`${SV}/dashboard/students`);
  await expect(page.getByRole("heading", { name: "Estudiantes" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Teléfono" })).toBeVisible();
  await expect(page.getByPlaceholder("Busca por nombre o número de teléfono")).toBeVisible();

  await page.getByRole("link", { name: "Ana Lopez" }).first().click();
  await expect(page.getByRole("heading", { name: "Pase de clases" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Clases por período" })).toBeVisible();
  await expect(page.getByLabel("Fecha de nacimiento")).toBeVisible();

  await page.goto(`${SV}/dashboard/notes`);
  await expect(page.getByRole("tab", { name: /Pendientes/ })).toBeVisible();
});

test("classes, periods, locations and instructors are in Spanish", async ({ page }) => {
  await loginInSpanish(page, USERS.proAdmin.email);
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });

  await page.goto(`${SV}/dashboard/classes`);
  await expect(page.getByRole("heading", { name: "Clases", exact: true })).toBeVisible();
  const salsa = page.getByRole("region", { name: "Salsa" });
  await expect(salsa.getByRole("columnheader", { name: "Inscritos" })).toBeVisible();
  // Weekdays come from the English day_of_week value, shown in Spanish.
  await expect(salsa.getByRole("row", { name: /lun 6:00 p\. m\. · Downtown/ })).toBeVisible();

  await salsa.getByRole("row", { name: /lun 6:00/ }).getByRole("link").click();
  await expect(page.getByRole("region", { name: "Horario" })).toContainText("lunes");
  await expect(page.getByRole("region", { name: /Estudiantes/ })).toBeVisible();

  await page.goto(`${SV}/dashboard/classes/update`);
  await expect(page.getByRole("button", { name: "Crear tipo de clase" })).toBeVisible();

  await page.goto(`${SV}/dashboard/periods`);
  await expect(page.getByRole("heading", { name: "Períodos" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Reporte" }).first()).toBeVisible();
  // The report's charts.
  await page.getByRole("link", { name: "Reporte" }).first().click();
  await expect(page.getByText("Ingresos totales de este período")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: /Clases privadas/ })).toBeVisible();
  await expect(page.getByText("Estudiantes por clase en este período")).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Ingresos" })).toBeVisible();
  await page.goto(`${SV}/dashboard/periods/new`);
  await expect(page.getByText("Detalles del período", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Crear período" })).toBeVisible();

  await page.goto(`${SV}/dashboard/locations`);
  await expect(page.getByRole("heading", { name: "Sedes" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Dirección" })).toBeVisible();

  await page.goto(`${SV}/dashboard/instructors/new`);
  await expect(page.getByLabel("Nombre del instructor")).toBeVisible();
});

// Payment methods follow the studio's country, not the page's language
// (backlog 008).
test("payment methods follow the studio's country, in any language", async ({ page, browser }) => {
  // A US studio on the Spanish domain: US methods, Spanish labels.
  await loginInSpanish(page, USERS.proAdmin.email);
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
  await page.goto(`${SV}/dashboard/students`);
  await page.getByRole("link", { name: "Ben Carter" }).first().click();
  await page.getByRole("button", { name: /^Vender pase/ }).first().click();
  await page.getByLabel("Método de pago").click();
  await expect(page.getByRole("option", { name: "Venmo" })).toBeVisible();
  await expect(page.getByRole("option", { name: "Transferencia" })).toHaveCount(0);

  // An El Salvador studio on the English domain: SV methods, English labels.
  const user = await makeUser("sv-methods");
  const tenantId = await makeStudio("Metodos SV", { market: "sv" });
  await adminClient().from("user_tenant").insert({ user_id: user.id, tenant_id: tenantId, role: "admin" });
  const studentId = await makeStudent(tenantId, "ana-sv@akamove.test", "Ana");
  const context = await browser.newContext();
  const english = await context.newPage();
  await english.goto(`http://localhost:${PORT}/login`);
  await english.getByLabel("Email").fill(user.email);
  await english.getByLabel("Password").fill(PASSWORD);
  await english.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(english).toHaveURL(/\/dashboard/);
  await english.goto(`http://localhost:${PORT}/dashboard/students/${studentId}`);
  await english.getByRole("button", { name: /^Sell pass/ }).first().click();
  await english.getByLabel("Payment method").click();
  await expect(english.getByRole("option", { name: "Bank Transfer" })).toBeVisible();
  await expect(english.getByRole("option", { name: "Wompi" })).toBeVisible();
  await expect(english.getByRole("option", { name: "N1co" })).toBeVisible();
  await expect(english.getByRole("option", { name: "Venmo" })).toHaveCount(0);
  await context.close();
});

test("payments, events and private lessons are in Spanish", async ({ page }) => {
  await loginInSpanish(page, USERS.proAdmin.email);
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });

  await page.goto(`${SV}/dashboard/payments`);
  await expect(page.getByRole("heading", { name: "Pagos", exact: true })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Inscripciones" })).toBeVisible();
  await page.getByRole("link", { name: "Pases de clases" }).click();
  await expect(page.getByPlaceholder("Busca por nombre del estudiante, teléfono o pase")).toBeVisible();

  await page.goto(`${SV}/dashboard/students`);
  await page.getByRole("link", { name: "Ben Carter" }).first().click();
  await expect(page.getByRole("heading", { name: "Ben Carter", level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "Registrar pago" }).first().click();
  await expect(page.getByRole("heading", { name: /^Registrar pago: Ben Carter/ })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Evento" })).toBeVisible();
  await expect(page.getByText("Monto del pago")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Historial de pagos" })).toBeVisible();

  await page.goto(`${SV}/dashboard/events`);
  await expect(page.getByRole("heading", { name: "Eventos" })).toBeVisible();
  await page.goto(`${SV}/dashboard/events/new`);
  await expect(page.getByLabel("Precio del día del evento")).toBeVisible();

  await page.goto(`${SV}/dashboard/private-lessons`);
  await expect(page.getByRole("heading", { name: "Clases privadas" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Reportes" })).toBeVisible();
  await page.goto(`${SV}/dashboard/private-lessons/reports`);
  await expect(page.getByRole("heading", { name: /^Resumen — [A-Z][a-z]+ \d{4}$/ })).toBeVisible();
});

test("check-in and settings are in Spanish", async ({ page, request }) => {
  await loginInSpanish(page, USERS.proAdmin.email);
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });

  await page.goto(`${SV}/dashboard/check-in`);
  await expect(page.getByRole("heading", { name: "Check-in" })).toBeVisible();
  await expect(page.getByLabel("Busca un estudiante")).toBeVisible();
  await page.getByRole("button", { name: "Escanear código QR" }).click();
  await expect(page.getByText(/apunta la cámara al código QR/)).toBeVisible();

  await page.goto(`${SV}/dashboard/settings`);
  await expect(page.getByRole("heading", { name: "Configuración", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Precios predeterminados" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Membresía por clase privada" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Guardar configuración" })).toBeVisible();

  await page.getByRole("link", { name: "Membresía" }).click();
  await expect(page.getByRole("heading", { name: "Tu plan" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Planes" })).toBeVisible();

  await page.getByRole("link", { name: "Pases de clases" }).click();
  await page.getByRole("link", { name: "Tipos de pase" }).click();
  await expect(page.getByRole("heading", { name: "Tipos de pase de clases" })).toBeVisible();

  await page.goto(`${SV}/dashboard/settings/team`);
  await expect(page.getByRole("heading", { name: "Invita a alguien de tu equipo" })).toBeVisible();

  // Billing routes answer in the domain's language.
  const res = await request.post(`${SV}/api/billing/portal`, { data: {} });
  expect(await res.json()).toEqual({ error: "Necesitas iniciar sesión para administrar la facturación." });
});

// Methods are stored in English; the search box takes the label shown.
test("the payments search finds a method by its Spanish name", async ({ page }) => {
  const user = await makeUser("sv-search");
  const tenantId = await makeStudio("Busqueda SV", { market: "sv" });
  await adminClient().from("user_tenant").insert({ user_id: user.id, tenant_id: tenantId, role: "admin" });
  const { data: period } = await adminClient()
    .from("period")
    .insert({ tenant_id: tenantId, name: "Mes", start_date: "2026-12-01", end_date: "2026-12-31", prices: [20] })
    .select("id")
    .single();
  for (const [name, payment_method] of [["Caja", "Cash"], ["Enlace", "N1co"]]) {
    const student_id = await makeStudent(tenantId, `${payment_method}-${user.email}`, name);
    const { error } = await adminClient()
      .from("payment")
      .insert({ tenant_id: tenantId, student_id, period_id: period.id, classes: [], payment_amount: 20, payment_method });
    expect(error).toBeNull();
  }
  await loginInSpanish(page, user.email);
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
  await page.goto(`${SV}/dashboard/payments`);
  await expect(page.getByRole("link", { name: /^Enlace/ })).toBeVisible();
  await page.getByPlaceholder("Busca por nombre, teléfono o método de pago").fill("efectivo");
  await expect(page.getByRole("link", { name: /^Enlace/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Caja/ })).toBeVisible();

  // Automatic period names are shown the way they'll be written.
  await page.goto(`${SV}/dashboard/settings`);
  await page.getByLabel("Crear automáticamente el período del próximo mes").click();
  await page.getByLabel("Nombrarlo así").click();
  await expect(page.getByRole("option", { name: "Noviembre 2026" })).toBeVisible();
});
