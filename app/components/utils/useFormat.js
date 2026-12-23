"use client";
import { useMemo } from "react";
import { useLocale } from "next-intl";
import {
  formatDate,
  formatDatestamp,
  formatLongDate,
  formatMoney,
  formatPhoneNumber,
  formatTime,
  formatTimeOfDay,
  formatWeekday,
  monthNames,
} from "./utils";

// The shared formatters, bound to the page's locale (backlog 007):
//   const { formatDate, formatMoney } = useFormat();
// Use this in components instead of importing the formatters from utils.
export function useFormat() {
  const locale = useLocale();
  return useMemo(
    () => ({
      locale,
      formatDate: (date) => formatDate(date, locale),
      formatDatestamp: (date) => formatDatestamp(date, locale),
      formatLongDate: (date) => formatLongDate(date, locale),
      formatMoney: (value) => formatMoney(value, locale),
      formatTime: (time) => formatTime(time, locale),
      formatTimeOfDay: (date) => formatTimeOfDay(date, locale),
      formatWeekday: (day) => formatWeekday(day, locale),
      monthNames: monthNames(locale),
      formatPhone: (phone) => formatPhoneNumber(phone, locale),
    }),
    [locale]
  );
}
