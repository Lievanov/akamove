import supabaseAdmin from "@/lib/supabase/admin";
import { OrderError, checkOrder, isUuid } from "@/lib/payments/orders";
import { paymentsRoute } from "@/lib/payments/route";

export const runtime = "nodejs";

// "Check now" on a link: asks the provider instead of waiting for it.
export const POST = paymentsRoute("check-order", async ({ body, tenant }) => {
  if (!isUuid(body.orderId)) throw new OrderError(404, "orderNotFound");
  const { data, error } = await supabaseAdmin
    .from("student_order")
    .select("id")
    .eq("id", body.orderId)
    .eq("tenant_id", tenant.id)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new OrderError(404, "orderNotFound");
  const order = await checkOrder(data.id);
  return { status: order.status };
});
