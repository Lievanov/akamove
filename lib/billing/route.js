import { NextResponse } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { requireTenantAdmin } from "./auth";

// Errors a billing route raises on purpose. `code` is a key in
// messages billingErrors.*; the response carries its text in the
// request's language (the domain's, see i18n/request.js).
export class BillingError extends Error {
  constructor(status, code, extra = {}) {
    super(code);
    this.status = status;
    this.extra = extra;
  }
}

// The text for a billingErrors.* key in the request's language.
export async function billingMessage(code) {
  const t = await getTranslations("billingErrors");
  return t(code);
}

// Turns anything thrown inside a billing route into a response with
// user-facing copy. Stripe's card error messages ("Your card has
// insufficient funds.") are written for customers, so in English those
// pass through; in other languages a translated generic one is sent.
export async function billingErrorResponse(error, label) {
  const json = async (code, status, extra = {}) =>
    NextResponse.json({ error: await billingMessage(code), ...extra }, { status });

  if (error instanceof BillingError) return json(error.message, error.status, error.extra);

  console.error(`[billing] ${label} failed`, error);

  if (error?.type === "StripeCardError") {
    if ((await getLocale()) === "en") {
      return NextResponse.json({ error: error.message }, { status: 402 });
    }
    return json("cardDeclined", 402);
  }
  if (error?.code === "customer_tax_location_invalid") {
    return json("taxAddress", 409, { action: "update_address" });
  }
  if (error?.code === "resource_missing") return json("changedMeantime", 409);
  if (["StripeConnectionError", "StripeAPIError", "StripeRateLimitError"].includes(error?.type)) {
    return json("unavailable", 503);
  }
  return json("generic", 500);
}

// Stripe-hosted pages (Checkout, the billing portal) in the page's
// language: Stripe takes "en" / "es" as is.
export const stripeLocale = () => getLocale();

// Which billing provider each market's studios pay RitmoPass through.
export const PROVIDER_BY_MARKET = { us: "stripe", sv: "wompi" };

// Wraps a billing route: reads the JSON body, checks the caller is an
// admin of body.tenantId, and maps errors. The handler gets
// { body, user, tenant, billing } and returns a plain object (sent as
// 200 JSON) or a NextResponse.
//
// `provider` ("stripe" by default, "wompi", or null for routes that work
// for both) refuses studios of the other market, so an sv studio can't
// start a Stripe checkout and the other way round.
export function billingRoute(label, handler, { provider = "stripe" } = {}) {
  return async function POST(request) {
    try {
      const body = await request.json().catch(() => ({}));
      const ctx = await requireTenantAdmin(request, body.tenantId);
      if (ctx.error) return ctx.error;
      const studioProvider = PROVIDER_BY_MARKET[ctx.tenant.market] ?? "stripe";
      if (provider && provider !== studioProvider) {
        throw new BillingError(409, studioProvider === "wompi" ? "useWompi" : "useStripe");
      }
      const result = await handler({ body, ...ctx });
      return result instanceof NextResponse ? result : NextResponse.json(result);
    } catch (error) {
      return billingErrorResponse(error, label);
    }
  };
}

// Our address for a studio of `market`. sv studios use APP_URL_SV when the
// .sv domain is set up, everyone else NEXT_PUBLIC_APP_URL.
export const appUrl = (path, market = "us") => {
  const base = (market === "sv" && process.env.APP_URL_SV) || process.env.NEXT_PUBLIC_APP_URL;
  return `${base.replace(/\/$/, "")}${path}`;
};
