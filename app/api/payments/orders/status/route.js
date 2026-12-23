import { NextResponse } from "next/server";
import supabaseAdmin from "@/lib/supabase/admin";
import { checkOrder, isUuid } from "@/lib/payments/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Public: what /pay/[orderId] shows the student after paying. The order's
// random id is the only key, so it says nothing about the student.
export async function GET(request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!isUuid(id)) return NextResponse.json({ error: "not_found" }, { status: 404 });
  let order;
  try {
    order = await checkOrder(id);
  } catch (error) {
    console.error("[payments] status check failed", error);
    ({ data: order } = await supabaseAdmin.from("student_order").select("*").eq("id", id).maybeSingle());
  }
  if (!order) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const { data: tenant } = await supabaseAdmin.from("tenant").select("name").eq("id", order.tenant_id).single();
  return NextResponse.json({
    status: order.status,
    studio: tenant?.name ?? "",
    title: order.title,
    amount: Number(order.amount),
    url: order.status === "open" ? order.link_url : null,
  });
}
