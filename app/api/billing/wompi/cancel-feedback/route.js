import supabaseAdmin from "@/lib/supabase/admin";
import { BillingError } from "@/lib/billing/route";
import { wompiRoute } from "@/lib/wompi/route";

export const runtime = "nodejs";

// Same as cancel-feedback/ (one of these reasons), for Wompi studios.
const REASONS = [
  "too_expensive",
  "missing_features",
  "unused",
  "switched_service",
  "too_complex",
  "low_quality",
  "customer_service",
  "other",
];

export const POST = wompiRoute("wompi-cancel-feedback", async ({ body, user, tenant, wompi }) => {
  const reason = body.reason;
  const comment = typeof body.comment === "string" ? body.comment.trim().slice(0, 2000) : "";
  if (!REASONS.includes(reason)) throw new BillingError(400, "pickReason");
  if (!wompi?.cancel_at_period_end) throw new BillingError(409, "notCancelled");

  // One answer per cancellation (the cancel set updated_at).
  const { data: existing, error: existingError } = await supabaseAdmin
    .from("cancellation_feedback")
    .select("id")
    .eq("tenant_id", tenant.id)
    .gte("created_at", wompi.updated_at)
    .limit(1);
  if (existingError) throw existingError;
  if (existing.length) return { saved: true };

  const { error } = await supabaseAdmin.from("cancellation_feedback").insert({
    tenant_id: tenant.id,
    user_id: user.id,
    from_plan: wompi.plan,
    reason,
    comment: comment || null,
  });
  if (error) throw error;
  return { saved: true };
});
