import { cronRoute } from "@/lib/cron";
import { reconcileOrders } from "@/lib/payments/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Nightly: finds student payments whose webhook never arrived.
export const GET = cronRoute("payments reconcile", reconcileOrders);
