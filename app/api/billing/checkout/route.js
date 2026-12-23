import { providerRoute } from "@/lib/billing/providers";

export const runtime = "nodejs";

// Pay for a plan: Stripe Checkout, or a Wompi payment link.
export const POST = providerRoute("checkout", "checkout");
