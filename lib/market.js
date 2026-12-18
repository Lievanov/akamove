// Which market (and so which language) a request belongs to. Backlog 007.
//
// The domain decides: a `.sv` host is the El Salvador market (Spanish),
// anything else is the US market (English). There is no per-user
// language: every role in an `sv` studio sees Spanish.
//
// Local dev: open http://sv.localhost:3000 for Spanish (browsers resolve
// *.localhost to this machine), or set MARKET_OVERRIDE=sv to force one
// market for every host (e.g. in tests).
//
// Plain JS with no imports, so client components and scripts can use it.

export const MARKETS = {
  us: { locale: "en", intlLocale: "en-US", timeZone: "America/Indiana/Indianapolis", currency: "USD" },
  sv: { locale: "es", intlLocale: "es-SV", timeZone: "America/El_Salvador", currency: "USD" },
};

export const DEFAULT_MARKET = "us";

export const LOCALES = Object.values(MARKETS).map((m) => m.locale);

export const marketFromHost = (host, override) => {
  if (override && MARKETS[override]) return override;
  const hostname = String(host || "").split(":")[0].toLowerCase();
  if (hostname.endsWith(".sv") || hostname === "sv.localhost" || hostname.startsWith("sv.")) {
    return "sv";
  }
  return DEFAULT_MARKET;
};

// "es" → "es-SV", for Intl formatters (dates, money, times).
export const intlLocaleFor = (locale) =>
  Object.values(MARKETS).find((m) => m.locale === locale)?.intlLocale ?? "en-US";
