import supabaseAdmin from "@/lib/supabase/admin";
import { BillingError } from "@/lib/billing/route";
import { wompiState } from "@/lib/wompi/billing";
import { closeOpenLinks, wompiRoute } from "@/lib/wompi/route";

export const runtime = "nodejs";

// Cancel: the studio keeps its plan until paid_through, then moves to
// Starter (no grace, no read-only). → { immediate: false, endsAt }
export const POST = wompiRoute("wompi-cancel", async ({ tenant, wompi }) => {
  if (!["active", "grace"].includes(wompiState(wompi))) throw new BillingError(409, "noSubscription");
  const { error } = await supabaseAdmin
    .from("wompi_billing")
    .update({ cancel_at_period_end: true, scheduled_plan: null, scheduled_interval: null, updated_at: new Date().toISOString() })
    .eq("tenant_id", tenant.id);
  if (error) throw error;
  await closeOpenLinks(tenant.id);
  return { immediate: false, endsAt: wompi.paid_through };
});
