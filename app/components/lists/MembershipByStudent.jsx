"use client";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Undo2 } from "lucide-react";
import {
  getStudentMembership,
  setMembershipCancelled,
  undoMembershipPayment,
} from "@/api/membership/membership";
import { useActiveTenant } from "@/app/context/TenantContext";
import MembershipStatusChip from "@/app/components/membership/MembershipStatusChip";
import { Alert } from "@/app/components/ui/Alert";
import { Button, buttonVariants } from "@/app/components/ui/Button";
import { Chip } from "@/app/components/ui/Chip";
import { ConfirmDialog } from "@/app/components/ui/ConfirmDialog";
import { IconButton } from "@/app/components/ui/IconButton";
import { useFormat } from "@/app/components/utils/useFormat";
import { usePaymentMethods } from "@/app/components/utils/usePaymentMethods";
import { useStudioToday } from "@/app/components/utils/useStudioToday";
import { paymentHref } from "@/lib/returnTo";

// The student page's membership card (sv studios). `onChange` shows a
// toast: { text, severity }.
function MembershipByStudent({ studentId, onChange }) {
  const t = useTranslations("memberships");
  const { formatDate, formatMoney } = useFormat();
  const { label: methodLabel } = usePaymentMethods();
  const { activeTenant } = useActiveTenant();
  const today = useStudioToday();
  const [membership, setMembership] = useState(null);
  const [status, setStatus] = useState("loading");
  const [confirm, setConfirm] = useState(null); // "cancel" | payment to undo

  const load = useCallback(async () => {
    const data = await getStudentMembership(studentId);
    setMembership(data ?? null);
    setStatus(data === undefined ? "error" : "ready");
  }, [studentId]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (action, text) => {
    const { error } = await action;
    onChange(
      error
        ? { text: t(`errors.${error}`), severity: "error" }
        : { text, severity: "success" }
    );
    if (!error) await load();
  };

  if (status === "loading") return null;

  const payHref = paymentHref(studentId, {
    returnTo: `/dashboard/students/${studentId}`,
    sell: "membership",
  });
  const isAdmin = activeTenant?.role === "admin";

  return (
    <section aria-labelledby="membership-title" className="rounded-lg border border-brand-dark/10 bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="membership-title" className="text-xl font-semibold text-brand-dark">
          {t("card.title")}
        </h2>
        <Link href={payHref} className={buttonVariants({ variant: "outline" })}>
          {membership ? t("renew") : t("card.add")}
        </Link>
      </div>

      {status === "error" && (
        <Alert severity="error" className="mt-4">
          {t("card.loadError")}
        </Alert>
      )}
      {status === "ready" && !membership && (
        <p className="mt-2 text-sm text-brand-dark/60">{t("card.none")}</p>
      )}

      {membership && (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="font-medium text-brand-dark">
              {membership.name} · {t(`interval.${membership.billing_interval}`)}
            </span>
            <MembershipStatusChip membership={membership} today={today} />
          </div>
          <p className="mt-1 text-sm text-brand-dark/70">
            {t(membership.paid_through >= today ? "card.paidThrough" : "card.endedOn", {
              date: formatDate(membership.paid_through),
            })}{" "}
            {membership.cancelled_at && t("notRenewing")}
          </p>
          <div className="mt-2">
            {membership.cancelled_at ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => run(setMembershipCancelled(membership.id, false), t("card.resumed"))}
              >
                {t("card.resume")}
              </Button>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => setConfirm("cancel")}>
                {t("card.stop")}
              </Button>
            )}
          </div>

          <h3 className="mb-2 mt-4 text-sm font-semibold text-brand-dark">{t("card.payments")}</h3>
          <ul className="divide-y divide-brand-dark/10 text-sm">
            {membership.payments.map((payment, index) => (
              <li key={payment.id} className="flex items-center justify-between gap-3 py-2">
                <span>
                  <span className="text-brand-dark">
                    {t("card.covers", {
                      from: formatDate(payment.covers_from),
                      to: formatDate(payment.covers_to),
                    })}
                  </span>
                  <span className="block text-xs text-brand-dark/60">
                    {formatDate(payment.paid_on)} · {methodLabel(payment.payment_method) ?? "—"}
                    {payment.online_order_id && (
                      <Chip label={t("card.online")} tone="success" className="ml-2 px-2 py-0.5" />
                    )}
                  </span>
                </span>
                <span className="flex items-center gap-1">
                  <span className="tabular-nums text-brand-dark">{formatMoney(payment.amount)}</span>
                  {isAdmin && index === 0 && !payment.online_order_id && (
                    <IconButton aria-label={t("card.undo")} onClick={() => setConfirm(payment)}>
                      <Undo2 className="h-4 w-4" />
                    </IconButton>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      <ConfirmDialog
        open={confirm === "cancel"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t("card.stopDialog.title")}
        description={
          membership && t("card.stopDialog.body", { date: formatDate(membership.paid_through) })
        }
        confirmLabel={t("card.stop")}
        onConfirm={() => run(setMembershipCancelled(membership.id, true), t("card.stopped"))}
      />
      <ConfirmDialog
        open={!!confirm && confirm !== "cancel"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t("card.undoDialog.title")}
        description={
          confirm &&
          confirm !== "cancel" &&
          t("card.undoDialog.body", { amount: formatMoney(confirm.amount) })
        }
        confirmLabel={t("card.undoDialog.confirm")}
        danger
        onConfirm={() => run(undoMembershipPayment(confirm.id), t("card.undone"))}
      />
    </section>
  );
}

export default MembershipByStudent;
