import "server-only";
import { WOMPI_MAX_LINK_AMOUNT } from "@/lib/wompi/billing";
import {
  WompiError,
  createPaymentLink,
  disablePaymentLink,
  getBusiness,
  getLinkPayment,
} from "@/lib/wompi/client";
import { verifyWebhookSignature } from "@/lib/wompi/signature";
import { KeysRefused } from "./errors";

export const wompi = {
  maxAmount: WOMPI_MAX_LINK_AMOUNT,

  async checkAccount(account) {
    try {
      return await getBusiness(account);
    } catch (error) {
      if (error instanceof WompiError && [400, 401, 403].includes(error.status)) throw new KeysRefused();
      throw error;
    }
  },

  createLink: (account, { orderId, amount, title, description, returnUrl, webhookUrl, expiresAt }) =>
    createPaymentLink(
      { reference: orderId, amount, productName: title, description, redirectUrl: returnUrl, webhookUrl, expiresAt },
      account
    ),

  closeLink: (account, linkId) => disablePaymentLink(linkId, account),

  verifyWebhook: (account, raw, headers) =>
    verifyWebhookSignature(raw, headers.get("wompi_hash") ?? headers.get("wompi-hash"), account.secret),

  readWebhook(event) {
    if ((event.ResultadoTransaccion ?? event.resultadoTransaccion) !== "ExitosaAprobada") return null;
    const link = event.EnlacePago ?? event.enlacePago ?? {};
    return {
      orderId: link.IdentificadorEnlaceComercio ?? link.identificadorEnlaceComercio,
      payment: {
        transactionId: String(event.IdTransaccion ?? event.idTransaccion),
        amount: Number(event.Monto ?? event.monto),
        isTest: (event.EsProductiva ?? event.esProductiva) === false,
      },
    };
  },

  async findPayment(account, order) {
    const found = await getLinkPayment(order.link_id, account);
    return found && { transactionId: found.transactionId, amount: found.amount, isTest: !found.real };
  },
};
