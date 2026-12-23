// Markets (countries) and languages. Backlog 007 + 008.
//
// The two are independent:
//   - A studio's market (`tenant.market`, picked at onboarding, fixed)
//     sets payments: Stripe or Wompi, the payment methods, the default
//     timezone.
//   - A person's language (`profiles.locale`, mirrored in the NEXT_LOCALE
//     cookie) sets the text. Signed out, or before choosing, the host
//     decides, and Spanish / El Salvador is the default (2026-12-21):
//     only an `en.` host is English.
//
// Local dev: http://localhost:3000 is Spanish, http://en.localhost:3000
// English (browsers resolve *.localhost to this machine). DEFAULT_MARKET
// (server env) changes the default for other hosts: the tests set "us".
// MARKET_OVERRIDE forces one market for every host. A chosen language
// (the cookie) always wins.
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
    paymentMethods: ["Card", "Cash", "Bank Transfer", "Wompi", "N1co", "Gift Certificate"],
  },
};

// El Salvador is the main market; the US is offered later (onboarding
// shows it disabled).
export const DEFAULT_MARKET = "sv";

export const LOCALES = ["en", "es"];

export const isLocale = (value) => LOCALES.includes(value);

// Holds the person's language; set by useSetLocale (client) and read by
// i18n/request.js on every request.
export const LOCALE_COOKIE = "NEXT_LOCALE";

export const marketFromHost = (host, override, fallback = DEFAULT_MARKET) => {
  if (override && MARKETS[override]) return override;
  const hostname = String(host || "").split(":")[0].toLowerCase();
  if (hostname.endsWith(".sv") || hostname === "sv.localhost" || hostname.startsWith("sv.")) {
    return "sv";
  }
  if (hostname === "en.localhost" || hostname.startsWith("en.")) return "us";
  return MARKETS[fallback] ? fallback : DEFAULT_MARKET;
};

// The language a request is in: the person's choice, then the domain.
export const localeFor = ({ cookie, host, override, fallback }) =>
  isLocale(cookie) ? cookie : MARKETS[marketFromHost(host, override, fallback)].locale;

// The market whose default language this is. Only a default (e.g. the
// country pre-selected at onboarding): a studio's market is
// tenant.market, whatever language its people use.
export const marketForLocale = (locale) =>
  Object.keys(MARKETS).find((key) => MARKETS[key].locale === locale) ?? DEFAULT_MARKET;

// "es" → "es-SV", for Intl formatters (dates, money, times).
export const intlLocaleFor = (locale) =>
  Object.values(MARKETS).find((m) => m.locale === locale)?.intlLocale ?? "en-US";
