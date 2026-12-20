import { NextResponse } from "next/server";
import { wompiSecret } from "@/lib/wompi/client";
import { verifyWebhookSignature } from "@/lib/wompi/signature";
import { acceptsTestPayments, applyPayment } from "@/lib/wompi/apply";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Wompi calls this after a successful payment on one of our links
// (configuracion.urlWebhook). It's signed: `wompi_hash` = HMAC-SHA256 of
// the raw body with our API Secret. Answers 200 for anything that isn't
// worth retrying, 5xx so Wompi retries when we failed.
export async function POST(request) {
  const raw = await request.text();
  const hash = request.headers.get("wompi_hash") ?? request.headers.get("wompi-hash");
  if (!verifyWebhookSignature(raw, hash, wompiSecret())) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const result = event.ResultadoTransaccion ?? event.resultadoTransaccion;
  const link = event.EnlacePago ?? event.enlacePago ?? {};
  const reference = link.IdentificadorEnlaceComercio ?? link.identificadorEnlaceComercio;
  const transactionId = event.IdTransaccion ?? event.idTransaccion;
  const productive = event.EsProductiva ?? event.esProductiva;

  if (result !== "ExitosaAprobada") return NextResponse.json({ received: true, ignored: "not_approved" });
  if (productive === false && !acceptsTestPayments()) {
    return NextResponse.json({ received: true, ignored: "test_payment" });
  }

  try {
    const outcome = await applyPayment({
      reference,
      transactionId,
      amount: Number(event.Monto ?? event.monto),
    });
    return NextResponse.json({ received: true, outcome });
  } catch (error) {
    console.error("[wompi] webhook failed", error);
    return NextResponse.json({ error: "Couldn't record the payment" }, { status: 500 });
  }
}
