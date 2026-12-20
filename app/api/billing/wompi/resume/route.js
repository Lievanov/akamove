import supabaseAdmin from "@/lib/supabase/admin";
import { BillingError } from "@/lib/billing/route";
import { wompiState } from "@/lib/wompi/billing";
import { wompiRoute } from "@/lib/wompi/route";

export const runtime = "nodejs";

// Undo a cancel before paid_through.
export const POST = wompiRoute("wompi-resume", async ({ tenant, wompi }) => {
  if (!wompi?.cancel_at_period_end || wompiState(wompi) !== "active") {
    throw new BillingError(409, "notCancelled");
  }
  const { error } = await supabaseAdmin
    .from("wompi_billing")
    .update({ cancel_at_period_end: false, updated_at: new Date().toISOString() })
    .eq("tenant_id", tenant.id);
  if (error) throw error;
  return { resumed: true };
});
