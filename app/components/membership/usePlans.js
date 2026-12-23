"use client";
import { useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";
import { pricingTiers } from "@/app/components/landing/sectionsData";
import { DEFAULT_MARKET, intlLocaleFor } from "@/lib/market";
import { planPrice } from "@/lib/billing/catalog.mjs";
import { PLANS, featureKeysLost } from "./plans";

// Plan and pricing data with its text in the page's language (backlog
// 007). Same shapes as before the move to message keys:
//   tier/plan.cap, .features (names), .priceLabel, .cadence
// plus `featureKeys` for stable React keys. Plan names stay in English.

const localize = (tier, t) => ({
  ...tier,
  priceLabel: tier.price ? t(`price.${tier.price}`) : null,
  cadence: tier.cadence ? t(`cadence.${tier.cadence}`) : tier.price ? "" : t("cadence.perMonth"),
  cap: t(`caps.${tier.tierId ?? tier.id}`),
  featureKeys: tier.features,
  features: tier.features.map((key) => t(`features.${key}`)),
});

// Prices are the studio's country's (tenant.market); without one yet
// (landing page), the main market's.
const priced = (item, plan, market) =>
  item.monthlyPrice == null
    ? item
    : {
        ...item,
        monthlyPrice: planPrice(plan, "month", market),
        yearlyPrice: planPrice(plan, "year", market),
      };

export function usePricingTiers(market = DEFAULT_MARKET) {
  const t = useTranslations("pricing");
  return useMemo(
    () => pricingTiers.map((tier) => localize(priced(tier, tier.name.toLowerCase(), market), t)),
    [t, market]
  );
}

export function usePlans(market = DEFAULT_MARKET) {
  const t = useTranslations("pricing");
  const locale = useLocale();
  return useMemo(() => {
    const money = (amount) => `$${amount.toLocaleString(intlLocaleFor(locale))}`;
    const plans = PLANS.map((plan) => {
      const localized = localize(priced(plan, plan.value, market), t);
      if (plan.monthlyPrice != null) localized.priceLabel = money(plan.monthlyPrice);
      return localized;
    });
    const getPlan = (value) => plans.find((plan) => plan.value === value) ?? plans[0];
    return {
      plans,
      getPlan,
      // Feature names a lower plan drops, compared with the current one.
      featuresLost: (from, to) => featureKeysLost(from, to).map((key) => t(`features.${key}`)),
      // "$75/month", "$765/year" ("$75/mes" in Spanish).
      pricePerInterval: (plan, interval) => {
        const amount = interval === "year" ? plan.yearlyPrice : plan.monthlyPrice;
        return amount == null
          ? plan.priceLabel
          : t("perInterval", { price: money(amount), interval });
      },
      // "$75": a paid plan's price for one interval.
      intervalPrice: (plan, interval) =>
        money(interval === "year" ? plan.yearlyPrice : plan.monthlyPrice),
    };
  }, [t, locale, market]);
}
