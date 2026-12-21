// Markets (countries) and languages. Backlog 007 + 008.
//
// The two are independent:
//   - A studio's market (`tenant.market`, picked at onboarding, fixed)
//     sets payments: Stripe or Wompi, the payment methods, the default
//     timezone.
//   - A person's language (`profiles.locale`, mirrored in the NEXT_LOCALE
//     cookie) sets the text. Signed out, or before choosing, the domain
//     decides: a `.sv` host is Spanish, anything else English.
//
// Local dev: open http://sv.localhost:3000 for Spanish (browsers resolve
// *.localhost to this machine), or set MARKET_OVERRIDE=sv to make every
// host default to Spanish. A chosen language (the cookie) still wins.
//
// Plain JS with no imports, so client components and scripts can use it.

// paymentMethods: what staff can pick when recording a payment or a pass
// sale. Stored as these English names; labels live in messages
// (paymentMethods.*). Older rows may hold a method from the other list.
export const MARKETS = {
  us: {
    locale: "en",
    intlLocale: "en-US",
    timeZone: "America/Indiana/Indianapolis",
    currency: "USD",
    paymentMethods: ["Card", "Cash", "Venmo", "Groupon", "Gift Certificate"],
  },
  sv: {
    locale: "es",
    intlLocale: "es-SV",
    timeZone: "America/El_Salvador",
    currency: "USD",
    paymentMethods: ["Card", "Cash", "Bank Transfer", "Wompi", "Gift Certificate"],
  },
};

export const DEFAULT_MARKET = "us";

export const LOCALES = ["en", "es"];

export const isLocale = (value) => LOCALES.includes(value);

// Holds the person's language; set by useSetLocale (client) and read by
// i18n/request.js on every request.
export const LOCALE_COOKIE = "NEXT_LOCALE";

export const marketFromHost = (host, override) => {
  if (override && MARKETS[override]) return override;
  const hostname = String(host || "").split(":")[0].toLowerCase();
  if (hostname.endsWith(".sv") || hostname === "sv.localhost" || hostname.startsWith("sv.")) {
    return "sv";
  }
  return DEFAULT_MARKET;
};

// The language a request is in: the person's choice, then the domain.
export const localeFor = ({ cookie, host, override }) =>
  isLocale(cookie) ? cookie : MARKETS[marketFromHost(host, override)].locale;

// The market whose default language this is. Only a default (e.g. the
// country pre-selected at onboarding): a studio's market is
// tenant.market, whatever language its people use.
export const marketForLocale = (locale) =>
  Object.keys(MARKETS).find((key) => MARKETS[key].locale === locale) ?? DEFAULT_MARKET;

// "es" → "es-SV", for Intl formatters (dates, money, times).
export const intlLocaleFor = (locale) =>
  Object.values(MARKETS).find((m) => m.locale === locale)?.intlLocale ?? "en-US";
