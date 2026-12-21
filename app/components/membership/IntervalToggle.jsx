"use client";
import { useTranslations } from "next-intl";
import { YEARLY_DISCOUNT } from "@/lib/billing/catalog.mjs";
import { cn } from "@/app/components/ui/utils/cn";

const OPTIONS = ["month", "year"];

// Monthly / Yearly switch for paid plan prices — same look as the public
// pricing section.
function IntervalToggle({ value, onChange, className }) {
  const t = useTranslations("pricing.toggle");
  return (
    <div
      role="group"
      aria-label={t("label")}
      className={cn("inline-flex items-center gap-1 rounded-full bg-brand-dark/8 p-1", className)}
    >
      {OPTIONS.map((option) => {
        const active = value === option;
        return (
          <button
            key={option}
            type="button"
            onClick={() => onChange(option)}
            aria-pressed={active}
            className={cn(
              "flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-vermilion",
              active ? "bg-brand-dark text-white" : "text-brand-dark/60 hover:text-brand-dark"
            )}
          >
            {t(option)}
            {option === "year" && (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-semibold",
                  active ? "bg-brand-vermilion-deep text-white" : "bg-brand-vermilion/15 text-brand-vermilion-deeper"
                )}
              >
                {t("save", { percent: Math.round(YEARLY_DISCOUNT * 100) })}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export default IntervalToggle;
