import { createHmac } from "node:crypto";
import { test, expect } from "@playwright/test";
import { PASSWORD } from "./fixtures.mjs";
import { adminClient, clientAs, emailsTo, makeStudio, makeUser } from "./helpers.mjs";

// Backlog 007, phase 4: sv studios prepay RitmoPass through Wompi payment
// links. The test server runs with WOMPI_FAKE=1 (no calls to Wompi), so
// these play Wompi's part: a signed webhook, or a signed return URL.
const SV = `http://sv.localhost:${process.env.E2E_PORT ?? 3100}`;
const SECRET = process.env.WOMPI_CLIENT_SECRET;
const DAY = 24 * 60 * 60 * 1000;
const sign = (text) => createHmac("sha256", SECRET).update(text).digest("hex");

// WOMPI_LIVE=1 (see playwright.config.mjs): links are created in the
// real Wompi account (use one in "desarrollo"); payments are still
// simulated webhooks, signed with the real API Secret. Every link made
// is disabled afterwards.
const LIVE = process.env.WOMPI_LIVE === "1";
const createdTenants = [];

async function wompiToken() {
  const res = await fetch("https://id.wompi.sv/connect/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      audience: "wompi_api",
      client_id: process.env.WOMPI_CLIENT_ID,
      client_secret: SECRET,
    }),
  });
  if (!res.ok) throw new Error(`Wompi token: ${res.status}`);
  return (await res.json()).access_token;
}

async function wompiApi(method, path) {
  const res = await fetch(`https://api.wompi.sv${path}`, {
    method,
    headers: { Authorization: `Bearer ${await wompiToken()}`, "Content-Type": "application/json" },
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

test.afterAll(async () => {
  if (!LIVE || !createdTenants.length) return;
  const { data } = await adminClient().from("wompi_payment").select("link_id").in("tenant_id", createdTenants).not("link_id", "is", null);
  for (const { link_id } of data ?? []) await wompiApi("PUT", `/EnlacePago/${link_id}/desactivar`);
});

async function addBillingDetails(tenantId) {
  const { error } = await adminClient().from("billing_details").insert({
    tenant_id: tenantId,
    document_type: "factura",
    legal_name: "Estudio de Prueba",
    tax_id: "00000000-0",
    address: "San Salvador",
    email: "facturas@estudio.akamove.test",
  });
  if (error) throw error;
}

async function svStudioWithAdmin(prefix, plan = "starter") {
  const user = await makeUser(prefix);
  const tenantId = await makeStudio(`Wompi ${prefix}`, { market: "sv", plan });
  createdTenants.push(tenantId);
  const { error } = await adminClient().from("user_tenant").insert({ user_id: user.id, tenant_id: tenantId, role: "admin" });
  if (error) throw error;
  await addBillingDetails(tenantId);
  const client = await clientAs(user.email);
  const { data } = await client.auth.getSession();
  return { user, tenantId, client, token: data.session.access_token };
}

const billingCall = (request, token, path, body) =>
  request.post(`${SV}/api/billing/${path}`, { headers: { Authorization: `Bearer ${token}` }, data: body });

async function webhook(request, paymentId, amount, { transactionId = `tx-${paymentId}`, hash } = {}) {
  const body = JSON.stringify({
    IdTransaccion: transactionId,
    ResultadoTransaccion: "ExitosaAprobada",
    Monto: amount,
    EsProductiva: false,
    EnlacePago: { Id: 1, IdentificadorEnlaceComercio: paymentId, NombreProducto: "RitmoPass" },
  });
  return request.post(`${SV}/api/billing/wompi/webhook`, {
    headers: { "Content-Type": "application/json", wompi_hash: hash ?? sign(body) },
    data: body,
  });
}

const latestPayment = async (tenantId) => {
  const { data } = await adminClient()
    .from("wompi_payment")
    .select("*")
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: false })
    .limit(1)
    .single();
  return data;
};

const billingRow = async (tenantId) =>
  (await adminClient().from("wompi_billing").select("*").eq("tenant_id", tenantId).single()).data;

const tenantPlan = async (tenantId) =>
  (await adminClient().from("tenant").select("plan").eq("id", tenantId).single()).data.plan;

test("a Wompi studio pays, renews early, and upgrades with a test period", async ({ request }) => {
  const { user, tenantId, token } = await svStudioWithAdmin("wompi-pay");

  // What only Stripe has refuses sv studios.
  const stripe = await billingCall(request, token, "portal", { tenantId });
  expect(stripe.status()).toBe(409);
  expect((await stripe.json()).error).toBe("Este estudio paga con Wompi.");

  // The invoice (DTE) needs someone to be made out to first.
  await adminClient().from("billing_details").delete().eq("tenant_id", tenantId);
  const noDetails = await billingCall(request, token, "checkout", { tenantId, plan: "studio", interval: "year" });
  expect(noDetails.status()).toBe(409);
  expect(await noDetails.json()).toMatchObject({ action: "billing_details" });
  await addBillingDetails(tenantId);

  // First payment: a yearly Studio link.
  const pay = await billingCall(request, token, "checkout", { tenantId, plan: "studio", interval: "year" });
  expect(pay.ok()).toBe(true);
  const { url, quote } = await pay.json();
  expect(quote).toMatchObject({ plan: "studio", interval: "year", amount: 765 });
  const payment = await latestPayment(tenantId);
  expect(url).toBe(payment.link_url);
  expect(payment.billing_details).toMatchObject({ legal_name: "Estudio de Prueba", document_type: "factura" });
  // Asking again reuses the open link.
  expect((await (await billingCall(request, token, "checkout", { tenantId, plan: "studio", interval: "year" })).json()).url).toBe(url);

  // Nothing changes until Wompi confirms. A bad signature or short payment is refused.
  expect(await tenantPlan(tenantId)).toBe("starter");
  expect((await webhook(request, payment.id, 765, { hash: "0".repeat(64) })).status()).toBe(401);
  expect((await (await webhook(request, payment.id, 10)).json()).outcome).toBe("rejected");

  const paid = await webhook(request, payment.id, 765);
  expect(await paid.json()).toMatchObject({ outcome: "applied" });
  // Wompi retrying the same webhook is fine.
  expect((await webhook(request, payment.id, 765)).ok()).toBe(true);

  // The admin gets one receipt, in Spanish, however often Wompi retries.
  await expect.poll(async () => (await emailsTo(user.email)).map((m) => m.Subject)).toEqual(["Recibimos tu pago: $765.00"]);

  let billing = await billingRow(tenantId);
  expect(await tenantPlan(tenantId)).toBe("studio");
  const yearOut = new Date(billing.paid_through).getTime() - Date.now();
  expect(yearOut).toBeGreaterThan(364 * DAY);
  expect(yearOut).toBeLessThan(367 * DAY);

  // Pro Studio yearly ($1,530) is over Wompi's $1,000 per link.
  const tooBig = await billingCall(request, token, "preview", { tenantId, plan: "pro studio", interval: "year" });
  expect(tooBig.status()).toBe(409);
  expect((await tooBig.json()).error).toBe("Wompi acepta hasta $1,000 por pago. Elige la opción mensual para este plan.");

  // Upgrade: Pro Studio now (renewing monthly), about half a year's difference owed.
  await adminClient()
    .from("wompi_billing")
    .update({ period_started_at: new Date(Date.now() - 182 * DAY).toISOString(), paid_through: new Date(Date.now() + 183 * DAY).toISOString() })
    .eq("tenant_id", tenantId);
  const preview = await (await billingCall(request, token, "preview", { tenantId, plan: "pro studio", interval: "month" })).json();
  expect(preview.kind).toBe("upgrade");
  expect(preview.difference).toBeGreaterThan(380);
  expect(preview.difference).toBeLessThan(385);
  expect(await tenantPlan(tenantId)).toBe("studio");

  const upgrade = await billingCall(request, token, "change-plan", { tenantId, plan: "pro studio", interval: "month" });
  expect(upgrade.ok()).toBe(true);
  expect(await tenantPlan(tenantId)).toBe("pro studio");
  billing = await billingRow(tenantId);
  expect(Number(billing.test_period_amount)).toBe(preview.difference);

  expect(billing.scheduled_interval).toBe("month");

  // Renewing early: the link carries the difference, and the month is
  // added on top of the current paid_through (no days lost).
  const before = new Date(billing.paid_through);
  const renew = await (await billingCall(request, token, "checkout", { tenantId })).json();
  expect(renew.quote).toMatchObject({ plan: "pro studio", interval: "month", amount: 150 + preview.difference });
  const renewal = await latestPayment(tenantId);
  await webhook(request, renewal.id, renew.quote.amount);
  billing = await billingRow(tenantId);
  expect(Number(billing.test_period_amount)).toBe(0);
  const added = new Date(billing.paid_through).getTime() - before.getTime();
  expect(added).toBeGreaterThan(27 * DAY);
  expect(added).toBeLessThan(32 * DAY);
  expect(billing.billing_interval).toBe("month");

  // A lower plan waits for the renewal.
  const down = await (await billingCall(request, token, "change-plan", { tenantId, plan: "studio", interval: "month" })).json();
  expect(down.kind).toBe("scheduled");
  expect(await tenantPlan(tenantId)).toBe("pro studio");
  expect((await billingRow(tenantId)).scheduled_plan).toBe("studio");
  expect((await (await billingCall(request, token, "checkout", { tenantId })).json()).quote).toMatchObject({ plan: "studio", interval: "month", amount: 75 });
});

test("the return from Wompi confirms a payment when the webhook is late", async ({ request }) => {
  test.skip(LIVE, "needs a real approved transaction id");
  const { tenantId, token } = await svStudioWithAdmin("wompi-return");
  await billingCall(request, token, "checkout", { tenantId, plan: "pro studio", interval: "month" });
  const payment = await latestPayment(tenantId);
  const params = { identificadorEnlaceComercio: payment.id, idTransaccion: `fake-${payment.id}`, idEnlace: payment.link_id, monto: "150.00" };
  params.hash = sign(params.identificadorEnlaceComercio + params.idTransaccion + params.idEnlace + params.monto);

  const forged = await billingCall(request, token, "wompi/confirm", { tenantId, params: { ...params, monto: "1.00" } });
  expect(forged.status()).toBe(400);

  const confirmed = await (await billingCall(request, token, "wompi/confirm", { tenantId, params })).json();
  expect(confirmed.outcome).toBe("applied");
  expect(await tenantPlan(tenantId)).toBe("pro studio");
});

test("an unpaid Wompi studio gets grace, then read-only, then Starter", async ({ page, request }) => {
  const { user, tenantId, client, token } = await svStudioWithAdmin("wompi-late");
  await billingCall(request, token, "checkout", { tenantId, plan: "studio", interval: "month" });
  await webhook(request, (await latestPayment(tenantId)).id, 75);
  const setPaidThrough = (offsetDays) =>
    adminClient()
      .from("wompi_billing")
      .update({ paid_through: new Date(Date.now() + offsetDays * DAY).toISOString() })
      .eq("tenant_id", tenantId);

  // Grace: full access, with a banner.
  await setPaidThrough(-3);
  expect((await client.from("class_type").insert({ tenant_id: tenantId, name: "Salsa" })).error).toBeNull();

  await page.goto(`${SV}/login`);
  await page.getByLabel("Correo electrónico").fill(user.email);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: /venció el/ })).toBeVisible();

  // Read-only: writes are refused, including through RPCs.
  await setPaidThrough(-12);
  const blocked = await client.from("class_type").insert({ tenant_id: tenantId, name: "Bachata" });
  expect(blocked.error?.message).toBe("studio_read_only");
  await page.goto(`${SV}/dashboard/settings/membership`);
  await expect(page.getByText(/Tu estudio está en solo lectura desde el/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Renovar 1 mes/ })).toBeVisible();
  // Changing plans waits for the payment.
  const change = await billingCall(request, token, "change-plan", { tenantId, plan: "pro studio", interval: "month" });
  expect((await change.json()).error).toBe("Primero paga tu renovación y luego cambia de plan.");

  // Paying from read-only starts a fresh month from today and unlocks it.
  await billingCall(request, token, "checkout", { tenantId, interval: "month" });
  await webhook(request, (await latestPayment(tenantId)).id, 75);
  const through = new Date((await billingRow(tenantId)).paid_through).getTime() - Date.now();
  expect(through).toBeGreaterThan(27 * DAY);
  expect((await client.from("class_type").insert({ tenant_id: tenantId, name: "Bachata" })).error).toBeNull();

  // Past the read-only month the nightly sweep moves it to Starter.
  await setPaidThrough(-45);
  const { error } = await adminClient().rpc("sweep_wompi_billing");
  expect(error).toBeNull();
  expect(await tenantPlan(tenantId)).toBe("starter");
});

test("the Membership tab for a Wompi studio is in Spanish and yearly first", async ({ page }) => {
  const { user } = await svStudioWithAdmin("wompi-ui");
  await page.goto(`${SV}/login`);
  await page.getByLabel("Correo electrónico").fill(user.email);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto(`${SV}/dashboard/settings/membership`);
  await expect(page.getByText("Elige un plan abajo. Pagas por adelantado con Wompi, por mes o por año.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Pagar Studio" })).toBeVisible();
  await expect(page.getByText("$765.00 por adelantado con Wompi por un año.")).toBeVisible();
  // Pro Studio yearly is over Wompi's per-link limit.
  await expect(page.getByRole("button", { name: "Pagar Pro Studio" })).toHaveCount(0);
  await expect(page.getByText(/Wompi acepta hasta \$1,000.00 por pago/)).toBeVisible();
  await page.getByRole("button", { name: "Mensual" }).click();
  await expect(page.getByRole("button", { name: "Pagar Pro Studio" })).toBeVisible();
});

test("paying from the page asks for the invoice details first", async ({ page }) => {
  test.skip(LIVE, "the fake link stays on our site");
  const { user, tenantId } = await svStudioWithAdmin("wompi-details");
  await adminClient().from("billing_details").delete().eq("tenant_id", tenantId);
  await page.goto(`${SV}/login`);
  await page.getByLabel("Correo electrónico").fill(user.email);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  // How onboarding hands over a paid plan.
  await page.goto(`${SV}/dashboard/settings/membership?pay=studio&interval=month`);
  const dialog = page.getByRole("dialog", { name: "Datos de facturación" });
  await dialog.getByLabel(/Nombre o razón social/).fill("Estudio Luna");
  await dialog.getByLabel(/NIT o DUI/).fill("123");
  await dialog.getByLabel(/Dirección/).fill("Santa Ana");
  await dialog.getByLabel(/Correo para la factura/).fill("luna@estudio.akamove.test");
  await dialog.getByRole("button", { name: "Guardar y pagar" }).click();
  await expect(dialog.getByText("Escribe un DUI (9 dígitos) o NIT (14 dígitos).")).toBeVisible();
  await dialog.getByLabel(/NIT o DUI/).fill("01234567-8");
  await dialog.getByRole("button", { name: "Guardar y pagar" }).click();
  await expect
    .poll(async () => (await latestPayment(tenantId))?.billing_details?.legal_name)
    .toBe("Estudio Luna");
});

test("reminder emails go out once, before the plan ends and during grace", async ({ request }) => {
  const { user, tenantId } = await svStudioWithAdmin("wompi-remind", "studio");
  const setPaidThrough = (offsetDays) =>
    adminClient().from("wompi_billing").upsert({
      tenant_id: tenantId,
      plan: "studio",
      billing_interval: "month",
      period_started_at: new Date(Date.now() - 30 * DAY).toISOString(),
      paid_through: new Date(Date.now() + offsetDays * DAY).toISOString(),
    });
  const run = () =>
    request.get(`${SV}/api/emails/reminders`, { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } });
  const subjects = async () => (await emailsTo(user.email)).map((m) => m.Subject);

  expect((await request.get(`${SV}/api/emails/reminders`)).status()).toBe(401);
  expect((await setPaidThrough(20)).error).toBeNull();
  await run();
  expect(await subjects()).toEqual([]);
  await setPaidThrough(4);
  await run();
  await run();
  // Polled: another test's run of this job may be the one sending it.
  await expect.poll(subjects).toEqual([expect.stringMatching(/^Tu plan de RitmoPass vence el /)]);
  await setPaidThrough(-6);
  await run();
  await expect.poll(subjects).toContainEqual(expect.stringMatching(/^Tu estudio queda en solo lectura el /));
});

test("live: Wompi creates the link with our reference and amount", async ({ request }) => {
  test.skip(!LIVE, "only with WOMPI_LIVE=1");
  const { tenantId, token } = await svStudioWithAdmin("wompi-live");
  const pay = await billingCall(request, token, "checkout", { tenantId, plan: "studio", interval: "month" });
  const json = await pay.json();
  expect(pay.ok(), JSON.stringify(json)).toBe(true);
  expect(json.url).toMatch(/^https:\/\/[a-z.]*wompi\.sv\//);

  const payment = await latestPayment(tenantId);
  const link = await wompiApi("GET", `/EnlacePago/${payment.link_id}`);
  console.log("Wompi link:", JSON.stringify({ status: link.status, keys: Object.keys(link.body ?? {}) }));
  expect(link.status).toBe(200);
  const body = link.body;
  // Wompi stores our reference (identificadorEnlaceComercio) as nombreEnlace.
  expect(body.nombreEnlace).toBe(payment.id);
  expect(Number(body.monto ?? body.Monto)).toBe(75);
  expect(body.usable ?? body.Usable).toBe(true);

  // A plan change closes the open link in Wompi too.
  await billingCall(request, token, "checkout", { tenantId, plan: "pro studio", interval: "month" });
  const closed = await wompiApi("GET", `/EnlacePago/${payment.link_id}`);
  expect(closed.body.usable ?? closed.body.Usable).toBe(false);
});
