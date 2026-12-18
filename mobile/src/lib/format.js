// "18:30" → "6:30 PM"
export function formatTime(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${suffix}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "2026-10-01" (a calendar date, no timezone) → "Oct 1"
export function formatDay(isoDate) {
  const [, month, day] = isoDate.split("-").map(Number);
  return `${MONTHS[month - 1]} ${day}`;
}

export const formatDateRange = (start, end) => `${formatDay(start)} – ${formatDay(end)}`;

export const formatPrice = (amount) =>
  `$${Number(amount).toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(Number(amount)) ? 0 : 2 })}`;

// A period's prices are by number of classes; the last one also covers
// anything above it (same rule as the dashboard's payment form).
export const priceLabel = (index, count) =>
  `${index + 1}${index === count - 1 && count > 1 ? "+" : ""} ${index === 0 ? "class" : "classes"}`;

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// A timestamp in the phone's timezone → "Mon, Oct 12 · 6:02 PM"
export function formatDateTime(timestamp) {
  const date = new Date(timestamp);
  const time = formatTime(`${date.getHours()}:${date.getMinutes()}`);
  return `${WEEKDAYS[date.getDay()]}, ${MONTHS[date.getMonth()]} ${date.getDate()} · ${time}`;
}
