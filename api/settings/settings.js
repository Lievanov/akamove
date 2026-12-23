import supabase from "@/lib/supabase/client";
import { getActiveTenantId } from "@/lib/tenant/activeTenant";

const DEFAULT_PRICES_KEY = "default_prices";
const STUDIO_FEE_KEY = "private_lesson_studio_fee";
const TIMEZONE_KEY = "timezone";
const CHECKLIST_DISMISSED_KEY = "onboarding_checklist_dismissed";
const PERIOD_CLASSES_KEY = "new_period_classes";
const PERIOD_AUTO_CREATE_KEY = "period_auto_create";
const BOOKING_RULES_KEY = "booking_rules";

// How a new period carries over the previous period's schedule: "advance"
// moves each class up to its next level, "same" keeps the classes as they are.
export const DEFAULT_PERIOD_CLASSES = "advance";

export const PERIOD_CLASSES_OPTIONS = [
  { value: "advance", label: "Advance each class to its next level" },
  { value: "same", label: "Keep the same classes" },
];

// IANA timezone used to decide "day-of" event pricing and other date logic.
export const DEFAULT_TIMEZONE = "America/Indiana/Indianapolis";

// `key` names the label in messages (timezones.<key>); components get
// translated options from useTimezoneOptions().
export const TIMEZONE_OPTIONS = [
  { value: "America/Indiana/Indianapolis", key: "indianapolis" },
  { value: "America/New_York", key: "newYork" },
  { value: "America/Chicago", key: "chicago" },
  { value: "America/Denver", key: "denver" },
  { value: "America/Phoenix", key: "phoenix" },
  { value: "America/Los_Angeles", key: "losAngeles" },
  { value: "America/Anchorage", key: "anchorage" },
  { value: "Pacific/Honolulu", key: "honolulu" },
  { value: "America/El_Salvador", key: "elSalvador" },
];

// The browser's timezone when it's one we offer, so onboarding can
// pre-select it; otherwise the app default.
export const guessTimezone = () => {
  try {
    const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (TIMEZONE_OPTIONS.some((option) => option.value === browserTz)) return browserTz;
  } catch {}
  return DEFAULT_TIMEZONE;
};

export const getSetting = async (key) => {
  try {
    let { data, error } = await supabase
      .from("settings")
      .select("value")
      .eq("key", key)
      .eq("tenant_id", getActiveTenantId());
    if (error) throw error;
    return data && data.length > 0 ? data[0].value : null;
  } catch (error) {
    console.error("Error retrieving setting from database", error);
    return null;
  }
};

export const upsertSetting = async (key, value) => {
  try {
    let { error } = await supabase.from("settings").upsert(
      {
        key,
        value,
        tenant_id: getActiveTenantId(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "tenant_id,key" }
    );
    if (error) throw error;
    return true;
  } catch (error) {
    console.error("Error saving setting in database", error);
    return false;
  }
};

export const getDefaultPrices = async () => {
  const value = await getSetting(DEFAULT_PRICES_KEY);
  return Array.isArray(value) ? value : [];
};

export const saveDefaultPrices = async (prices) =>
  upsertSetting(DEFAULT_PRICES_KEY, prices);

export const getStudioFee = async () => {
  const value = await getSetting(STUDIO_FEE_KEY);
  const fee = Number(value);
  return isNaN(fee) ? 0 : fee;
};

export const saveStudioFee = async (fee) =>
  upsertSetting(STUDIO_FEE_KEY, Number(fee) || 0);

export const getTimezone = async () => {
  const value = await getSetting(TIMEZONE_KEY);
  return typeof value === "string" && value.trim() ? value : DEFAULT_TIMEZONE;
};

export const saveTimezone = async (timezone) =>
  upsertSetting(TIMEZONE_KEY, timezone || DEFAULT_TIMEZONE);

export const getChecklistDismissed = async () =>
  (await getSetting(CHECKLIST_DISMISSED_KEY)) === true;

export const saveChecklistDismissed = async (dismissed) =>
  upsertSetting(CHECKLIST_DISMISSED_KEY, !!dismissed);

export const getPeriodClassesMode = async () => {
  const value = await getSetting(PERIOD_CLASSES_KEY);
  return PERIOD_CLASSES_OPTIONS.some((option) => option.value === value)
    ? value
    : DEFAULT_PERIOD_CLASSES;
};

export const savePeriodClassesMode = async (mode) =>
  upsertSetting(PERIOD_CLASSES_KEY, mode || DEFAULT_PERIOD_CLASSES);

// Booking classes with a limit. Read by booking_rules() (migration 033),
// which has the same defaults. cancel_hours: until when a student can
// cancel and get the class back. days_ahead: how early students can book by
// themselves; staff can book any scheduled date.
export const DEFAULT_BOOKING_RULES = { cancel_hours: 12, days_ahead: 30 };

export const getBookingRules = async () => {
  const value = await getSetting(BOOKING_RULES_KEY);
  return { ...DEFAULT_BOOKING_RULES, ...(value && typeof value === "object" ? value : {}) };
};

const wholeNumber = (value, fallback, min, max) => {
  const number = Math.round(Number(value));
  return value === "" || !Number.isFinite(number) ? fallback : Math.min(Math.max(number, min), max);
};

export const cleanBookingRules = ({ cancel_hours, days_ahead }) => ({
  cancel_hours: wholeNumber(cancel_hours, DEFAULT_BOOKING_RULES.cancel_hours, 0, 168),
  days_ahead: wholeNumber(days_ahead, DEFAULT_BOOKING_RULES.days_ahead, 1, 365),
});

export const saveBookingRules = async (rules) =>
  upsertSetting(BOOKING_RULES_KEY, cleanBookingRules(rules));

// Automatic monthly periods (Studio and Pro Studio). Read by the hourly
// auto_create_periods() job (migration 020): on or after `day` of the
// month, in the studio's timezone, next month's period is created.
export const PERIOD_AUTO_CREATE_PLANS = ["studio", "pro studio"];

export const DEFAULT_PERIOD_AUTO_CREATE = {
  enabled: false,
  day: 25,
  name_format: "month_year",
};

export const PERIOD_NAME_FORMATS = ["month_year", "short_month_year", "year_month"];

// November 2026 in each format, as auto_period_name() (migration 030)
// writes it: in the studio's country's language, not the reader's.
const PERIOD_NAME_EXAMPLES = {
  us: { month_year: "November 2026", short_month_year: "Nov 2026", year_month: "2026-11" },
  sv: { month_year: "Noviembre 2026", short_month_year: "Nov 2026", year_month: "2026-11" },
};

export const periodNameExample = (format, market) =>
  (PERIOD_NAME_EXAMPLES[market] ?? PERIOD_NAME_EXAMPLES.us)[format];

export const PERIOD_AUTO_CREATE_DAY_OPTIONS = Array.from({ length: 28 }, (_, i) => ({
  value: String(i + 1),
  label: String(i + 1),
}));

export const getPeriodAutoCreate = async () => {
  const value = await getSetting(PERIOD_AUTO_CREATE_KEY);
  return { ...DEFAULT_PERIOD_AUTO_CREATE, ...(value && typeof value === "object" ? value : {}) };
};

export const savePeriodAutoCreate = async ({ enabled, day, name_format }) =>
  upsertSetting(PERIOD_AUTO_CREATE_KEY, {
    enabled: !!enabled,
    day: Math.min(Math.max(Number(day) || DEFAULT_PERIOD_AUTO_CREATE.day, 1), 28),
    name_format: name_format || DEFAULT_PERIOD_AUTO_CREATE.name_format,
  });
