"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActiveTenant } from "@/app/context/TenantContext";
import { getStudioBillingNotice } from "@/api/billing/billing";
import { useFormat } from "@/app/components/utils/useFormat";
import { REMINDER_DAYS } from "@/lib/wompi/billing";
import { cn } from "@/app/components/ui/utils/cn";

const DAY_MS = 24 * 60 * 60 * 1000;

// Banner over every dashboard page for sv studios paying through Wompi:
// renewal due within REMINDER_DAYS, grace (unpaid, full access) and
// read-only. Admins get a link to pay; staff are told to ask an admin.
// Email reminders come later (Resend, backlog 007).
function BillingNotice() {
  const t = useTranslations("wompi.notice");
  const { formatDate } = useFormat();
  const { activeTenant } = useActiveTenant();
  const [notice, setNotice] = useState(null);
  const tenantId = activeTenant?.id;
  const sv = activeTenant?.market === "sv";

  useEffect(() => {
    if (!tenantId || !sv) {
      setNotice(null);
      return;
    }
    let active = true;
    getStudioBillingNotice(tenantId).then((next) => active && setNotice(next));
    return () => {
      active = false;
    };
  }, [tenantId, sv, activeTenant?.plan]);

  if (!notice || activeTenant?.billingExempt) return null;
  const paidThrough = new Date(notice.paid_through);
  const daysLeft = Math.ceil((paidThrough.getTime() - Date.now()) / DAY_MS);

  let kind = null;
  if (notice.state === "read_only") kind = "readOnly";
  else if (notice.state === "grace") kind = "grace";
  else if (notice.state === "active" && !notice.cancel_at_period_end && daysLeft <= REMINDER_DAYS) kind = "dueSoon";
  if (!kind) return null;

  const admin = activeTenant.role === "admin";
  const values = {
    days: Math.max(daysLeft, 0),
    date: formatDate(paidThrough),
    readOnly: formatDate(new Date(notice.read_only_from)),
    starter: formatDate(new Date(notice.starter_from)),
  };

  return (
    <div
      role={kind === "dueSoon" ? "status" : "alert"}
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b px-4 py-2 text-sm",
        kind === "dueSoon" ? "border-warning/25 bg-warning-soft text-warning" : "border-danger/20 bg-danger-soft text-danger"
      )}
    >
      <p>
        {t(kind, values)} {!admin && t("askAdmin")}
      </p>
      {admin && (
        <Link href="/dashboard/settings/membership" className="font-semibold underline underline-offset-2">
          {kind === "dueSoon" ? t("renew") : t("payNow")}
        </Link>
      )}
    </div>
  );
}

export default BillingNotice;
