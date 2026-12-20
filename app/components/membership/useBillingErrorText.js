"use client";
import { useTranslations } from "next-intl";
import { BILLING_OFFLINE } from "@/api/billing/billing";

// Billing route errors arrive translated; only "couldn't reach billing"
// is decided in the browser.
export function useBillingErrorText() {
  const t = useTranslations("billingErrors");
  return (error) => (error === BILLING_OFFLINE ? t("offline") : error);
}
