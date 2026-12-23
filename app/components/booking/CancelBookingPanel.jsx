"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { cancelBooking } from "@/api/booking/booking";
import { Button } from "@/app/components/ui/Button";

// "Cancel Ana's booking?" In time, the class goes back on the pass. Late,
// it stays used unless staff choose to give it back (e.g. added by mistake).
// onDone gets the message to show; onError an error code.
function CancelBookingPanel({ booking, name, startsAt, cancelHours, onDone, onError, onClose }) {
  const t = useTranslations("booking.cancel");
  const tc = useTranslations("common");
  const [working, setWorking] = useState(false);
  const hours = cancelHours ?? 12;
  const isLate = Date.now() > new Date(startsAt).getTime() - hours * 3_600_000;
  const usesPass = !!booking.punch_pass_entry_id;

  const cancel = async (refund) => {
    setWorking(true);
    const { data, error } = await cancelBooking(booking.id, { refund });
    setWorking(false);
    if (error) onError(error);
    else if (data === "late_cancelled") onDone(t(usesPass ? "doneLateUsed" : "doneLate"));
    else onDone(t(usesPass ? "doneReturned" : "done"));
  };

  return (
    <div role="group" aria-label={t("title", { name })} className="space-y-3 rounded-md bg-brand-dark/5 p-3 text-sm">
      <p className="font-medium text-brand-dark">{t("title", { name })}</p>
      <p className="text-brand-dark/70">
        {isLate
          ? t(usesPass ? "lateUsed" : "late", { hours })
          : t(usesPass ? "inTimeReturned" : "inTime")}
      </p>
      <div className="flex flex-wrap gap-2">
        {isLate ? (
          <>
            <Button size="sm" disabled={working} onClick={() => cancel(false)}>
              {t(usesPass ? "keepUsed" : "recordLate")}
            </Button>
            <Button size="sm" variant="outline" disabled={working} onClick={() => cancel(true)}>
              {t(usesPass ? "giveBack" : "dontRecord")}
            </Button>
          </>
        ) : (
          <Button size="sm" disabled={working} onClick={() => cancel(false)}>
            {t("confirm")}
          </Button>
        )}
        <Button size="sm" variant="ghost" disabled={working} onClick={onClose}>
          {tc("back")}
        </Button>
      </div>
    </div>
  );
}

export default CancelBookingPanel;
