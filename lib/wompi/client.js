import "server-only";

// Server-only client for RitmoPass's own Wompi El Salvador account (the one
// studios pay their membership into). Credentials come from env (either
// name works):
//   WOMPI_APP_ID / WOMPI_CLIENT_ID          the business "App ID" (panel.wompi.sv)
//   WOMPI_API_SECRET / WOMPI_CLIENT_SECRET  its "API Secret": also the key for
//                                           webhook and redirect signatures
// Docs: https://docs.wompi.sv (auth: OAuth client credentials, 1h tokens).
//
// WOMPI_FAKE=1 (tests only, never in production) answers without calling
// Wompi: links point nowhere and every "fake-" transaction is approved.

const API_URL = () => (process.env.WOMPI_API_URL || "https://api.wompi.sv").replace(/\/$/, "");
const TOKEN_URL = () => process.env.WOMPI_TOKEN_URL || "https://id.wompi.sv/connect/token";

export const isFakeWompi = () =>
  process.env.WOMPI_FAKE === "1" && process.env.VERCEL_ENV !== "production";

export function wompiSecret() {
  const secret = process.env.WOMPI_CLIENT_SECRET || process.env.WOMPI_API_SECRET;
  if (!secret) throw new Error("WOMPI_API_SECRET is not set");
  return secret;
}

export class WompiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "WompiError";
    this.status = status;
  }
}

let cachedToken = null; // { value, expiresAt }

async function accessToken() {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;
  const clientId = process.env.WOMPI_CLIENT_ID || process.env.WOMPI_APP_ID;
  if (!clientId) throw new Error("WOMPI_APP_ID is not set");

  const response = await fetch(TOKEN_URL(), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      audience: "wompi_api",
      client_id: clientId,
      client_secret: wompiSecret(),
    }),
  });
  if (!response.ok) throw new WompiError(`token request failed (${response.status})`, response.status);
  const json = await response.json();
  cachedToken = { value: json.access_token, expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000 };
  return cachedToken.value;
}

async function api(method, path, body) {
  const response = await fetch(`${API_URL()}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${await accessToken()}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  if (!response.ok) {
    throw new WompiError(`${method} ${path} failed (${response.status}): ${text.slice(0, 300)}`, response.status);
  }
  return text ? JSON.parse(text) : null;
}

// A one-payment link for `amount` US dollars. `reference` (our
// wompi_payment id) comes back in the webhook and the redirect.
// → { id, url }
export async function createPaymentLink({ reference, amount, productName, description, redirectUrl, webhookUrl }) {
  if (isFakeWompi()) {
    return { id: `fake-link-${reference}`, url: `https://lk.wompi.sv/fake-${reference}` };
  }
  const link = await api("POST", "/EnlacePago", {
    identificadorEnlaceComercio: reference,
    monto: amount,
    nombreProducto: productName,
    infoProducto: description ? { descripcionProducto: description } : undefined,
    formaPago: {
      permitirTarjetaCreditoDebido: true,
      permitirPagoConPuntoAgricola: false,
      permitirPagoEnCuotasAgricola: false,
      permitirPagoEnBitcoin: false,
      permitePagoQuickPay: false,
    },
    configuracion: {
      urlRedirect: redirectUrl,
      urlWebhook: webhookUrl,
      notificarTransaccionCliente: true,
      esMontoEditable: false,
      esCantidadEditable: false,
      cantidadPorDefecto: 1,
    },
    limitesDeUso: { cantidadMaximaPagosExitosos: 1, cantidadMaximaPagosFallidos: 10 },
  });
  return { id: String(link.idEnlace), url: link.urlEnlace };
}

// Stops a link from taking payments (e.g. the plan changed). Best effort.
export async function disablePaymentLink(linkId) {
  if (!linkId || isFakeWompi()) return;
  try {
    await api("PUT", `/EnlacePago/${encodeURIComponent(linkId)}/desactivar`);
  } catch (error) {
    console.error("[wompi] couldn't disable link", linkId, error);
  }
}

// → { approved, real, amount, reference } for a transaction id.
export async function getTransaction(transactionId) {
  if (isFakeWompi()) {
    return { approved: transactionId.startsWith("fake-"), real: false, amount: null, reference: null };
  }
  const tx = await api("GET", `/TransaccionCompra/${encodeURIComponent(transactionId)}`);
  const pick = (...keys) => keys.map((key) => tx?.[key]).find((value) => value !== undefined);
  return {
    approved: pick("esAprobada", "EsAprobada") === true,
    real: pick("esReal", "EsReal") === true,
    amount: Number(pick("monto", "Monto")) || null,
    reference:
      tx?.enlacePago?.identificadorEnlaceComercio ?? tx?.EnlacePago?.IdentificadorEnlaceComercio ?? null,
  };
}
