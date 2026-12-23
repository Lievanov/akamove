import "server-only";
import supabaseAdmin from "@/lib/supabase/admin";
import { decryptSecret } from "./crypto";

const open = (row) =>
  row?.secret_encrypted
    ? {
        id: row.id,
        tenantId: row.tenant_id,
        provider: row.provider,
        clientId: row.client_id,
        isTest: row.is_test,
        isActive: row.is_active,
        secret: decryptSecret(row.secret_encrypted, row.tenant_id),
        webhookSecret: row.webhook_secret_encrypted && decryptSecret(row.webhook_secret_encrypted, row.tenant_id),
      }
    : null;

async function find(column, value, activeOnly) {
  let query = supabaseAdmin.from("payment_account").select("*").eq(column, value);
  if (activeOnly) query = query.eq("is_active", true);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return open(data);
}

// A studio's account with its keys decrypted, or null. Server only: never
// send the result to a client.
export const activeAccount = (tenantId) => find("tenant_id", tenantId, true);

export const accountById = (id) => find("id", id, false);
