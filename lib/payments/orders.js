import "server-only";
import supabaseAdmin from "@/lib/supabase/admin";
import { appUrl } from "@/lib/billing/route";
import { acceptsTestPayments } from "@/lib/wompi/apply";
import { sendOrderReceipt } from "@/lib/email/messages";
import { accountById, activeAccount } from "./accounts";
import { providerFor } from "./providers";

// Payment links for students (migration 031). The caller says what is
// being bought; the price always comes from the studio's own data.

const HOUR_MS = 60 * 60 * 1000;
export const ORDER_TTL_MS = 3 * 24 * HOUR_MS;
// A payment made in the last minute may be confirmed a little later.
const LATE_CHECK_MS = 3 * 24 * HOUR_MS;
const CHECK_EVERY_MS = 5_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value) => UUID.test(value ?? "");

// `code`: a key in messages paymentErrors.*
export class OrderError extends Error {
  constructor(status, code, values) {
    super(code);
    this.status = status;
    this.values = values;
  }
}

const one = async (query) => {
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data;
};

const row = (table, tenantId, id) =>
  isUuid(id) ? one(supabaseAdmin.from(table).select("*").eq("tenant_id", tenantId).eq("id", id)) : null;

async function studioTimezone(tenantId) {
  const setting = await one(
    supabaseAdmin.from("settings").select("value").eq("tenant_id", tenantId).eq("key", "timezone")
  );
  return setting?.value || "America/El_Salvador";
}

const dayIn = (timeZone, date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);

// The first whole hour that already is `day` (or later) in the studio's
// timezone: when an advance price stops being valid.
function startOfDay(day, timeZone) {
  let time = Date.parse(`${day}T00:00:00Z`) - 14 * HOUR_MS;
  while (dayIn(timeZone, new Date(time)) < day) time += HOUR_MS;
  return time;
}

const nextDay = (day) => new Date(Date.parse(`${day}T00:00:00Z`) + 24 * HOUR_MS).toISOString().slice(0, 10);

// What's being bought → { title, amount, columns, expiresBy? }.
async function quote(tenantId, item) {
  if (item.kind === "classes") {
    const classIds = [...new Set(Array.isArray(item.classIds) ? item.classIds : [])];
    const period = await row("period", tenantId, item.periodId);
    if (!period || !classIds.length || !classIds.every(isUuid)) throw new OrderError(400, "pickItem");
    const { data: classes, error } = await supabaseAdmin
      .from("class")
      .select("id, name")
      .eq("tenant_id", tenantId)
      .is("archived_at", null)
      // Limited classes are booked by date, not paid by period.
      .is("capacity", null)
      .in("id", classIds);
    if (error) throw error;
    if (classes.length !== classIds.length) throw new OrderError(400, "pickItem");
    // The period's price list: 1 class, 2 classes… the last one covers any more.
    const prices = period.prices ?? [];
    return {
      title: `${period.name}: ${classes.map((c) => c.name).join(", ")}`,
      amount: Number(prices[Math.min(classIds.length, prices.length) - 1]),
      columns: { period_id: period.id, class_ids: classIds },
    };
  }

  if (item.kind === "punch_pass") {
    const type = await row("punch_pass_type", tenantId, item.passTypeId);
    if (!type?.is_active) throw new OrderError(400, "pickItem");
    return {
      title: type.name,
      amount: Number(type.price),
      columns: {
        pass_type_id: type.id,
        pass: { name: type.name, total_entries: type.total_entries, validity_days: type.validity_days },
      },
    };
  }

  if (item.kind === "event") {
    const event = await row("events", tenantId, item.eventId);
    if (!event) throw new OrderError(400, "pickItem");
    const timeZone = await studioTimezone(tenantId);
    const today = dayIn(timeZone, new Date());
    if (event.event_date < today) throw new OrderError(409, "eventOver");
    const isToday = event.event_date === today;
    return {
      title: event.event_name,
      amount: Number(isToday ? event.date_of_event_price : event.event_price),
      columns: { event_id: event.id },
      // The advance price ends when the event's day starts.
      expiresBy: startOfDay(isToday ? nextDay(today) : event.event_date, timeZone),
    };
  }

  if (item.kind === "membership") {
    const type = await row("membership_type", tenantId, item.membershipTypeId);
    const amount = item.interval === "year" ? type?.yearly_price : type?.monthly_price;
    if (!type?.is_active || !["month", "year"].includes(item.interval) || amount == null) {
      throw new OrderError(400, "pickItem");
    }
    return {
      title: type.name,
      amount: Number(amount),
      columns: { membership_type_id: type.id, billing_interval: item.interval },
    };
  }

  throw new OrderError(400, "pickItem");
}

const sameItem = (a, b) =>
  ["kind", "period_id", "pass_type_id", "event_id", "membership_type_id", "billing_interval"].every(
    (key) => (a[key] ?? null) === (b[key] ?? null)
  ) && [...(a.class_ids ?? [])].sort().join() === [...(b.class_ids ?? [])].sort().join();

// A payment link for a student → the student_order row. An open link for
// the same thing at the same price is reused.
// tenant: { id, name }; item: { kind, ...ids }.
export async function createOrder({ tenant, studentId, item, createdBy = null, ttlMs = ORDER_TTL_MS }) {
  const [account, student, { data: readOnly, error: readOnlyError }] = await Promise.all([
    activeAccount(tenant.id),
    row("student", tenant.id, studentId),
    supabaseAdmin.rpc("tenant_is_read_only", { p_tenant_id: tenant.id }),
  ]);
  if (readOnlyError) throw readOnlyError;
  if (readOnly) throw new OrderError(409, "readOnly");
  if (!account) throw new OrderError(409, "notConnected");
  if (!student) throw new OrderError(404, "studentNotFound");

  const { title, amount, columns, expiresBy } = await quote(tenant.id, item);
  if (!(amount > 0)) throw new OrderError(409, "noPrice");
  const provider = providerFor(account.provider);
  if (provider.maxAmount && amount > provider.maxAmount) {
    throw new OrderError(409, "overLimit", { max: provider.maxAmount.toLocaleString("en-US") });
  }

  const wanted = { kind: item.kind, ...columns };
  const { data: open, error: openError } = await supabaseAdmin
    .from("student_order")
    .select("*")
    .eq("student_id", student.id)
    .eq("account_id", account.id)
    .eq("status", "open")
    .not("link_url", "is", null)
    // Not one that's about to run out.
    .gt("expires_at", new Date(Math.min(Date.now() + 12 * HOUR_MS, expiresBy ?? Infinity) - 1000).toISOString());
  if (openError) throw openError;
  const same = open.find((o) => sameItem(o, wanted) && Number(o.amount) === amount && o.title === title);
  if (same) return same;

  const expiresAt = new Date(Math.min(Date.now() + ttlMs, expiresBy ?? Infinity)).toISOString();
  const { data: order, error } = await supabaseAdmin
    .from("student_order")
    .insert({
      tenant_id: tenant.id,
      account_id: account.id,
      student_id: student.id,
      title,
      amount,
      created_by: createdBy,
      expires_at: expiresAt,
      ...wanted,
    })
    .select("*")
    .single();
  if (error) throw error;

  try {
    const link = await provider.createLink(account, {
      orderId: order.id,
      amount,
      title,
      description: tenant.name,
      returnUrl: appUrl(`/pay/${order.id}`, "sv"),
      webhookUrl: appUrl(`/api/payments/webhook/${account.id}`, "sv"),
      expiresAt,
    });
    const { data: saved, error: saveError } = await supabaseAdmin
      .from("student_order")
      .update({ link_id: link.id, link_url: link.url })
      .eq("id", order.id)
      .select("*")
      .single();
    if (saveError) throw saveError;
    return saved;
  } catch (linkError) {
    await supabaseAdmin.from("student_order").delete().eq("id", order.id);
    console.error("[payments] couldn't create a link", linkError);
    throw new OrderError(502, "providerFailed");
  }
}

// Records a payment the provider confirmed.
// → 'applied' | 'duplicate' | 'ignored' | an issue staff have to refund.
async function settle(order, account, payment, ref = null) {
  if (payment.isTest && !acceptsTestPayments()) return "ignored";
  const { data: outcome, error } = await supabaseAdmin.rpc("apply_student_payment", {
    p_order_id: order.id,
    p_account_id: account.id,
    p_transaction_id: payment.transactionId,
    p_amount: payment.amount,
    p_payment_ref: ref,
  });
  if (error) throw error;
  if (outcome === "applied") await sendOrderReceipt(order.id);
  else if (outcome !== "duplicate") console.error("[payments] payment needs a refund", { order: order.id, outcome });
  return outcome;
}

// A verified webhook → outcome. "not_ours" for payments the studio took
// with the same account for something else.
export async function settleWebhook(account, { orderId, payment, ref }) {
  if (!isUuid(orderId)) return "not_ours";
  const order = await one(
    supabaseAdmin.from("student_order").select("*").eq("id", orderId).eq("account_id", account.id)
  );
  if (!order) return "not_ours";
  const confirmed = payment ?? (await providerFor(account.provider).findPayment(account, order));
  // The provider announced it but doesn't show it yet: fail, so it retries.
  if (!confirmed) throw new Error(`order ${orderId} isn't paid according to the provider`);
  return settle(order, account, confirmed, ref);
}

// Asks the provider whether an order was paid, for webhooks that are late
// or lost. At most once every few seconds per order. → the order row.
export async function checkOrder(orderId) {
  const current = () => one(supabaseAdmin.from("student_order").select("*").eq("id", orderId));
  const order = await one(
    supabaseAdmin
      .from("student_order")
      .update({ checked_at: new Date().toISOString() })
      .eq("id", orderId)
      .in("status", ["open", "expired", "cancelled"])
      .not("link_id", "is", null)
      .gt("expires_at", new Date(Date.now() - LATE_CHECK_MS).toISOString())
      .or(`checked_at.is.null,checked_at.lt.${new Date(Date.now() - CHECK_EVERY_MS).toISOString()}`)
      .select("*")
  );
  if (!order) return current();

  const account = await accountById(order.account_id);
  const payment = account && (await providerFor(account.provider).findPayment(account, order));
  if (payment) await settle(order, account, payment);
  else if (order.status === "open" && new Date(order.expires_at) < new Date()) {
    const { error } = await supabaseAdmin
      .from("student_order")
      .update({ status: "expired" })
      .eq("id", order.id)
      .eq("status", "open");
    if (error) throw error;
  }
  return current();
}

// Staff no longer want it paid. Checks first that it wasn't already.
export async function cancelOrder(tenantId, orderId) {
  const order = await row("student_order", tenantId, orderId);
  if (!order) throw new OrderError(404, "orderNotFound");
  const checked = await checkOrder(order.id);
  if (checked.status === "paid") throw new OrderError(409, "alreadyPaid");
  const { data, error } = await supabaseAdmin
    .from("student_order")
    .update({ status: "cancelled" })
    .eq("id", order.id)
    .in("status", ["open", "expired"])
    .select("id");
  if (error) throw error;
  if (data.length) {
    const account = await accountById(order.account_id);
    if (account) await providerFor(account.provider).closeLink(account, order.link_id);
  }
}

// Nightly: every link that could still have been paid, then the keys of
// accounts replaced long enough ago that nothing can arrive for them.
export async function reconcileOrders() {
  const results = { checked: 0, paid: 0, failed: [] };
  const { data, error } = await supabaseAdmin
    .from("student_order")
    .select("id, status")
    .in("status", ["open", "expired", "cancelled"])
    .not("link_id", "is", null)
    .gt("expires_at", new Date(Date.now() - LATE_CHECK_MS).toISOString())
    .order("checked_at", { ascending: true, nullsFirst: true })
    .limit(500);
  if (error) throw error;
  for (const { id } of data) {
    try {
      const after = await checkOrder(id);
      results.checked += 1;
      if (after?.status === "paid") results.paid += 1;
    } catch (checkError) {
      console.error(`[payments] couldn't check order ${id}`, checkError);
      results.failed.push(id);
    }
  }

  const { error: purgeError } = await supabaseAdmin
    .from("payment_account")
    .update({ secret_encrypted: null, webhook_secret_encrypted: null })
    .eq("is_active", false)
    .not("secret_encrypted", "is", null)
    .lt("deactivated_at", new Date(Date.now() - 20 * 24 * HOUR_MS).toISOString());
  if (purgeError) throw purgeError;
  return results;
}
