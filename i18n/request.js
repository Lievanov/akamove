import { headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { MARKETS, marketFromHost } from "@/lib/market";

// next-intl without i18n routing: no /es URL prefix, the locale comes
// from the request's host (see lib/market.js).
export default getRequestConfig(async () => {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") || requestHeaders.get("host");
  const market = marketFromHost(host, process.env.MARKET_OVERRIDE);
  const { locale, timeZone } = MARKETS[market];

  return {
    locale,
    timeZone,
    messages: (await import(`../messages/${locale}.json`)).default,
  };
});
