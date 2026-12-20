"use client";
import { useTranslations } from "next-intl";
import { useBillingErrorText } from "./useBillingErrorText";
import { useFormat } from "@/app/components/utils/useFormat";
import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogTitle, DialogActions } from "@/app/components/ui/Dialog";
import { Button, buttonVariants } from "@/app/components/ui/Button";
import { Alert } from "@/app/components/ui/Alert";
import { changePlan, previewPlanChange, resumeMembership } from "@/api/billing/billing";
import { formatCents } from "./plans";
import { usePlans } from "./usePlans";

// Confirm an upgrade for a subscribed studio. Asks Stripe for the exact
// amount first (prorated, tax included) and charges exactly that. A
// declined card or a bank check (3D Secure) leaves the plan unchanged and
// offers Stripe's payment page to finish.
//
// pendingChange: the studio has a cancel or downgrade scheduled; the
// upgrade undoes it first (resume), and the dialog says so.
function UpgradeDialog({ open, onOpenChange, tenantId, plan, interval, pendingChange, onDone }) {
  const { pricePerInterval } = usePlans();
  const t = useTranslations("membership.upgradeDialog");
  const tc = useTranslations("common");
  const errorText = useBillingErrorText();
  const { locale } = useFormat();
  const [preview, setPreview] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [invoiceUrl, setInvoiceUrl] = useState(null);

  useEffect(() => {
    if (!open || !plan) return;
    let active = true;
    setPreview(null);
    setLoadError("");
    setError("");
    setInvoiceUrl(null);
    previewPlanChange(tenantId, plan.value, interval).then(({ data, error: previewError }) => {
      if (!active) return;
      if (previewError) setLoadError(errorText(previewError));
      else setPreview(data);
    });
    return () => {
      active = false;
    };
  }, [open, tenantId, plan, interval]);

  const handleConfirm = async () => {
    setWorking(true);
    setError("");
    if (pendingChange) {
      const { error: resumeError } = await resumeMembership(tenantId);
      if (resumeError) {
        setWorking(false);
        setError(errorText(resumeError));
        return;
      }
    }
    const { data, error: changeError } = await changePlan(
      tenantId,
      plan.value,
      interval,
      preview?.prorationDate
    );
    setWorking(false);

    if (changeError) {
      setError(
        pendingChange
          ? `${errorText(changeError)} ${t("scheduledUndone")}`
          : errorText(changeError)
      );
      onDone?.({ status: "error" });
      return;
    }
    if (data.status === "payment_required") {
      setError(data.error);
      setInvoiceUrl(data.invoiceUrl);
      onDone?.(data);
      return;
    }
    onDone?.(data);
    onOpenChange(false);
  };

  const credit = preview && preview.total < 0;

  return (
    <Dialog open={open} onOpenChange={(next) => !working && onOpenChange(next)}>
      <DialogContent className="max-w-md">
        <DialogTitle>
          {t("title", { plan: plan?.name ?? "", interval })}
        </DialogTitle>

        {!preview && !loadError && (
          <p className="text-sm text-brand-dark/70" aria-live="polite">
            {t("pricing")}
          </p>
        )}
        {loadError && <Alert severity="error">{loadError}</Alert>}

        {preview && (
          <div className="space-y-3 text-sm text-brand-dark/70">
            {preview.trialing ? (
              <p>{t("trialing", { price: pricePerInterval(plan, interval) })}</p>
            ) : credit ? (
              <p>
                {t.rich("credit", {
                  amount: formatCents(preview.total, preview.currency, locale),
                  strong: (chunks) => <span className="font-medium text-brand-dark">{chunks}</span>,
                })}
              </p>
            ) : (
              <>
                <p className="text-brand-dark">
                  <span className="text-2xl font-semibold tabular-nums">
                    {formatCents(preview.amountDue, preview.currency, locale)}
                  </span>{" "}
                  {t("dueToday")}
                </p>
                <p>
                  {preview.tax > 0
                    ? t("differenceWithTax", {
                        tax: formatCents(preview.tax, preview.currency, locale),
                        price: pricePerInterval(plan, interval),
                      })
                    : t("difference", { price: pricePerInterval(plan, interval) })}
                </p>
              </>
            )}
            <p>{t("features", { plan: plan.name })}</p>
            {pendingChange && (
              <p className="font-medium text-brand-dark">
                {t("undoesScheduled")}
              </p>
            )}
          </div>
        )}

        {error && (
          <Alert severity="error" className="mt-4">
            {error}
          </Alert>
        )}

        <DialogActions>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={working}>
            {invoiceUrl ? tc("close") : tc("cancel")}
          </Button>
          {invoiceUrl ? (
            <a
              href={invoiceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants()}
            >
              {t("finishPayment")}
            </a>
          ) : (
            <Button onClick={handleConfirm} disabled={working || !preview}>
              {working
                ? t("upgrading")
                : preview && !preview.trialing && !credit && preview.amountDue > 0
                  ? t("payAndUpgrade", { amount: formatCents(preview.amountDue, preview.currency, locale) })
                  : t("upgrade")}
            </Button>
          )}
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}

export default UpgradeDialog;
