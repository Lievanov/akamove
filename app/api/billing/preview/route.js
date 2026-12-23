import { providerRoute } from "@/lib/billing/providers";

export const runtime = "nodejs";

// What switching to body.plan / body.interval would do, for the
// confirm dialog before change-plan.
export const POST = providerRoute("preview", "preview");
