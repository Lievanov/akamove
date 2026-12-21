// Dates, times and prices in the app's language (see i18n/). Use them
// through useI18n().format, which binds the locale.

const MONTHS = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  es: ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"],
};
const WEEKDAYS = {
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  es: ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"],
};

// "18:30" → "6:30 PM" / "6:30 p. m."
export function formatTime(hhmm, locale = "en") {
  const [h, m] = hhmm.split(":").map(Number);
  const pm = h >= 12;
  const suffix = locale === "es" ? (pm ? "p. m." : "a. m.") : pm ? "PM" : "AM";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${suffix}`;
}

// "2026-10-01" (a calendar date, no timezone) → "Oct 1" / "1 oct"
export function formatDay(isoDate, locale = "en") {
  const [, month, day] = isoDate.split("-").map(Number);
  const name = MONTHS[locale][month - 1];
  return locale === "es" ? `${day} ${name}` : `${name} ${day}`;
}

export const formatDateRange = (start, end, locale = "en") =>
  `${formatDay(start, locale)} – ${formatDay(end, locale)}`;

// US dollars in both markets (El Salvador uses the dollar).
export const formatPrice = (amount) =>
  `$${Number(amount).toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(Number(amount)) ? 0 : 2 })}`;

// A timestamp in the phone's timezone → "Mon, Oct 12 · 6:02 PM" / "lun, 12 oct · 6:02 p. m."
export function formatDateTime(timestamp, locale = "en") {
  const date = new Date(timestamp);
  const time = formatTime(`${date.getHours()}:${date.getMinutes()}`, locale);
  const month = MONTHS[locale][date.getMonth()];
  const day = locale === "es" ? `${date.getDate()} ${month}` : `${month} ${date.getDate()}`;
  return `${WEEKDAYS[locale][date.getDay()]}, ${day} · ${time}`;
}

export const formatters = (locale) => ({
  time: (hhmm) => formatTime(hhmm, locale),
  day: (isoDate) => formatDay(isoDate, locale),
  dateRange: (start, end) => formatDateRange(start, end, locale),
  dateTime: (timestamp) => formatDateTime(timestamp, locale),
  price: formatPrice,
});
