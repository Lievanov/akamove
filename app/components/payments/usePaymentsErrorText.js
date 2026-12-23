"use client";
import { useTranslations } from "next-intl";
import { PAYMENTS_OFFLINE } from "@/api/online_payments/online_payments";

// Payment route errors arrive translated; only "couldn't reach it" is
// decided in the browser.
export function usePaymentsErrorText() {
  const t = useTranslations("paymentErrors");
  return (error) => (error === PAYMENTS_OFFLINE ? t("offline") : error);
}
