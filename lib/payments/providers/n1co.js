import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { isProduction } from "@/lib/env";
import { KeysRefused } from "./errors";

// N1co's CheckoutLink API (backlog 012).
// Docs: https://n1-docs.pages.dev/en/docs/checkoutlink-api/endpoints
//
// The studio copies its key from N1co's portal, and enters our webhook
// address there itself: unlike Wompi, a link can't carry one. Links can't
// be closed through the API either; they run out by themselves.

const LIVE_URL = "https://api-pay.n1co.shop/api";
const SANDBOX_URL = "https://api-pay-sandbox.n1co.shop/api";

// N1CO_API_URL: tests only, never in production.
const baseUrl = (account) =>
  (!isProduction() && process.env.N1CO_API_URL) ||
  (account.isTest ? SANDBOX_URL : LIVE_URL);

class N1coError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "N1coError";
    this.status = status;
  }
}

async function api(account, method, path, body) {
  const response = await fetch(`${baseUrl(account)}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${account.secret}`,
      Accept: "application/json",
      ...(body && { "Content-Type": "application/json" }),
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new N1coError(`${method} ${path} failed (${response.status}): ${text.slice(0, 300)}`, response.status);
  }
  return text ? JSON.parse(text) : null;
}

export const n1co = {
  maxAmount: null,

  // There's no "who am I": a code that doesn't exist answers 401 with a
  // wrong key and something else with a good one.
  async checkAccount(account) {
    try {
      await api(account, "GET", "/paymentlink/order/ritmopass-key-check");
    } catch (error) {
      if (!(error instanceof N1coError)) throw error;
      if ([401, 403].includes(error.status)) throw new KeysRefused();
      if (error.status >= 500) throw error;
    }
    return { name: null, isTest: account.isTest };
  },

  async createLink(account, { orderId, amount, title, description, returnUrl, expiresAt }) {
    const link = await api(account, "POST", "/paymentlink/checkout", {
      orderReference: orderId,
      orderName: title.slice(0, 255),
      orderDescription: description,
      amount,
      successUrl: returnUrl,
      cancelUrl: returnUrl,
      expirationMinutes: Math.max(1, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 60_000)),
    });
    return { id: link.orderCode, url: link.paymentLinkUrl };
  },

  async closeLink() {},

  verifyWebhook(account, raw, headers) {
    const given = Buffer.from(headers.get("x-h4b-hmac-sha256") ?? "", "base64");
    const expected = createHmac("sha256", account.webhookSecret).update(raw, "utf8").digest();
    return given.length === expected.length && timingSafeEqual(given, expected);
  },

  // N1co says to treat the webhook as a signal and confirm with the API,
  // so there's no `payment` here: the route asks findPayment, and only
  // takes PaymentId from the event, to tell two payments apart.
  readWebhook(event, headers) {
    if (event.type !== "SuccessPayment") return null;
    return {
      orderId: event.orderReference || event.metadata?.OrderReference,
      eventId: headers.get("x-h4b-event-id"),
      ref: event.metadata?.PaymentId ?? null,
    };
  },

  async findPayment(account, order) {
    const found = await api(account, "GET", `/paymentlink/order/${encodeURIComponent(order.link_id)}`);
    if (!["PAID", "FINALIZED"].includes(found?.orderStatus) || found.orderReference !== order.id) return null;
    return { transactionId: order.link_id, amount: Number(found.total), isTest: account.isTest };
  },
};
