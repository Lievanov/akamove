import "server-only";
import supabaseAdmin from "@/lib/supabase/admin";
import { isProduction } from "@/lib/env";
import { sendStudioReceipt } from "@/lib/email/messages";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Test-mode payments (a Wompi business in "desarrollo") count everywhere
// but production, unless WOMPI_ALLOW_TEST=1.
export const acceptsTestPayments = () =>
  !isProduction() || process.env.WOMPI_ALLOW_TEST === "1";

// Records a confirmed payment. → "applied" | "duplicate" | "not_ours" |
// "rejected" (amount short, or a second payment on a used link: logged
// for a person to look at, never retried).
export async function applyPayment({ reference, transactionId, amount }) {
  if (!UUID.test(reference ?? "") || !transactionId) return "not_ours";
  const { error } = await supabaseAdmin.rpc("apply_wompi_payment", {
    p_payment_id: reference,
    p_transaction_id: String(transactionId),
    p_amount: amount,
  });
  if (!error) {
    await sendStudioReceipt(reference); // once per payment (email_log)
    return "applied";
  }
  if (error.message === "payment_not_found") return "not_ours";
  if (["amount_mismatch", "payment_already_applied", "billing_exempt"].includes(error.message)) {
    console.error("[wompi] payment needs a look", { reference, transactionId, amount, error: error.message });
    return "rejected";
  }
  throw error;
}
