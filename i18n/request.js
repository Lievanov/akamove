import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { LOCALE_COOKIE, MARKETS, isLocale, localeFor, marketFromHost } from "@/lib/market";

// next-intl without i18n routing: no /es URL prefix. The locale is the
// person's choice (NEXT_LOCALE cookie, backlog 008), else the request's
// host (see lib/market.js).
// Emails pass a locale of their own: getTranslations({ locale, … }).
export default getRequestConfig(async ({ locale: requested }) => {
  const [requestHeaders, requestCookies] = await Promise.all([headers(), cookies()]);
  const host = requestHeaders.get("x-forwarded-host") || requestHeaders.get("host");
  const override = process.env.MARKET_OVERRIDE;
  const fallback = process.env.DEFAULT_MARKET;
  const locale = isLocale(requested)
    ? requested
    : localeFor({ cookie: requestCookies.get(LOCALE_COOKIE)?.value, host, override, fallback });
  const { timeZone } = MARKETS[marketFromHost(host, override, fallback)];

  return {
    locale,
    timeZone,
    messages: (await import(`../messages/${locale}.json`)).default,
  };
});
