import supabase from "@/lib/supabase/client";
import { OFFLINE, postJson } from "@/lib/api/postJson";
import { getActiveTenantId } from "@/lib/tenant/activeTenant";

// Students paying online with the studio's own Wompi or N1co account
// (sv studios; server side in lib/payments/). The calls that talk to the
// provider go through app/api/payments/ and return { data, error } with
// the error already in the page's language, or PAYMENTS_OFFLINE.
export const PAYMENTS_OFFLINE = OFFLINE;

const call = (path, body = {}) =>
  postJson(`/api/payments/${path}`, { tenantId: getActiveTenantId(), ...body });

// → { account: null | { provider, clientId, name, isTest, connectedAt, webhookUrl } } (admins)
export const getPaymentAccount = () => call("account");
export const connectPaymentAccount = (values) => call("account/connect", values);
export const disconnectPaymentAccount = () => call("account/disconnect");

// item: see app/api/payments/orders/route.js.
// → { id, url, title, amount, expiresAt }
export const createPaymentLink = (studentId, item) => call("orders", { studentId, item });
export const cancelPaymentLink = (orderId) => call("orders/cancel", { orderId });
export const checkPaymentLink = (orderId) => call("orders/check", { orderId });

// Whether the studio can make links, for any member.
// → { provider, is_test } | null when not connected | undefined on failure
export async function getOnlinePaymentsStatus() {
  const { data, error } = await supabase.rpc("online_payments_status", { p_tenant_id: getActiveTenantId() });
  if (error) {
    console.error("Error loading online payments status", error);
    return undefined;
  }
  return data[0] ?? null;
}

// Links, newest first. → { rows, count } | undefined
export async function getOrders(from, to) {
  try {
    const { data, count, error } = await supabase
      .from("student_order")
      .select(
        "id, kind, title, amount, status, link_url, created_at, expires_at, paid_at, student_id, student:student_id(first_name, last_name, phone)",
        { count: "exact" }
      )
      .eq("tenant_id", getActiveTenantId())
      .order("created_at", { ascending: false })
      .range(from, to);
    if (error) throw error;
    return { rows: data, count };
  } catch (error) {
    console.error("Error loading payment links", error);
    return undefined;
  }
}

// Payments that arrived but couldn't be used: the studio has to refund
// them in Wompi or N1co. → rows | undefined
export async function getOrderIssues() {
  const { data, error } = await supabase
    .from("student_order_payment")
    .select(
      "id, amount, issue, received_at, transaction_id, payment_ref, order:order_id(title, amount, student_id, student:student_id(first_name, last_name))"
    )
    .eq("tenant_id", getActiveTenantId())
    .not("issue", "is", null)
    .is("resolved_at", null)
    .order("received_at", { ascending: false });
  if (error) {
    console.error("Error loading payments to refund", error);
    return undefined;
  }
  return data;
}

export async function resolveOrderIssue(id) {
  const { error } = await supabase.rpc("resolve_order_issue", { p_payment_id: id });
  if (error) console.error("Error marking a payment as refunded", error);
  return !error;
}
