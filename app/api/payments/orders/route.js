import { createOrder } from "@/lib/payments/orders";
import { paymentsRoute } from "@/lib/payments/route";

export const runtime = "nodejs";

// Staff make a payment link for a student.
// body: { studentId, item: { kind: "classes", periodId, classIds }
//                         | { kind: "punch_pass", passTypeId }
//                         | { kind: "event", eventId }
//                         | { kind: "membership", membershipTypeId, interval } }
export const POST = paymentsRoute("create-order", async ({ body, user, tenant }) => {
  const order = await createOrder({
    tenant,
    studentId: body.studentId,
    item: body.item ?? {},
    createdBy: user.id,
  });
  return { id: order.id, url: order.link_url, title: order.title, amount: Number(order.amount), expiresAt: order.expires_at };
});
