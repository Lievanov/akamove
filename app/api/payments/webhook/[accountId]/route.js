import { NextResponse } from "next/server";
import supabaseAdmin from "@/lib/supabase/admin";
import { accountById } from "@/lib/payments/accounts";
import { isUuid, settleWebhook } from "@/lib/payments/orders";
import { providerFor } from "@/lib/payments/providers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Wompi or N1co → us, for one studio's account. Signed with that
// account's own secret, so one studio can't confirm another's orders.
// 200 for anything that isn't worth retrying, 5xx when we failed.
export async function POST(request, { params }) {
  const { accountId } = await params;
  const raw = await request.text();
  const account = isUuid(accountId) ? await accountById(accountId) : null;
  const provider = account && providerFor(account.provider);
  // N1co: its secret is added after the address, so it may not be there yet.
  const canVerify = account && (account.provider !== "n1co" || account.webhookSecret);
  if (!canVerify || !provider.verifyWebhook(account, raw, request.headers)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const notice = provider.readWebhook(event, request.headers);
  if (!notice) return NextResponse.json({ received: true, ignored: "not_a_payment" });

  // The event id isn't trusted to be unique across accounts.
  const eventKey = notice.eventId && { provider: account.provider, event_id: `${account.id}:${notice.eventId}` };
  try {
    if (eventKey) {
      const { data: seen, error } = await supabaseAdmin
        .from("payment_event")
        .select("processed_at")
        .match(eventKey)
        .maybeSingle();
      if (error) throw error;
      if (seen?.processed_at) return NextResponse.json({ received: true, outcome: "duplicate" });
    }
    const outcome = await settleWebhook(account, notice);
    if (eventKey) {
      const { error } = await supabaseAdmin
        .from("payment_event")
        .upsert({ ...eventKey, type: event.type, processed_at: new Date().toISOString() });
      if (error) throw error;
    }
    return NextResponse.json({ received: true, outcome });
  } catch (error) {
    console.error(`[payments] ${account.provider} webhook failed`, error);
    return NextResponse.json({ error: "Couldn't record the payment" }, { status: 500 });
  }
}
