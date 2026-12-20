import supabaseAdmin from "@/lib/supabase/admin";
import { BILLING_INTERVALS, isPaidPlan } from "@/lib/billing/catalog.mjs";
import { BillingError } from "@/lib/billing/route";
import {
  WOMPI_MAX_LINK_AMOUNT,
  overWompiLimit,
  renewalQuote,
  upgradeDifference,
  wompiChangeKind,
  wompiState,
} from "@/lib/wompi/billing";
import { closeOpenLinks, wompiRoute } from "@/lib/wompi/route";

export const runtime = "nodejs";

// Switch plan or interval. body: { plan, interval, dryRun }.
// → { kind: "upgrade" | "scheduled" | "undo", difference, effectiveAt, renewal }
//   upgrade    the plan changes now; `difference` is added to the next
//              renewal ("test period")
//   scheduled  applies with the next renewal (effectiveAt = paid_through)
//   undo       clears a scheduled change
// dryRun only works it out, for the confirm dialog.
export const POST = wompiRoute("wompi-change", async ({ body, tenant, wompi }) => {
  const { plan, interval, dryRun } = body;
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
});
