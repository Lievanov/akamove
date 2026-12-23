import supabaseAdmin from "@/lib/supabase/admin";
import { appUrl } from "@/lib/billing/route";
import { paymentsRoute } from "@/lib/payments/route";

export const runtime = "nodejs";

// The connected account, for Settings → Online payments. Never its keys.
// → { account: null | { provider, clientId, name, isTest, connectedAt, webhookUrl, hasWebhookSecret } }
export const POST = paymentsRoute(
  "account",
  async ({ tenant }) => {
    const { data, error } = await supabaseAdmin
      .from("payment_account")
      .select("id, provider, client_id, account_name, is_test, updated_at, webhook_secret_encrypted")
      .eq("tenant_id", tenant.id)
      .eq("is_active", true)
      .maybeSingle();
    if (error) throw error;
    return {
      account: data && {
        provider: data.provider,
        clientId: data.client_id,
        name: data.account_name,
        isTest: data.is_test,
        connectedAt: data.updated_at,
        hasWebhookSecret: !!data.webhook_secret_encrypted,
        // Only N1co needs it typed into its portal.
        webhookUrl: data.provider === "n1co" ? appUrl(`/api/payments/webhook/${data.id}`, "sv") : null,
      },
    };
  },
  { roles: ["admin"] }
);
