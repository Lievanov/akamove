import "server-only";
import supabaseAdmin from "@/lib/supabase/admin";
import { BILLING_INTERVALS, CANCEL_REASONS, isPaidPlan } from "@/lib/billing/catalog.mjs";
import { BillingError } from "@/lib/billing/route";
import {
  WOMPI_MAX_LINK_AMOUNT,
  overWompiLimit,
  renewalQuote,
  upgradeDifference,
  wompiChangeKind,
  wompiState,
} from "@/lib/wompi/billing";
import { closeOpenLinks, loadWompiBilling, paymentLinkFor } from "@/lib/wompi/links";

// sv studios: prepaid with Wompi payment links. See ./index.js for the
// interface. `wompi` is the studio's wompi_billing row, or null before
// its first payment.

// → { url, quote } of a Wompi payment link.
// A studio with Wompi billing renews what it's on (or its scheduled
// change), optionally picking the interval. One without (or past its
// read-only month) picks a plan and interval. The plan only changes once
// Wompi confirms the payment (webhook, or the return-page check).
async function checkout({ body, user, tenant, wompi }) {
  if (tenant.billing_exempt) throw new BillingError(409, "exempt");
  const interval = BILLING_INTERVALS.includes(body.interval) ? body.interval : undefined;

  let quote;
  if (!["none", "lapsed"].includes(wompiState(wompi))) {
    quote = renewalQuote(wompi, { interval });
  } else {
    if (!isPaidPlan(body.plan) || !interval) throw new BillingError(400, "pickPlan");
    quote = renewalQuote(null, { plan: body.plan, interval });
  }

  if (overWompiLimit(quote.amount)) {
    throw new BillingError(409, "overWompiLimit", { max: WOMPI_MAX_LINK_AMOUNT });
  }
  const { url } = await paymentLinkFor(tenant, user, quote);
  return { url, quote };
}

// Switch plan or interval. body: { plan, interval }.
// → { kind: "upgrade" | "scheduled" | "undo", difference, effectiveAt, renewal }
//   upgrade    the plan changes now; `difference` is added to the next
//              renewal ("test period")
//   scheduled  applies with the next renewal (effectiveAt = paid_through)
//   undo       clears a scheduled change
// dryRun (preview) only works it out, for the confirm dialog.
async function change({ body, tenant, wompi }, { dryRun = false } = {}) {
  const { plan, interval } = body;
  if (!isPaidPlan(plan) || !BILLING_INTERVALS.includes(interval)) throw new BillingError(400, "pickPlan");
  if (tenant.billing_exempt) throw new BillingError(409, "exempt");

  const state = wompiState(wompi);
  if (["none", "lapsed"].includes(state)) throw new BillingError(409, "noSubscription");
  if (state === "read_only") throw new BillingError(409, "payFirst");

  const kind = wompiChangeKind(wompi, plan, interval);
  const difference = kind === "upgrade" ? upgradeDifference(wompi, plan) : 0;

  const after =
    kind === "upgrade"
      ? {
          ...wompi,
          plan,
          scheduled_plan: null,
          scheduled_interval: interval !== wompi.billing_interval ? interval : null,
          test_period_amount: Number(wompi.test_period_amount) + difference,
        }
      : kind === "scheduled"
        ? {
            ...wompi,
            scheduled_plan: plan !== wompi.plan ? plan : null,
            scheduled_interval: interval !== wompi.billing_interval ? interval : null,
          }
        : { ...wompi, scheduled_plan: null, scheduled_interval: null };

  const result = { kind, difference, effectiveAt: kind === "upgrade" ? null : wompi.paid_through, renewal: renewalQuote(after) };
  // The next renewal must fit in one Wompi link.
  if (overWompiLimit(result.renewal.amount)) {
    throw new BillingError(409, "overWompiLimit", { max: WOMPI_MAX_LINK_AMOUNT });
  }
  if (dryRun) return result;

  if (kind === "upgrade") {
    const { error } = await supabaseAdmin.rpc("apply_wompi_upgrade", {
      p_tenant_id: tenant.id,
      p_plan: plan,
      p_difference: difference,
    });
    if (error) throw error;
  }
  const { error } = await supabaseAdmin
    .from("wompi_billing")
    .update({
      scheduled_plan: after.scheduled_plan,
      scheduled_interval: after.scheduled_interval,
      cancel_at_period_end: false,
      updated_at: new Date().toISOString(),
    })
    .eq("tenant_id", tenant.id);
  if (error) throw error;

  await closeOpenLinks(tenant.id);
  return result;
}

// Cancel: the studio keeps its plan until paid_through, then moves to
// Starter (no grace, no read-only). → { immediate: false, endsAt }
async function cancel({ tenant, wompi }) {
  if (!["active", "grace"].includes(wompiState(wompi))) throw new BillingError(409, "noSubscription");
  const { error } = await supabaseAdmin
    .from("wompi_billing")
    .update({ cancel_at_period_end: true, scheduled_plan: null, scheduled_interval: null, updated_at: new Date().toISOString() })
    .eq("tenant_id", tenant.id);
  if (error) throw error;
  await closeOpenLinks(tenant.id);
  return { immediate: false, endsAt: wompi.paid_through };
}

// Undo a cancel before paid_through.
async function resume({ tenant, wompi }) {
  if (!wompi?.cancel_at_period_end || wompiState(wompi) !== "active") {
    throw new BillingError(409, "notCancelled");
  }
  const { error } = await supabaseAdmin
    .from("wompi_billing")
    .update({ cancel_at_period_end: false, updated_at: new Date().toISOString() })
    .eq("tenant_id", tenant.id);
  if (error) throw error;
  return { resumed: true };
}

// The optional survey after cancelling.
async function cancelFeedback({ body, user, tenant, wompi }) {
  const reason = body.reason;
  const comment = typeof body.comment === "string" ? body.comment.trim().slice(0, 2000) : "";
  if (!CANCEL_REASONS.includes(reason)) throw new BillingError(400, "pickReason");
  if (!wompi?.cancel_at_period_end) throw new BillingError(409, "notCancelled");

  // One answer per cancellation (the cancel set updated_at).
  const { data: existing, error: existingError } = await supabaseAdmin
    .from("cancellation_feedback")
    .select("id")
    .eq("tenant_id", tenant.id)
    .gte("created_at", wompi.updated_at)
    .limit(1);
  if (existingError) throw existingError;
  if (existing.length) return { saved: true };

  const { error } = await supabaseAdmin.from("cancellation_feedback").insert({
    tenant_id: tenant.id,
    user_id: user.id,
    from_plan: wompi.plan,
    reason,
    comment: comment || null,
  });
  if (error) throw error;
  return { saved: true };
}

const withBilling = (action) => async (ctx) => action({ ...ctx, wompi: await loadWompiBilling(ctx.tenant.id) });

export const wompi = {
  checkout: withBilling(checkout),
  preview: withBilling((ctx) => change(ctx, { dryRun: true })),
  changePlan: withBilling((ctx) => change(ctx)),
  cancel: withBilling(cancel),
  resume: withBilling(resume),
  cancelFeedback: withBilling(cancelFeedback),
};
