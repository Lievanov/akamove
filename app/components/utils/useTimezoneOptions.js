"use client";
import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { TIMEZONE_OPTIONS } from "@/api/settings/settings";

// The studio timezone choices with labels in the page's language.
export function useTimezoneOptions() {
  const t = useTranslations("timezones");
  return useMemo(
    () => TIMEZONE_OPTIONS.map((option) => ({ value: option.value, label: t(option.key) })),
    [t]
  );
}
