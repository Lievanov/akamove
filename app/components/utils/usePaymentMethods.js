"use client";
import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { PAYMENT_METHODS } from "@/app/components/form/PaymentForm";

// Payment methods are stored as their English names ("Card", "Cash");
// these give the label in the page's language. Unknown values (older
// rows) show as stored.
export function usePaymentMethods() {
  const t = useTranslations("paymentMethods");
  return useMemo(() => {
    const label = (value) => (value && t.has(value) ? t(value) : value);
    return {
      label,
      options: PAYMENT_METHODS.map((value) => ({ value, label: label(value) })),
    };
  }, [t]);
}
