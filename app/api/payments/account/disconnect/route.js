import supabaseAdmin from "@/lib/supabase/admin";
import { cancelOrder, OrderError } from "@/lib/payments/orders";
import { paymentsRoute } from "@/lib/payments/route";

export const runtime = "nodejs";

// Stops online payments: open links are cancelled. The keys are kept for
// 20 days, only to recognise a payment made in the meantime
// (reconcileOrders deletes them).
export const POST = paymentsRoute(
  "disconnect",
  async ({ tenant }) => {
    const { error } = await supabaseAdmin
      .from("payment_account")
      .update({ is_active: false, deactivated_at: new Date().toISOString() })
      .eq("tenant_id", tenant.id)
      .eq("is_active", true);
    if (error) throw error;

    const { data: open, error: openError } = await supabaseAdmin
      .from("student_order")
      .select("id")
      .eq("tenant_id", tenant.id)
      .eq("status", "open");
    if (openError) throw openError;
    for (const { id } of open) {
      try {
        await cancelOrder(tenant.id, id);
      } catch (cancelError) {
        // Paid a moment ago, or the provider is down: the nightly check gets it.
        if (!(cancelError instanceof OrderError)) console.error("[payments] couldn't cancel", id, cancelError);
      }
    }
    return { ok: true };
  },
  { roles: ["admin"] }
);
