import supabaseAdmin from "@/lib/supabase/admin";
import { BillingError } from "@/lib/billing/route";
import { getTransaction, wompiSecret } from "@/lib/wompi/client";
import { verifyRedirectSignature } from "@/lib/wompi/signature";
import { acceptsTestPayments, applyPayment } from "@/lib/wompi/apply";
import { wompiRoute } from "@/lib/wompi/route";

export const runtime = "nodejs";

// The Membership page calls this with the query string Wompi adds when
// it sends the admin back. The webhook is the main signal; this covers a
// late or lost one. The redirect's hash is checked, then the transaction
// is confirmed with Wompi itself before anything is applied.
// → { outcome: "applied" | "duplicate" | "pending" | ... }
export const POST = wompiRoute("wompi-confirm", async ({ body, tenant }) => {
  const params = body.params ?? {};
  if (!verifyRedirectSignature(params, wompiSecret())) throw new BillingError(400, "invalidReturn");

  const { data: payment, error } = await supabaseAdmin
    .from("wompi_payment")
    .select("id, tenant_id, paid_at")
    .eq("id", params.identificadorEnlaceComercio)
    .maybeSingle();
  if (error) throw error;
  if (!payment || payment.tenant_id !== tenant.id) throw new BillingError(400, "invalidReturn");
  if (payment.paid_at) return { outcome: "duplicate" };

  const tx = await getTransaction(params.idTransaccion);
  if (!tx.approved || (!tx.real && !acceptsTestPayments())) return { outcome: "pending" };

  const outcome = await applyPayment({
    reference: payment.id,
    transactionId: params.idTransaccion,
    amount: tx.amount ?? Number(params.monto),
  });
  return { outcome };
});
