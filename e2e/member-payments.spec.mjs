import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import { test, expect } from "@playwright/test";
import { PASSWORD } from "./fixtures.mjs";
import { adminClient, clientAs, emailsTo, makeStudent, makeStudio, makeUser, uniqueEmail } from "./helpers.mjs";

// Backlog 007 phase 5 + 012: students pay their studio through the
// studio's own Wompi or N1co account. Wompi is in fake mode (these play
// its signed webhooks); N1co's API is played by a small server here
// (N1CO_API_URL in playwright.config.mjs).
const SV = `http://sv.localhost:${process.env.E2E_PORT ?? 3100}`;
const DAY = 24 * 60 * 60 * 1000;
const WOMPI_SECRET = "studio-own-secret";
const N1CO_KEY = "n1co-key";
const N1CO_WEBHOOK_SECRET = "n1co-webhook-secret";

// One worker: the N1co server has a fixed port.
test.describe.configure({ mode: "default" });

const n1coOrders = new Map(); // orderCode → { reference, total, status }
let n1coServer;

test.beforeAll(async () => {
  n1coServer = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const send = (status, body) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body));
    };
    if (req.headers.authorization !== `Bearer ${N1CO_KEY}`) return send(401, { title: "Unauthorized" });
    if (req.method === "POST" && req.url === "/api/paymentlink/checkout") {
      const body = JSON.parse(raw);
      const orderCode = `code-${n1coOrders.size + 1}-${Date.now()}`;
      n1coOrders.set(orderCode, { reference: body.orderReference, total: body.amount, status: "PENDING" });
      return send(200, { orderCode, orderId: n1coOrders.size, paymentLinkUrl: `https://pay.n1co.test/${orderCode}` });
    }
    const order = n1coOrders.get(req.url.split("/").pop());
    if (!order) return send(404, { title: "Not found" });
    send(200, { orderReference: order.reference, orderStatus: order.status, total: order.total });
  });
  await new Promise((resolve, reject) => n1coServer.on("error", reject).listen(3199, "127.0.0.1", resolve));
});

test.afterAll(() => new Promise((resolve) => (n1coServer ? n1coServer.close(resolve) : resolve())));

const today = (offset = 0) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/El_Salvador" }).format(new Date(Date.now() + offset * DAY));

async function member(tenantId, prefix, role) {
  const user = await makeUser(prefix);
  const { error } = await adminClient().from("user_tenant").insert({ user_id: user.id, tenant_id: tenantId, role });
  if (error) throw error;
  const client = await clientAs(user.email);
  const { data } = await client.auth.getSession();
  return { ...user, client, token: data.session.access_token };
}

// A Salvadoran studio with something of each kind to sell.
async function makeSvStudio(prefix) {
  const db = adminClient();
  const tenantId = await makeStudio(`Estudio ${prefix}`, { market: "sv", plan: "pro studio" });
  const insert = async (table, values) => {
    const { data, error } = await db.from(table).insert({ tenant_id: tenantId, ...values }).select("id").single();
    if (error) throw new Error(`${table}: ${error.message}`);
    return data.id;
  };
  const admin = await member(tenantId, `${prefix}-admin`, "admin");
  const staff = await member(tenantId, `${prefix}-staff`, "staff");
  const studentEmail = uniqueEmail(`${prefix}-student`);
  const studentId = await makeStudent(tenantId, studentEmail, "Lucia");
  const typeId = await insert("class_type", { name: "Salsa" });
  const classes = [];
  for (const level of [1, 2, 3]) {
    classes.push(await insert("class", { name: `Salsa ${level}`, level, class_type: typeId }));
  }
  const periodId = await insert("period", { name: "Mes actual", start_date: today(-5), end_date: today(25), prices: [30, 50] });
  const passTypeId = await insert("punch_pass_type", { name: "Pase de 5", total_entries: 5, price: 40, validity_days: 60 });
  const eventId = await insert("events", { event_name: "Social", event_date: today(10), event_price: 10, date_of_event_price: 15 });
  const membershipTypeId = await insert("membership_type", { name: "Ilimitada", monthly_price: 60, yearly_price: 600 });
  return { db, tenantId, admin, staff, studentId, studentEmail, classes, periodId, passTypeId, eventId, membershipTypeId };
}

const call = (request, token, path, body) =>
  request.post(`${SV}/api/payments/${path}`, { headers: { Authorization: `Bearer ${token}` }, data: body });

const accountOf = async (tenantId) =>
  (await adminClient().from("payment_account").select("*").eq("tenant_id", tenantId).eq("is_active", true).single()).data;

const connectWompi = (request, studio, secret = WOMPI_SECRET) =>
  call(request, studio.admin.token, "account/connect", {
    tenantId: studio.tenantId, provider: "wompi", clientId: "studio-app", secret,
  });

const createLink = async (request, studio, item, token = studio.staff.token) => {
  const res = await call(request, token, "orders", { tenantId: studio.tenantId, studentId: studio.studentId, item });
  return { status: res.status(), ...(await res.json()) };
};

async function wompiPays(request, accountId, orderId, amount, { transactionId = `tx-${orderId}`, secret = WOMPI_SECRET } = {}) {
  const body = JSON.stringify({
    IdTransaccion: transactionId,
    ResultadoTransaccion: "ExitosaAprobada",
    Monto: amount,
    EsProductiva: false,
    EnlacePago: { Id: 1, IdentificadorEnlaceComercio: orderId },
  });
  const res = await request.post(`${SV}/api/payments/webhook/${accountId}`, {
    headers: { "Content-Type": "application/json", wompi_hash: createHmac("sha256", secret).update(body).digest("hex") },
    data: body,
  });
  return { status: res.status(), ...(await res.json()) };
}

async function n1coPays(request, accountId, orderId, { eventId, paymentId, secret = N1CO_WEBHOOK_SECRET } = {}) {
  const body = JSON.stringify({
    orderId: 1,
    orderReference: orderId,
    orderType: "FASTLINK_CHARGE",
    type: "SuccessPayment",
    metadata: { PaymentId: paymentId, Status: "SUCCEEDED" },
  });
  const res = await request.post(`${SV}/api/payments/webhook/${accountId}`, {
    headers: {
      "Content-Type": "application/json",
      "X-H4B-Hmac-Sha256": createHmac("sha256", secret).update(body).digest("base64"),
      "X-H4B-Event-Id": eventId,
    },
    data: body,
  });
  return { status: res.status(), ...(await res.json()) };
}

const loginSv = async (page, email) => {
  await page.goto(`${SV}/login`);
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/);
};

test("connecting an account: admins only, keys checked, encrypted and never returned", async ({ request }) => {
  const studio = await makeSvStudio("connect");
  const { tenantId, admin, staff } = studio;

  expect((await call(request, staff.token, "account", { tenantId })).status()).toBe(403);
  const refused = await connectWompi(request, studio, "bad-secret");
  expect(refused.status()).toBe(400);
  expect((await refused.json()).error).toMatch(/^Esas llaves no funcionaron/);
  expect((await connectWompi(request, studio)).ok()).toBe(true);

  const row = await accountOf(tenantId);
  expect(row.secret_encrypted).toMatch(/^v1\./);
  expect(row.secret_encrypted).not.toContain(WOMPI_SECRET);
  const shown = await (await call(request, admin.token, "account", { tenantId })).json();
  expect(shown.account).toMatchObject({ provider: "wompi", clientId: "studio-app", isTest: true });
  expect(JSON.stringify(shown)).not.toContain(WOMPI_SECRET);
  expect(JSON.stringify(shown)).not.toContain(row.secret_encrypted);

  // Nobody reads the table directly; members only learn the provider.
  expect((await admin.client.from("payment_account").select("*")).data ?? []).toEqual([]);
  expect((await staff.client.rpc("online_payments_status", { p_tenant_id: tenantId })).data).toEqual([
    { provider: "wompi", is_test: true },
  ]);

  // Another studio's admin can't use or see it.
  const other = await makeSvStudio("connect-other");
  expect((await call(request, other.admin.token, "account", { tenantId })).status()).toBe(403);
  expect((await other.admin.client.rpc("online_payments_status", { p_tenant_id: tenantId })).data).toEqual([]);

  // Same account, new keys: the same row. Another provider: a new one.
  await connectWompi(request, studio, "rotated-secret");
  expect((await accountOf(tenantId)).id).toBe(row.id);
  const n1co = { tenantId, provider: "n1co", isTest: true };
  expect((await call(request, admin.token, "account/connect", { ...n1co, secret: "wrong" })).status()).toBe(400);
  expect((await call(request, admin.token, "account/connect", { ...n1co, secret: N1CO_KEY })).ok()).toBe(true);
  expect((await accountOf(tenantId)).provider).toBe("n1co");
});

test("Wompi: each kind of link records its sale once, at the studio's price", async ({ request }) => {
  const studio = await makeSvStudio("wompi");
  const { db, tenantId, studentId, studentEmail, classes, periodId } = studio;
  await connectWompi(request, studio);
  const { id: accountId } = await accountOf(tenantId);

  // Three classes: the price list's last price. A made-up amount is ignored.
  const classItem = { kind: "classes", periodId, classIds: classes, amount: 1 };
  const link = await createLink(request, studio, classItem);
  expect(link).toMatchObject({ status: 200, amount: 50 });
  expect((await createLink(request, studio, classItem)).id).toBe(link.id);

  // Signed with something else: refused.
  expect((await wompiPays(request, accountId, link.id, 50, { secret: "nope" })).status).toBe(401);
  expect(await wompiPays(request, accountId, link.id, 50)).toMatchObject({ status: 200, outcome: "applied" });
  expect(await wompiPays(request, accountId, link.id, 50)).toMatchObject({ status: 200, outcome: "duplicate" });

  const { data: payments } = await db.from("payment").select("*").eq("student_id", studentId);
  expect(payments).toHaveLength(1);
  expect(payments[0]).toMatchObject({ payment_method: "Wompi", period_id: periodId, online_order_id: link.id });
  expect(Number(payments[0].payment_amount)).toBe(50);
  expect([...payments[0].classes].sort()).toEqual([...classes].sort());
  await expect.poll(async () => (await emailsTo(studentEmail)).map((m) => m.Subject)).toEqual([
    expect.stringMatching(/^Pago recibido: Mes actual/),
  ]);

  const pass = await createLink(request, studio, { kind: "punch_pass", passTypeId: studio.passTypeId });
  await wompiPays(request, accountId, pass.id, 40);
  const { data: passes } = await db.from("punch_pass").select("*").eq("student_id", studentId);
  expect(passes).toHaveLength(1);
  expect(passes[0]).toMatchObject({ name: "Pase de 5", total_entries: 5, payment_method: "Wompi", online_order_id: pass.id });
  expect(passes[0].expires_on).not.toBeNull();

  // The advance price, on a link that dies before the event's day starts.
  const event = await createLink(request, studio, { kind: "event", eventId: studio.eventId });
  expect(event.amount).toBe(10);
  await wompiPays(request, accountId, event.id, 10);
  const { data: tickets } = await db.from("event_payment").select("*").eq("event_id", studio.eventId);
  expect(tickets).toHaveLength(1);
  expect(tickets[0].online_order_id).toBe(event.id);
  expect(tickets[0].payment_method).toBe("Wompi");

  const item = { kind: "membership", membershipTypeId: studio.membershipTypeId, interval: "month" };
  const first = await createLink(request, studio, item);
  await wompiPays(request, accountId, first.id, 60);
  const read = async () => (await db.from("student_membership").select("*").eq("student_id", studentId).single()).data;
  const started = await read();
  expect(started).toMatchObject({ name: "Ilimitada", billing_interval: "month" });
  // Renewing early adds to what's left.
  const second = await createLink(request, studio, item);
  expect(second.id).not.toBe(first.id);
  await wompiPays(request, accountId, second.id, 60);
  const added = Date.parse((await read()).paid_through) - Date.parse(started.paid_through);
  expect(added / DAY).toBeGreaterThan(26);
  expect(added / DAY).toBeLessThan(32);

  // The day-of price, once it's the event's day.
  await db.from("events").update({ event_date: today() }).eq("id", studio.eventId);
  expect((await createLink(request, studio, { kind: "event", eventId: studio.eventId })).amount).toBe(15);
  await db.from("events").update({ event_date: today(-1) }).eq("id", studio.eventId);
  expect((await createLink(request, studio, { kind: "event", eventId: studio.eventId })).error).toBe("Ese evento ya pasó.");

  // Wompi's limit per link.
  await db.from("membership_type").update({ yearly_price: 1200 }).eq("id", studio.membershipTypeId);
  expect((await createLink(request, studio, { ...item, interval: "year" })).error).toBe("Wompi acepta hasta $1,000 por pago.");

  // "Online" can't be typed in by hand.
  const fake = await studio.staff.client
    .from("payment")
    .insert({ tenant_id: tenantId, student_id: studentId, classes: [], payment_amount: 5, online_order_id: link.id });
  expect(fake.error?.message).toBe("online_order_read_only");
});

test("money that can't be used is flagged for a refund, not recorded", async ({ request }) => {
  const studio = await makeSvStudio("issues");
  const { db, tenantId, admin, staff } = studio;
  await connectWompi(request, studio);
  const { id: accountId } = await accountOf(tenantId);
  const item = { kind: "punch_pass", passTypeId: studio.passTypeId };

  const link = await createLink(request, studio, item);
  expect((await wompiPays(request, accountId, link.id, 5, { transactionId: `short-${link.id}` })).outcome).toBe("short");
  expect((await wompiPays(request, accountId, link.id, 40)).outcome).toBe("applied");
  expect((await wompiPays(request, accountId, link.id, 40, { transactionId: `again-${link.id}` })).outcome).toBe("paid_twice");

  const cancelled = await createLink(request, studio, item);
  expect((await call(request, staff.token, "orders/cancel", { tenantId, orderId: cancelled.id })).ok()).toBe(true);
  expect((await wompiPays(request, accountId, cancelled.id, 40)).outcome).toBe("cancelled");
  expect((await db.from("punch_pass").select("id").eq("tenant_id", tenantId)).data).toHaveLength(1);

  // A payment the studio took with the same account for something else.
  expect((await wompiPays(request, accountId, crypto.randomUUID(), 40)).outcome).toBe("not_ours");

  const { data: issues } = await staff.client.from("student_order_payment").select("id, issue").not("issue", "is", null);
  expect(issues.map((i) => i.issue).sort()).toEqual(["cancelled", "paid_twice", "short"]);
  expect((await staff.client.rpc("resolve_order_issue", { p_payment_id: issues[0].id })).error?.message).toBe("payment_not_found");
  expect((await admin.client.rpc("resolve_order_issue", { p_payment_id: issues[0].id })).error).toBeNull();

  // Another studio can't confirm, see or cancel this one's orders.
  const other = await makeSvStudio("issues-other");
  await connectWompi(request, other, "other-secret");
  const open = await createLink(request, studio, item);
  const otherAccount = await accountOf(other.tenantId);
  expect((await wompiPays(request, otherAccount.id, open.id, 40, { secret: "other-secret" })).outcome).toBe("not_ours");
  expect((await wompiPays(request, accountId, open.id, 40, { secret: "other-secret" })).status).toBe(401);
  expect((await call(request, other.admin.token, "orders/cancel", { tenantId: other.tenantId, orderId: open.id })).status()).toBe(404);
  expect((await other.admin.client.from("student_order").select("id").eq("id", open.id)).data).toEqual([]);

  // Read-only studio: no new links, but a payment already made still counts.
  await db.from("wompi_billing").insert({
    tenant_id: tenantId, plan: "pro studio", billing_interval: "month",
    period_started_at: new Date(Date.now() - 45 * DAY).toISOString(),
    paid_through: new Date(Date.now() - 12 * DAY).toISOString(),
  });
  expect((await createLink(request, studio, { kind: "event", eventId: studio.eventId })).error).toMatch(/solo lectura/);
  expect((await wompiPays(request, accountId, open.id, 40)).outcome).toBe("applied");
});

test("N1co: confirmed with its API, repeats ignored, missed webhooks found", async ({ request }) => {
  const studio = await makeSvStudio("n1co");
  const { db, tenantId, admin, studentId } = studio;
  const connect = (values) =>
    call(request, admin.token, "account/connect", { tenantId, provider: "n1co", isTest: true, ...values });
  expect((await connect({ secret: N1CO_KEY })).ok()).toBe(true);
  const { id: accountId } = await accountOf(tenantId);
  const item = { kind: "punch_pass", passTypeId: studio.passTypeId };
  const codeOf = async (id) => (await db.from("student_order").select("link_id").eq("id", id).single()).data.link_id;
  const markPaid = async (id) => (n1coOrders.get(await codeOf(id)).status = "PAID");
  const passes = async () => (await db.from("punch_pass").select("payment_method").eq("student_id", studentId)).data;

  // Before its webhook secret is saved, nothing can be verified.
  const link = await createLink(request, studio, item);
  expect(link.url).toMatch(/^https:\/\/pay\.n1co\.test\//);
  expect((await n1coPays(request, accountId, link.id, { eventId: "e0", paymentId: "p0" })).status).toBe(401);
  expect((await connect({ webhookSecret: N1CO_WEBHOOK_SECRET })).ok()).toBe(true);
  expect((await accountOf(tenantId)).id).toBe(accountId);

  // A signed notice isn't enough: N1co has to say it's paid.
  expect((await n1coPays(request, accountId, link.id, { eventId: "e1", paymentId: "p1" })).status).toBe(500);
  expect(await passes()).toHaveLength(0);
  await markPaid(link.id);
  expect((await n1coPays(request, accountId, link.id, { eventId: "e1", paymentId: "p1", secret: "nope" })).status).toBe(401);
  expect((await n1coPays(request, accountId, link.id, { eventId: "e1", paymentId: "p1" })).outcome).toBe("applied");
  expect((await n1coPays(request, accountId, link.id, { eventId: "e1", paymentId: "p1" })).outcome).toBe("duplicate");
  expect((await n1coPays(request, accountId, link.id, { eventId: "e2", paymentId: "p1" })).outcome).toBe("duplicate");
  expect((await n1coPays(request, accountId, link.id, { eventId: "e3", paymentId: "p2" })).outcome).toBe("paid_twice");
  expect(await passes()).toEqual([{ payment_method: "N1co" }]);

  // The webhook never came: the student's return page finds it…
  const missed = await createLink(request, studio, item);
  await markPaid(missed.id);
  const status = await (await request.get(`${SV}/api/payments/orders/status?id=${missed.id}`)).json();
  expect(status).toMatchObject({ status: "paid", title: "Pase de 5", amount: 40 });
  expect(JSON.stringify(status)).not.toContain("Lucia");
  // …or the nightly job does.
  const late = await createLink(request, studio, item);
  await markPaid(late.id);
  expect((await request.get(`${SV}/api/payments/reconcile`)).status()).toBe(401);
  const nightly = await request.get(`${SV}/api/payments/reconcile`, { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } });
  expect(nightly.ok()).toBe(true);
  expect((await db.from("student_order").select("status").eq("id", late.id).single()).data.status).toBe("paid");
  expect(await passes()).toHaveLength(3);
  // The webhook arriving afterwards changes nothing.
  expect((await n1coPays(request, accountId, late.id, { eventId: "e4", paymentId: "p4" })).outcome).toBe("duplicate");
  expect(await passes()).toHaveLength(3);
});

test("students get membership reminders, with a link when the studio takes online payments", async ({ request }) => {
  const studio = await makeSvStudio("remind");
  const record = await studio.staff.client.rpc("record_membership_payment", {
    p_student_id: studio.studentId, p_type_id: studio.membershipTypeId, p_interval: "month", p_amount: 60, p_method: "Cash",
  });
  expect(record.error).toBeNull();
  const setThrough = (offset) =>
    studio.db.from("student_membership").update({ paid_through: today(offset) }).eq("student_id", studio.studentId);
  const run = () => request.get(`${SV}/api/emails/reminders`, { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } });
  const orders = async () => (await studio.db.from("student_order").select("id").eq("tenant_id", studio.tenantId)).data;

  await setThrough(4);
  await run();
  await run();
  // Polled: the job covers every studio, so another test's run may be the
  // one sending it.
  const subjects = async () => (await emailsTo(studio.studentEmail)).map((m) => m.Subject);
  await expect.poll(subjects).toEqual([expect.stringMatching(/^Tu membresía Ilimitada vence el /)]);
  expect(await orders()).toHaveLength(0);

  await connectWompi(request, studio);
  await setThrough(-1);
  await run();
  await expect.poll(async () => (await subjects()).length).toBe(2);
  expect(await orders()).not.toHaveLength(0);

  // Someone who stopped renewing isn't chased.
  const { data } = await studio.db.from("student_membership").select("id").eq("student_id", studio.studentId).single();
  expect((await studio.staff.client.rpc("set_membership_cancelled", { p_membership_id: data.id, p_cancelled: true })).error).toBeNull();
  await setThrough(3);
  await run();
  expect(await emailsTo(studio.studentEmail)).toHaveLength(2);
});

test("on screen: connect, send a link, see it paid, and record a membership", async ({ page, request }) => {
  const studio = await makeSvStudio("ui");
  await loginSv(page, studio.admin.email);

  // Connect.
  await page.goto(`${SV}/dashboard/settings`);
  await page.getByRole("link", { name: "Pagos en línea" }).click();
  await page.getByLabel(/App ID/).fill("studio-app");
  await page.getByLabel(/API Secret/).fill(WOMPI_SECRET);
  await page.getByRole("button", { name: "Conectar", exact: true }).click();
  await expect(page.getByText("Cuenta de prueba")).toBeVisible();

  // A link for a pass, ready to send.
  await page.goto(`${SV}/dashboard/payments/${studio.studentId}?sell=punch-pass`);
  const card = page.getByRole("region", { name: "Enlace de pago" });
  await card.getByRole("combobox", { name: "Pase de clases" }).click();
  await page.getByRole("option", { name: /Pase de 5/ }).click();
  await card.getByRole("button", { name: "Crear enlace" }).click();
  await expect(card.getByRole("link", { name: "Enviar por WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\//);

  const { data: order } = await studio.db.from("student_order").select("id").eq("tenant_id", studio.tenantId).single();
  await page.goto(`${SV}/dashboard/payments?tab=online`);
  await expect(page.getByText("Esperando el pago")).toBeVisible();
  await wompiPays(request, (await accountOf(studio.tenantId)).id, order.id, 40);
  await page.reload();
  await expect(page.getByText("Pagado", { exact: true })).toBeVisible();
  await page.goto(`${SV}/pay/${order.id}`);
  await expect(page.getByRole("heading", { name: "Pago recibido" })).toBeVisible();

  // A membership paid at the desk.
  await page.goto(`${SV}/dashboard/students/${studio.studentId}`);
  await page.getByRole("link", { name: "Agregar membresía" }).click();
  await expect(page.getByRole("tab", { name: "Membresía" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tabpanel").getByRole("button", { name: "Registrar pago" }).click();
  await expect(page).toHaveURL(new RegExp(`/dashboard/students/${studio.studentId}`));
  const membership = page.getByRole("region", { name: "Membresía" });
  await expect(membership.getByText("Activa", { exact: true })).toBeVisible();
  await page.goto(`${SV}/dashboard/check-in?student=${studio.studentId}`);
  await expect(page.getByText("Membresía activa")).toBeVisible();
  await page.goto(`${SV}/dashboard/memberships`);
  await expect(page.getByRole("link", { name: "Lucia Student" })).toBeVisible();

  // Undone, it's gone.
  await page.goto(`${SV}/dashboard/students/${studio.studentId}`);
  await membership.getByRole("button", { name: "Deshacer este pago" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Deshacer pago" }).click();
  await expect(page.getByText("Este estudiante no tiene una membresía.")).toBeVisible();
});

test("the public pages: privacy and terms in Spanish", async ({ page }) => {
  await page.goto(`${SV}/privacy`);
  await expect(page.getByRole("heading", { level: 1, name: "Privacidad" })).toBeVisible();
  await page.getByRole("link", { name: "Términos" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Términos" })).toBeVisible();
});

test("a Salvadoran studio starts in its own timezone and names periods in Spanish", async () => {
  const tenantId = await makeStudio("Estudio zona", { market: "sv" });
  const db = adminClient();
  const { data } = await db.from("settings").select("value").eq("tenant_id", tenantId).eq("key", "timezone").single();
  expect(data.value).toBe("America/El_Salvador");
  const name = (format, market) => db.rpc("auto_period_name", { p_month: "2026-11-01", p_format: format, p_market: market });
  const { data: spanish, error } = await name("month_year", "sv");
  expect(error).toBeNull();
  expect(spanish).toBe("Noviembre 2026");
  expect((await name("month_year", "us")).data).toBe("November 2026");
});
