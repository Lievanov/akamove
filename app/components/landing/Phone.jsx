import { cn } from "@/app/components/ui/utils/cn";
import { SampleQr } from "./SampleQr";

// A phone outline holding a screen of the student app, drawn in HTML so
// the words stay real text (and translated).
export function Phone({ children, className }) {
  return (
    <div
      className={cn(
        "relative w-[15.5rem] rounded-[2.4rem] bg-brand-dark p-2.5 shadow-[0_30px_60px_-24px_rgba(11,42,47,0.55)]",
        className
      )}
    >
      <div className="flex min-h-[27rem] justify-center flex-col gap-3 overflow-hidden rounded-[1.9rem] bg-brand-bone px-4 pb-5 pt-7">
        {children}
      </div>
    </div>
  );
}

// The student's pass card, as the app shows it (mobile PassCard).
export function PassScreen({ t, remaining = 7, total = 10, dates = t("sample.dates") }) {
  return (
    <>
      <div className="flex flex-col gap-2 rounded-2xl bg-white p-4">
        <div className="flex items-start justify-between gap-2">
          <p className="text-[0.95rem] font-bold text-brand-dark">{t("sample.pass", { count: total })}</p>
          <span className="shrink-0 whitespace-nowrap rounded-full bg-success-soft px-2 py-0.5 text-xs font-bold text-success">
            {t("sample.inUse")}
          </span>
        </div>
        <p className="flex items-baseline gap-2">
          <span className="text-4xl font-extrabold text-brand-vermilion-deep">{remaining}</span>
          <span className="text-sm text-brand-dark/65">{t("sample.of", { count: total })}</span>
        </p>
        <div className="h-2 overflow-hidden rounded bg-brand-bone">
          <div className="h-full rounded bg-brand-vermilion-deep" style={{ width: `${(remaining / total) * 100}%` }} />
        </div>
        <p className="text-xs text-brand-dark/60">{dates}</p>
        <span className="mt-1 flex h-10 items-center justify-center rounded-lg bg-brand-vermilion-deep text-sm font-semibold text-white">
          {t("sample.checkIn")}
        </span>
      </div>
    </>
  );
}

// The check-in screen: the QR the front desk scans.
export function QrScreen({ t }) {
  return (
    <>
      <p className="text-center text-base font-bold leading-snug text-brand-dark">{t("sample.showDesk")}</p>
      <div className="mx-auto rounded-2xl bg-white p-3">
        <SampleQr label={t("sample.qrAlt")} className="h-36 w-36" />
      </div>
      <p className="text-center text-xs text-brand-dark/60">{t("sample.refreshes")}</p>
    </>
  );
}
