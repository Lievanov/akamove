import { BILLING_INTERVALS, isPaidPlan } from "@/lib/billing/catalog.mjs";
import { BillingError } from "@/lib/billing/route";
import { WOMPI_MAX_LINK_AMOUNT, overWompiLimit, renewalQuote, wompiState } from "@/lib/wompi/billing";
import { paymentLinkFor, wompiRoute } from "@/lib/wompi/route";

export const runtime = "nodejs";

// → { url, quote } of a Wompi payment link.
// A studio with Wompi billing renews what it's on (or its scheduled
// change), optionally picking the interval. One without (or past its
// read-only month) picks a plan and interval. The plan only changes once
// Wompi confirms the payment (webhook, or the return-page check).
export const POST = wompiRoute("wompi-pay", async ({ body, user, tenant, wompi }) => {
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
});
