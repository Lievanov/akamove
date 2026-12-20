import "server-only";
import { getTranslations } from "next-intl/server";
import supabaseAdmin from "@/lib/supabase/admin";
import { appUrl, billingRoute } from "@/lib/billing/route";
import { createPaymentLink, disablePaymentLink } from "./client";
import { LINK_TTL_MS } from "./billing";

// billingRoute for sv studios: also loads their wompi_billing row
// (null before the first payment) as `wompi`.
export function wompiRoute(label, handler) {
  return billingRoute(
    label,
    async (ctx) => {
      const { data: wompi, error } = await supabaseAdmin
        .from("wompi_billing")
        .select("*")
        .eq("tenant_id", ctx.tenant.id)
        .maybeSingle();
      if (error) throw error;
      return handler({ ...ctx, wompi: wompi ?? null });
    },
    { provider: "wompi" }
  );
}

// Unpaid links the studio still has open. After a plan change they'd pay
// for the wrong thing, so they're closed (here and in Wompi).
export async function closeOpenLinks(tenantId) {
  const { data, error } = await supabaseAdmin
    .from("wompi_payment")
    .update({ expires_at: new Date().toISOString() })
    .eq("tenant_id", tenantId)
    .is("paid_at", null)
    .gt("expires_at", new Date().toISOString())
    .select("link_id");
  if (error) throw error;
  await Promise.all(data.map((row) => disablePaymentLink(row.link_id)));
}

// A payment link for `quote` (renewalQuote): reuses the open one for the
// same thing, otherwise records a wompi_payment and asks Wompi for a link.
export async function paymentLinkFor(tenant, user, quote) {
  const now = new Date();
  const { data: open, error: openError } = await supabaseAdmin
    .from("wompi_payment")
    .select("id, link_url, plan, billing_interval, amount")
    .eq("tenant_id", tenant.id)
    .is("paid_at", null)
    .gt("expires_at", now.toISOString())
    .order("created_at", { ascending: false });
  if (openError) throw openError;

  const same = open.find(
    (row) =>
      row.link_url &&
      row.plan === quote.plan &&
      row.billing_interval === quote.interval &&
      Number(row.amount) === quote.amount
  );
  if (same) return { url: same.link_url, paymentId: same.id };
  if (open.length) await closeOpenLinks(tenant.id);

  const { data: payment, error } = await supabaseAdmin
    .from("wompi_payment")
    .insert({
      tenant_id: tenant.id,
      plan: quote.plan,
      billing_interval: quote.interval,
      plan_amount: quote.planAmount,
      test_period_amount: quote.testPeriodAmount,
      amount: quote.amount,
      created_by: user.id,
      expires_at: new Date(now.getTime() + LINK_TTL_MS).toISOString(),
    })
    .select("id")
    .single();
  if (error) throw error;

  const t = await getTranslations("wompi");
  const planName = quote.plan === "pro studio" ? "Pro Studio" : "Studio";
  try {
    const link = await createPaymentLink({
      reference: payment.id,
      amount: quote.amount,
      productName: t("productName", { plan: planName, interval: quote.interval }),
      description: t("productDescription", { studio: tenant.name }),
      // Wompi adds its own query string, so this has none.
      redirectUrl: appUrl("/dashboard/settings/membership"),
      webhookUrl: appUrl("/api/billing/wompi/webhook"),
    });
    const { error: saveError } = await supabaseAdmin
      .from("wompi_payment")
      .update({ link_id: link.id, link_url: link.url })
      .eq("id", payment.id);
    if (saveError) throw saveError;
    return { url: link.url, paymentId: payment.id };
  } catch (linkError) {
    await supabaseAdmin.from("wompi_payment").delete().eq("id", payment.id);
    throw linkError;
  }
}
