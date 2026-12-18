import { test, expect } from "@playwright/test";
import { PASSWORD, USERS } from "./fixtures.mjs";

// Backlog 007: the domain picks the language. sv.localhost stands in for
// the .sv domain (browsers resolve *.localhost to this machine). Sessions
// are per origin, so these sign in on sv.localhost themselves.
const PORT = 3100;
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
  await expect(page).toHaveURL(/\/dashboard/);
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
  await expect(page).toHaveURL(/\/dashboard/);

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
