"use client";
import { useTranslations } from "next-intl";
import { useBillingErrorText } from "./useBillingErrorText";
import { useState } from "react";
import { Dialog, DialogContent, DialogTitle, DialogActions } from "@/app/components/ui/Dialog";
import { Button } from "@/app/components/ui/Button";
import { Input } from "@/app/components/ui/Input";
import { Alert } from "@/app/components/ui/Alert";
import { cancelMembership, sendCancelFeedback } from "@/api/billing/billing";
import { useFormat } from "@/app/components/utils/useFormat";
import { cn } from "@/app/components/ui/utils/cn";
import { toDate } from "./plans";

// Values match Stripe's cancellation_details.feedback (see
// app/api/billing/cancel-feedback); they're stored in English, labels
// are membership.cancelDialog.reasons.<value>.
const REASONS = [
  "too_expensive",
  "missing_features",
  "unused",
  "switched_service",
  "too_complex",
  "low_quality",
  "customer_service",
  "other",
];

// Cancel in one step, then an optional survey. The cancel happens on the
// first confirm; closing or skipping the survey changes nothing.
// provider: "wompi" for sv studios (their own cancel routes).
function CancelMembershipDialog({ open, onOpenChange, tenantId, planName, periodEnd, warnings, onCancelled, provider }) {
  const t = useTranslations("membership.cancelDialog");
  const tMembership = useTranslations("membership");
  const errorText = useBillingErrorText();
  const { formatDate } = useFormat();
  const [step, setStep] = useState("confirm");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [endsAt, setEndsAt] = useState(null);
  const [reason, setReason] = useState("");
  const [comment, setComment] = useState("");

  const close = () => {
    if (working) return;
    onOpenChange(false);
    // Reset after the close animation so the dialog doesn't flash.
    setTimeout(() => {
      setStep("confirm");
      setError("");
      setReason("");
      setComment("");
    }, 200);
  };

  const handleCancel = async () => {
    setWorking(true);
    setError("");
    const { data, error: cancelError } = await cancelMembership(tenantId, provider);
    setWorking(false);
    if (cancelError) {
      setError(errorText(cancelError));
      return;
    }
    setEndsAt(data.immediate ? null : toDate(data.endsAt));
    setStep("survey");
    onCancelled?.(data);
  };

  const handleFeedback = async () => {
    setWorking(true);
    // Best effort — the cancel already went through.
    await sendCancelFeedback(tenantId, reason, comment, provider);
    setWorking(false);
    setStep("thanks");
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="max-w-md">
        {step === "confirm" && (
          <>
            <DialogTitle>{t("title")}</DialogTitle>
            <div className="space-y-3 text-sm text-brand-dark/70">
              <p>
                {t.rich("body", {
                  plan: planName,
                  date: formatDate(periodEnd),
                  strong: (chunks) => <span className="font-medium text-brand-dark">{chunks}</span>,
                })}
              </p>
              {warnings}
              <p>{tMembership("nothingDeleted")}</p>
            </div>
            {error && (
              <Alert severity="error" className="mt-4">
                {error}
              </Alert>
            )}
            <DialogActions>
              <Button variant="ghost" onClick={close} disabled={working}>
                {t("keep")}
              </Button>
              <Button
                onClick={handleCancel}
                disabled={working}
                className="bg-danger hover:bg-danger/90"
              >
                {working ? t("cancelling") : t("confirm")}
              </Button>
            </DialogActions>
          </>
        )}

        {step === "survey" && (
          <>
            <DialogTitle>{t("cancelledTitle")}</DialogTitle>
            <p className="-mt-2 text-sm text-brand-dark/70">
              {endsAt
                ? t("keepUntil", { plan: planName, date: formatDate(endsAt) })
                : t("nowStarter")}
            </p>
            <fieldset className="mt-5">
              <legend className="text-sm font-medium text-brand-dark">
                {t("reasonQuestion")}{" "}
                <span className="font-normal text-brand-dark/60">{t("optional")}</span>
              </legend>
              <div className="mt-2 space-y-1">
                {REASONS.map((value) => (
                  <label
                    key={value}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm text-brand-dark hover:bg-brand-dark/5 touch:py-3",
                      reason === value && "bg-brand-vermilion/10 hover:bg-brand-vermilion/10"
                    )}
                  >
                    <input
                      type="radio"
                      name="cancel-reason"
                      value={value}
                      checked={reason === value}
                      onChange={() => setReason(value)}
                      className="h-4 w-4 accent-brand-vermilion-deep"
                    />
                    {t(`reasons.${value}`)}
                  </label>
                ))}
              </div>
            </fieldset>
            {reason && (
              <label className="mt-4 block text-sm font-medium text-brand-dark">
                {t("commentQuestion")}{" "}
                <span className="font-normal text-brand-dark/60">{t("optional")}</span>
                <Input
                  rows={3}
                  maxLength={2000}
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  className="mt-1.5"
                />
              </label>
            )}
            <DialogActions>
              <Button variant="ghost" onClick={close} disabled={working}>
                {t("skip")}
              </Button>
              <Button onClick={handleFeedback} disabled={working || !reason}>
                {working ? t("sending") : t("send")}
              </Button>
            </DialogActions>
          </>
        )}

        {step === "thanks" && (
          <>
            <DialogTitle>{t("thanksTitle")}</DialogTitle>
            <p className="-mt-2 text-sm text-brand-dark/70">
              {t("thanksBody")}
            </p>
            <DialogActions>
              <Button onClick={close}>{t("done")}</Button>
            </DialogActions>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default CancelMembershipDialog;
