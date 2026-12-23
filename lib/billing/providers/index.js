import "server-only";
import { PROVIDER_BY_MARKET, billingRoute } from "@/lib/billing/route";
import { stripe } from "./stripe";
import { wompi } from "./wompi";

// How a studio pays RitmoPass, by its country. Both providers take the
// billingRoute context ({ body, user, tenant, billing }) and answer the
// same calls:
//   checkout        → { url } of a page to pay on (Wompi: renewals too)
//   preview         → what a plan change would cost and when it applies
//   changePlan, cancel, resume, cancelFeedback
// The amounts inside differ: Stripe charges a card, Wompi is prepaid.
// Each sets the plan through set_studio_plan() (migration 030).
const PROVIDERS = { stripe, wompi };

export const providerRoute = (label, action) =>
  billingRoute(label, (ctx) => PROVIDERS[PROVIDER_BY_MARKET[ctx.tenant.market] ?? "stripe"][action](ctx), {
    provider: null,
  });
