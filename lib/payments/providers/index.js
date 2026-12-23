import "server-only";
import { n1co } from "./n1co";
import { wompi } from "./wompi";

// What a studio's payment provider can do. Everything else (orders,
// webhooks, the nightly check, later the student website and the WhatsApp
// assistant) goes through this and never through Wompi or N1co directly.
//
// `account`: { id, clientId, secret, webhookSecret, isTest }, decrypted.
//
//   checkAccount(account)       → { name, isTest }; throws KeysRefused
//   createLink(account, {...})  → { id, url }
//   closeLink(account, linkId)  best effort; N1co has no way to do it
//   verifyWebhook(account, raw, headers) → boolean
//   readWebhook(event, headers) → { orderId, eventId, payment? } or null
//                                 when it isn't a successful payment
//   findPayment(account, order) → payment or null. Asks the provider.
//
// payment: { transactionId, amount, isTest, ref? }
const PROVIDERS = { wompi, n1co };

export const PROVIDER_IDS = Object.keys(PROVIDERS);

export const providerFor = (id) => PROVIDERS[id];

export { KeysRefused } from "./errors";
