import { providerRoute } from "@/lib/billing/providers";

export const runtime = "nodejs";

// Undo a pending cancel (Stripe: or scheduled downgrade).
export const POST = providerRoute("resume", "resume");
