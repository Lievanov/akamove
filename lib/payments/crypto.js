import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// Studios' payment keys are encrypted here, in the app, before they reach
// the database: a leaked backup or a table read alone gives nothing.
// Encrypting in the app rather than in Supabase Vault means nothing has
// to change when Supabase goes (backlog 009): only where
// PAYMENT_KEYS_SECRET comes from.
//
// PAYMENT_KEYS_SECRET: 32 random bytes in base64 (`openssl rand -base64 32`).
// Losing it means every studio has to enter its keys again.
//
// Format: v1.<iv>.<tag>.<ciphertext>, base64url. `context` (the account's
// studio) is authenticated, so a value copied to another studio's row
// doesn't decrypt.

function key() {
  const value = Buffer.from(process.env.PAYMENT_KEYS_SECRET ?? "", "base64");
  if (value.length !== 32) throw new Error("PAYMENT_KEYS_SECRET must be 32 bytes in base64");
  return value;
}

export function encryptSecret(text, context) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(context, "utf8"));
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return ["v1", ...[iv, cipher.getAuthTag(), data].map((part) => part.toString("base64url"))].join(".");
}

export function decryptSecret(value, context) {
  const [version, iv, tag, data] = String(value).split(".");
  if (version !== "v1") throw new Error("Unknown encrypted value");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  decipher.setAAD(Buffer.from(context, "utf8"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}
