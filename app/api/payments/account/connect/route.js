import supabaseAdmin from "@/lib/supabase/admin";
import { encryptSecret } from "@/lib/payments/crypto";
import { OrderError } from "@/lib/payments/orders";
import { KeysRefused, PROVIDER_IDS, providerFor } from "@/lib/payments/providers";
import { paymentsRoute } from "@/lib/payments/route";
import { acceptsTestPayments } from "@/lib/wompi/apply";

export const runtime = "nodejs";

const clean = (value) => (typeof value === "string" ? value.trim().slice(0, 500) : "");

// Connects a studio's own Wompi or N1co account, or updates its keys.
// body: { provider, clientId (Wompi), secret, webhookSecret (N1co), isTest (N1co) }
//
// N1co has two steps: our webhook address has the account's id in it, so
// it's saved with the key first, and the webhook secret N1co then shows
// is added with a second save (secret empty = keep the one we have).
export const POST = paymentsRoute(
  "connect",
  async ({ body, user, tenant }) => {
    const provider = body.provider;
    if (!PROVIDER_IDS.includes(provider)) throw new OrderError(400, "pickProvider");
    const isWompi = provider === "wompi";
    const clientId = isWompi ? clean(body.clientId) : null;
    const secret = clean(body.secret);
    const webhookSecret = isWompi ? "" : clean(body.webhookSecret);

    const { data: current, error: currentError } = await supabaseAdmin
      .from("payment_account")
      .select("*")
      .eq("tenant_id", tenant.id)
      .eq("is_active", true)
      .maybeSingle();
    if (currentError) throw currentError;
    // The same account keeps its row (and N1co's webhook address). A
    // different one, N1co's sandbox included, gets its own, so payments
    // still on their way to the old one are recognised.
    const sameMode = isWompi || !secret || current?.is_test === (body.isTest === true);
    const same = current?.provider === provider && current.client_id === clientId && sameMode ? current : null;

    if (isWompi && !clientId) throw new OrderError(400, "missingKeys");
    if (!secret && !(same && !isWompi)) throw new OrderError(400, "missingKeys");

    const values = { updated_at: new Date().toISOString(), connected_by: user.id };
    if (secret) {
      let checked;
      try {
        checked = await providerFor(provider).checkAccount({ clientId, secret, isTest: body.isTest === true });
      } catch (error) {
        if (error instanceof KeysRefused) throw new OrderError(400, "keysRefused");
        console.error("[payments] couldn't check keys", error);
        throw new OrderError(502, "providerFailed");
      }
      if (checked.isTest && !acceptsTestPayments()) throw new OrderError(400, "testAccount");
      Object.assign(values, {
        secret_encrypted: encryptSecret(secret, tenant.id),
        account_name: checked.name,
        is_test: checked.isTest,
      });
    }
    if (webhookSecret) values.webhook_secret_encrypted = encryptSecret(webhookSecret, tenant.id);

    if (same) {
      const { error } = await supabaseAdmin.from("payment_account").update(values).eq("id", same.id);
      if (error) throw error;
      return { ok: true };
    }
    if (current) await deactivate(tenant.id);
    const { error } = await supabaseAdmin
      .from("payment_account")
      .insert({ tenant_id: tenant.id, provider, client_id: clientId, ...values });
    if (error) throw error;
    return { ok: true };
  },
  { roles: ["admin"] }
);

async function deactivate(tenantId) {
  const { error } = await supabaseAdmin
    .from("payment_account")
    .update({ is_active: false, deactivated_at: new Date().toISOString() })
    .eq("tenant_id", tenantId)
    .eq("is_active", true);
  if (error) throw error;
}
