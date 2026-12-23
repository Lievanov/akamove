import moment from "moment";
import { intlLocaleFor } from "@/lib/market";
// US: (123) 456-7890. Spanish (El Salvador): 7123-4567, or
// +503 7123-4567 with the country code. Display only: forms store digits.
export const formatPhoneNumber = (phone, locale = "en") => {
  // Remove any non-digit characters
  const digits = phone?.replace(/\D/g, "");

  if (locale === "es") {
    if (!digits) return "";
    const local = digits.length > 8 && digits.startsWith("503") ? digits.slice(3) : digits;
    const prefix = local === digits ? "" : "+503 ";
    if (local.length <= 4) return `${prefix}${local}`;
    // Not a local number (e.g. a foreign one): show every digit, as typed.
    if (local.length > 8) return `${prefix}${local}`;
    return `${prefix}${local.slice(0, 4)}-${local.slice(4)}`;
  }

  // Format based on the number of digits
  if (!digits) {
    return "";
  } else if (digits.length <= 3) {
    return `(${digits}`;
  } else if (digits.length <= 6) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
  } else {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(
      6,
      10
    )}`;
  }
};

export const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

// The formatters below take an optional `locale` ("en" | "es", from
// next-intl). Components should get them already bound to the page's
// locale from useFormat() (app/components/utils/useFormat.js); the
// English default keeps call sites that haven't moved over working.
const DATE_FORMATS = { en: "MM/DD/YYYY", es: "DD/MM/YYYY" };
const DATESTAMP_FORMATS = { en: "MM-DD-YYYY HH:mm A", es: "DD-MM-YYYY HH:mm" };

// MM/DD/YYYY (DD/MM/YYYY in Spanish) for any timestamp or date-only
// string. Date-only strings ("2025-03-01") are read as local dates —
// `new Date("2025-03-01")` would read them as UTC midnight and show the
// previous day in US timezones.
export const formatDate = (date, locale = "en") => {
  if (!date) return "—";
  const momentFormattedDate =
    date instanceof Date
      ? moment(date)
      : moment(date, "YYYY-MM-DD'T'HH:mm:ss.SSSSSSZ");
  return momentFormattedDate.isValid()
    ? momentFormattedDate.format(DATE_FORMATS[locale] ?? DATE_FORMATS.en)
    : "—";
};

const moneyFormatters = {};
const moneyFormatter = (locale) =>
  (moneyFormatters[locale] ??= new Intl.NumberFormat(intlLocaleFor(locale), {
    style: "currency",
    currency: "USD",
  }));

// "$1,234.50" for display (USD in both markets). Missing values show an
// em dash rather than "$0.00", so "no amount" never reads as "free".
export const formatMoney = (value, locale = "en") => {
  if (value === null || value === undefined || value === "") return "—";
  const num = Number(value);
  return Number.isFinite(num) ? moneyFormatter(locale).format(num) : "—";
};

// Returns today's date as "YYYY-MM-DD" in the given IANA timezone.
// Uses Intl so it stays correct regardless of the browser/server timezone
// (previously "today" was derived from UTC, which flipped the day near
// midnight in US timezones and picked the wrong event price).
export const getTodayInTimezone = (timeZone) => {
  try {
    // en-CA formats as YYYY-MM-DD.
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch (error) {
    return new Date().toISOString().split("T")[0];
  }
};

// "18:00" / "18:00:00" → "6:00 PM" ("6:00 p. m." in Spanish).
export const formatTime = (time, locale = "en") => {
  const [h, m] = String(time ?? "").split(":").map(Number);
  if (!Number.isFinite(h)) return "—";
  const date = new Date(2000, 0, 1, h, Number.isFinite(m) ? m : 0);
  return date.toLocaleTimeString(intlLocaleFor(locale), { hour: "numeric", minute: "2-digit" });
};

// The clock time of a timestamp: "3:05 PM" / "3:05 p. m.".
export const formatTimeOfDay = (date, locale = "en") => {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString(intlLocaleFor(locale), { hour: "numeric", minute: "2-digit" });
};

// The short weekday of a date-only string: "Mon" / "lun".
export const formatWeekday = (day, locale = "en") =>
  new Intl.DateTimeFormat(intlLocaleFor(locale), { weekday: "short", timeZone: "UTC" }).format(
    new Date(`${day}T00:00:00Z`)
  );

// The 12 month names, capitalized for use as labels ("January" / "Enero").
export const monthNames = (locale = "en") => {
  const format = new Intl.DateTimeFormat(intlLocaleFor(locale), { month: "long" });
  return Array.from({ length: 12 }, (_, i) => {
    const name = format.format(new Date(2000, i, 1));
    return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
  });
};

// "Jan 5, 2026" / "5 ene 2026": a date in prose (trial end, renewal).
export const formatLongDate = (date, locale = "en") => {
  if (!date) return "—";
  const m = date instanceof Date ? moment(date) : moment(date, "YYYY-MM-DD'T'HH:mm:ss.SSSSSSZ");
  if (!m.isValid()) return "—";
  return new Intl.DateTimeFormat(intlLocaleFor(locale), {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(m.toDate());
};

export const formatDatestamp = (date, locale = "en") => {
  return moment(date).format(DATESTAMP_FORMATS[locale] ?? DATESTAMP_FORMATS.en);
};

export const groupStudentsById = (studentList) => {
  const studentMap = new Map();
  studentList.forEach((item) => {
    if (!studentMap.has(item.id)) {
      studentMap.set(item.id, { ...item, class_info: [...item.class_info] });
    } else {
      const existing = studentMap.get(item.id);
      existing.class_info = [
        ...new Set([...existing.class_info, ...item.class_info]),
      ];
    }
  });
  return Array.from(studentMap.values());
};
