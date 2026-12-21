"use client";
import { useState } from "react";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/app/components/ui/Button";
import { YEARLY_DISCOUNT } from "./sectionsData";
import { usePricingTiers } from "@/app/components/membership/usePlans";

function PricingLobe({ onStartFree }) {
  const pricingTiers = usePricingTiers();
  const t = useTranslations("landing");
  const tPricing = useTranslations("pricing");
  const [billing, setBilling] = useState("monthly");
  const isYearly = billing === "yearly";

  return (
    <section
      id="pricing"
      aria-label={t("pricing.label")}
      className="bg-white px-6 py-24 text-brand-dark sm:px-10"
    >
      <div className="mx-auto max-w-6xl">
        <h2 className="max-w-2xl font-display text-[2.1rem] font-bold leading-[1.08] tracking-[-0.02em] sm:text-5xl">
          {t("pricing.heading")}
        </h2>
        <p className="mt-5 max-w-xl text-lg text-brand-dark/70">
          {t("pricing.body")}
        </p>

        <div className="mt-8 inline-flex items-center gap-1 rounded-full bg-brand-dark/8 p-1">
          <button
            type="button"
            onClick={() => setBilling("monthly")}
            aria-pressed={!isYearly}
            className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              !isYearly
                ? "bg-brand-dark text-white"
                : "text-brand-dark/60 hover:text-brand-dark"
            }`}
          >
            {tPricing("toggle.month")}
          </button>
          <button
            type="button"
            onClick={() => setBilling("yearly")}
            aria-pressed={isYearly}
            className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              isYearly
                ? "bg-brand-dark text-white"
                : "text-brand-dark/60 hover:text-brand-dark"
            }`}
          >
            {tPricing("toggle.year")}
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                isYearly ? "bg-brand-vermilion-deep text-white" : "bg-brand-vermilion/15 text-brand-vermilion-deeper"
              }`}
            >
              {tPricing("toggle.save", { percent: Math.round(YEARLY_DISCOUNT * 100) })}
            </span>
          </button>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {pricingTiers.map((tier) => {
            const isSolid = tier.tone === "solid";
            const hasMonthlyPrice = typeof tier.monthlyPrice === "number";

            let priceLabel = tier.priceLabel;
            let cadenceLabel = tier.cadence;
            let annualNote = null;

            if (hasMonthlyPrice) {
              if (isYearly) {
                const yearlyMonthlyEquivalent = Math.round(
                  tier.monthlyPrice * (1 - YEARLY_DISCOUNT)
                );
                const annualTotal = Math.round(
                  tier.monthlyPrice * 12 * (1 - YEARLY_DISCOUNT)
                );
                priceLabel = `$${yearlyMonthlyEquivalent}`;
                cadenceLabel = tier.cadence;
                annualNote = t("pricing.billedYearly", { amount: `$${annualTotal}` });
              } else {
                priceLabel = `$${tier.monthlyPrice}`;
                cadenceLabel = tier.cadence;
              }
            }

            return (
              <div
                key={tier.name}
                className={`flex flex-col rounded-3xl border p-7 ${
                  isSolid
                    ? "border-brand-green bg-brand-green text-brand-bone"
                    : "border-brand-dark/12 bg-brand-bone/50"
                }`}
              >
                <h3 className="text-lg font-semibold">{tier.name}</h3>
                <p className="mt-4 flex items-baseline gap-1">
                  <span className="font-display text-3xl font-bold">{priceLabel}</span>
                  {cadenceLabel && (
                    <span
                      className={`text-sm ${
                        isSolid ? "text-brand-bone/75" : "text-brand-dark/50"
                      }`}
                    >
                      {cadenceLabel}
                    </span>
                  )}
                </p>
                {annualNote && (
                  <p
                    className={`mt-0.5 text-xs ${
                      isSolid ? "text-brand-bone/75" : "text-brand-dark/50"
                    }`}
                  >
                    {annualNote}
                  </p>
                )}
                <p
                  className={`mt-1 text-sm ${
                    isSolid ? "text-brand-bone/85" : "text-brand-dark/60"
                  }`}
                >
                  {tier.cap}
                </p>

                <ul className="mt-6 flex-1 space-y-2.5 text-sm">
                  {tier.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2">
                      <Check
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          isSolid ? "text-brand-bone" : "text-brand-green"
                        }`}
                        strokeWidth={2.25}
                      />
                      <span className={isSolid ? "text-brand-bone" : "text-brand-dark/80"}>
                        {feature}
                      </span>
                    </li>
                  ))}
                </ul>

                <Button
                  className="mt-7"
                  variant={isSolid ? "primary" : "outline"}
                  onClick={
                    tier.name === "Serious Business"
                      ? undefined
                      : () => onStartFree?.()
                  }
                >
                  {tier.name === "Serious Business" ? tPricing("price.letsTalk") : t("startFree")}
                </Button>
              </div>
            );
          })}
        </div>
      </div>

    </section>
  );
}

export { PricingLobe };
