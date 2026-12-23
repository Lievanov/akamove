"use client";
import { useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MARKETS, marketForLocale } from "@/lib/market";
import { useActiveTenant } from "@/app/context/TenantContext";

const ALL_METHODS = [...new Set(Object.values(MARKETS).flatMap((market) => market.paymentMethods))];

// The market's payment methods (lib/market.js). They're stored as their
// English names ("Card", "Cash"); these give the label in the page's
// language. Unknown values (older rows) show as stored.
//
// savedMethod: the method of the payment or pass being edited. If this
// market doesn't list it (e.g. an old Venmo row), it's added to the
// options so editing doesn't blank it.
export function usePaymentMethods(savedMethod) {
  const t = useTranslations("paymentMethods");
  const locale = useLocale();
  // The studio's country, not the person's language (backlog 008).
  const market = useActiveTenant()?.activeTenant?.market ?? marketForLocale(locale);
  return useMemo(() => {
    const methods = MARKETS[market].paymentMethods;
    const label = (value) => (value && t.has(value) ? t(value) : value);
    const values =
      savedMethod && !methods.includes(savedMethod) ? [...methods, savedMethod] : methods;
    return {
      label,
      // Stored methods whose label contains `search`: "efectivo" → Cash.
      matching: (search) => {
        const term = search.trim().toLowerCase();
        return term ? ALL_METHODS.filter((value) => label(value).toLowerCase().includes(term)) : [];
      },
      options: values.map((value) => ({ value, label: label(value) })),
    };
  }, [t, market, savedMethod]);
}
