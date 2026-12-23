import "server-only";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { requireTenantRole } from "@/lib/billing/auth";
import { OrderError } from "./orders";

// Wraps an online-payments route: reads the JSON body, checks the caller's
// role in body.tenantId (admins and staff unless `roles` says otherwise)
// and that the studio is in El Salvador, and translates errors
// (paymentErrors.*). Returns the handler's object as JSON.
export function paymentsRoute(label, handler, { roles = ["admin", "staff"] } = {}) {
  return async function POST(request) {
    try {
      const body = await request.json().catch(() => ({}));
      const ctx = await requireTenantRole(request, body.tenantId, roles);
      if (ctx.error) return ctx.error;
      if (ctx.tenant.market !== "sv") throw new OrderError(409, "notAvailable");
      // Starter has no team roles (see planAllowsRole).
      if (ctx.role === "staff" && ctx.tenant.plan === "starter") throw new OrderError(403, "notAvailable");
      return NextResponse.json((await handler({ body, ...ctx })) ?? { ok: true });
    } catch (error) {
      const t = await getTranslations("paymentErrors");
      if (error instanceof OrderError) {
        return NextResponse.json({ error: t(error.message, error.values) }, { status: error.status });
      }
      console.error(`[payments] ${label} failed`, error);
      return NextResponse.json({ error: t("generic") }, { status: 500 });
    }
  };
}
