import { createHmac, timingSafeEqual } from "node:crypto";

// Wompi signs with HMAC-SHA256 keyed by the API Secret, hex encoded.
const hmac = (secret, text) => createHmac("sha256", secret).update(text, "utf8").digest("hex");

const sameHex = (expected, given) => {
  if (typeof given !== "string") return false;
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(given.trim().toLowerCase(), "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
};

// Webhook: the `wompi_hash` header is the HMAC of the raw body, exactly
// as received.
export const verifyWebhookSignature = (rawBody, hash, secret) => sameHex(hmac(secret, rawBody), hash);

export const signWebhookBody = (rawBody, secret) => hmac(secret, rawBody);

// Redirect after paying a link: `hash` is the HMAC of
// identificadorEnlaceComercio + idTransaccion + idEnlace + monto.
const redirectText = (p) =>
  `${p.identificadorEnlaceComercio ?? ""}${p.idTransaccion ?? ""}${p.idEnlace ?? ""}${p.monto ?? ""}`;

export const verifyRedirectSignature = (params, secret) => sameHex(hmac(secret, redirectText(params)), params.hash);

export const signRedirectParams = (params, secret) => hmac(secret, redirectText(params));
