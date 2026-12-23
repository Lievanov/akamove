import supabase from "@/lib/supabase/client";
import { OFFLINE, postJson } from "@/lib/api/postJson";

// Client side of the billing routes (app/api/billing/). Each call sends
// the user's Supabase access token and returns { data, error } with
// user-facing copy in the page's language (the routes translate it), like
// api/tenant/tenant.js. Some errors carry an `action` ("pay_invoice",
// "resume", "update_address") the UI can offer.
//
// When the route can't be reached at all the error is BILLING_OFFLINE;
// show it with useBillingErrorText().
export const BILLING_OFFLINE = OFFLINE;

const call = (path, body) => postJson(`/api/billing/${path}`, body);

// → { url } of the page to pay on (Stripe Checkout or Wompi).
export const startCheckout = (tenantId, plan, interval) =>
  call("checkout", { tenantId, plan, interval });

// → { url } of the Stripe Customer Portal. flow "payment_method" opens
// straight on the update-card screen.
export const openBillingPortal = (tenantId, flow) => call("portal", { tenantId, flow });

// → { kind, amountDue, tax, total, currency, prorationDate, effectiveAt, ... }
export const previewPlanChange = (tenantId, plan, interval) =>
  call("preview", { tenantId, plan, interval });

// → { status: "applied" | "scheduled" | "payment_required", invoiceUrl?, effectiveAt? }
export const changePlan = (tenantId, plan, interval, prorationDate) =>
  call("change-plan", { tenantId, plan, interval, prorationDate });

// → { immediate, endsAt }
export const cancelMembership = (tenantId) => call("cancel", { tenantId });

export const sendCancelFeedback = (tenantId, reason, comment) =>
  call("cancel-feedback", { tenantId, reason, comment });

export const resumeMembership = (tenantId) => call("resume", { tenantId });

// ── Wompi (sv studios) ──
// The routes above work for them too (lib/billing/providers/):
// startCheckout → { url, quote }: a renewal of the current plan, or (no
// plan yet) the plan + interval given. previewPlanChange and changePlan →
// { kind: "upgrade" | "scheduled" | "undo", difference, effectiveAt, renewal }.

// The query string Wompi sends the admin back with. → { outcome }
export const wompiConfirmReturn = (tenantId, params) => call("wompi/confirm", { tenantId, params });

// The studio's wompi_billing row (admins; RLS) or null.
export async function getWompiBilling(tenantId) {
  const { data, error } = await supabase
    .from("wompi_billing")
    .select("*")
    .eq("tenant_id", tenantId)
    .maybeSingle();
  if (error) {
    console.error("Error loading Wompi billing", error);
    return { data: null, error: OFFLINE };
  }
  return { data, error: null };
}

// Paid Wompi payments, newest first (admins; RLS).
export async function getWompiPayments(tenantId) {
  const { data, error } = await supabase
    .from("wompi_payment")
    .select("id, plan, billing_interval, amount, test_period_amount, paid_at, paid_through_after, dte_number")
    .eq("tenant_id", tenantId)
    .not("paid_at", "is", null)
    .order("paid_at", { ascending: false })
    .limit(24);
  if (error) {
    console.error("Error loading Wompi payments", error);
    return [];
  }
  return data;
}

// Banner state for any member: { state, paid_through, read_only_from,
// starter_from, cancel_at_period_end } or null (no Wompi billing).
export async function getStudioBillingNotice(tenantId) {
  const { data, error } = await supabase.rpc("studio_billing_notice", { p_tenant_id: tenantId });
  if (error) {
    console.error("Error loading billing notice", error);
    return null;
  }
  return data?.[0] ?? null;
}

// The studio's billing row (admins only, via RLS). Null before the first
// checkout or for staff.
export const getTenantBilling = async (tenantId) => {
  if (!tenantId) return null;
  try {
    const { data, error } = await supabase
      .from("tenant_billing")
      .select(
        "status, plan, billing_interval, current_period_end, cancel_at_period_end, scheduled_plan, scheduled_interval, scheduled_change_at, latest_invoice_url, payment_method_brand, payment_method_last4, stripe_subscription_id"
      )
      .eq("tenant_id", tenantId)
      .maybeSingle();
    if (error) throw error;
    return data;
  } catch (error) {
    console.error("Error retrieving billing", error);
    return null;
  }
};

// Who the invoices (DTE) for the studio's RitmoPass payments go to
// (admins; RLS). → { data: row or null, error }
export async function getBillingDetails(tenantId) {
  const { data, error } = await supabase.from("billing_details").select("*").eq("tenant_id", tenantId).maybeSingle();
  if (error) console.error("Error loading billing details", error);
  return { data, error };
}

export async function saveBillingDetails(tenantId, details) {
  const isCredito = details.document_type === "credito_fiscal";
  const text = (value) => value?.trim() || null;
  const { error } = await supabase.from("billing_details").upsert({
    tenant_id: tenantId,
    document_type: details.document_type,
    legal_name: text(details.legal_name),
    tax_id: text(details.tax_id),
    nrc: isCredito ? text(details.nrc) : null,
    activity: isCredito ? text(details.activity) : null,
    address: text(details.address),
    email: text(details.email),
    updated_at: new Date().toISOString(),
  });
  if (error) console.error("Error saving billing details", error);
  return !error;
}
