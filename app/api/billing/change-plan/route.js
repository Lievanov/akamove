import { providerRoute } from "@/lib/billing/providers";

export const runtime = "nodejs";

// Switch to body.plan / body.interval. Upgrades apply now; the rest at
// the end of the paid period. Moving to Starter is cancel/, not this.
export const POST = providerRoute("change-plan", "changePlan");
