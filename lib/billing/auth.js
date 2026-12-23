import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import supabaseAdmin from "@/lib/supabase/admin";

// `code`: a billingErrors.* key, sent in the request's language.
const fail = async (status, code) => {
  const t = await getTranslations("billingErrors");
  return { error: NextResponse.json({ error: t(code) }, { status }) };
};

// Every billing route starts here. The browser sends the user's Supabase
// access token as a Bearer token (same as app/api/account/delete); this
// confirms the token, then that the user is an admin of `tenantId`, and
// loads the studio and its billing row with the service role.
//
// Returns { user, tenant, billing } — billing is null before the first
// checkout — or { error } holding the response to send back as-is:
//   const ctx = await requireTenantAdmin(request, tenantId);
//   if (ctx.error) return ctx.error;
export const requireTenantAdmin = (request, tenantId) => requireTenantRole(request, tenantId, ["admin"]);

// The same, for any of `roles` (front-desk routes take staff too).
export async function requireTenantRole(request, tenantId, roles) {
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return fail(401, "notLoggedIn");

  const {
    data: { user },
    error: userError,
  } = await supabaseAdmin.auth.getUser(token);
  if (userError || !user) return fail(401, "sessionExpired");

  if (!tenantId) return fail(400, "missingStudio");

  const { data: membership, error: membershipError } = await supabaseAdmin
    .from("user_tenant")
    .select("role")
    .eq("user_id", user.id)
    .eq("tenant_id", tenantId)
    .maybeSingle();
  if (membershipError) throw membershipError;
  if (!roles.includes(membership?.role)) return fail(403, membership ? "adminsOnly" : "notMember");

  const [{ data: tenant, error: tenantError }, { data: billing, error: billingError }] =
    await Promise.all([
      supabaseAdmin
        .from("tenant")
        .select("id, name, plan, market, billing_exempt, trial_status, trial_ends_at")
        .eq("id", tenantId)
        .single(),
      supabaseAdmin.from("tenant_billing").select("*").eq("tenant_id", tenantId).maybeSingle(),
    ]);
  if (tenantError) throw tenantError;
  if (billingError) throw billingError;

  return { user, tenant, role: membership.role, billing: billing ?? null };
}
