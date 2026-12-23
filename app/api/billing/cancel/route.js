import { providerRoute } from "@/lib/billing/providers";

export const runtime = "nodejs";

// Cancel the membership: Starter at the end of the paid period. Takes
// effect before the (optional) survey, which posts to cancel-feedback/.
export const POST = providerRoute("cancel", "cancel");
