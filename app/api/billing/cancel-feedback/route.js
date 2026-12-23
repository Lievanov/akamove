import { providerRoute } from "@/lib/billing/providers";

export const runtime = "nodejs";

// The optional survey after cancelling.
export const POST = providerRoute("cancel-feedback", "cancelFeedback");
