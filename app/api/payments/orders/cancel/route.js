import { cancelOrder } from "@/lib/payments/orders";
import { paymentsRoute } from "@/lib/payments/route";

export const runtime = "nodejs";

export const POST = paymentsRoute("cancel-order", ({ body, tenant }) => cancelOrder(tenant.id, body.orderId));
