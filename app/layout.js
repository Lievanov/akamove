import { Source_Sans_3, Fraunces } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import "./globals.css";

const sourceSans = Source_Sans_3({
  weight: ["300", "400", "500", "600", "700"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sans",
});

const fraunces = Fraunces({
  weight: ["400", "500", "600"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-display",
});

export async function generateMetadata() {
  const t = await getTranslations("metadata");
  return { title: "RitmoPass", description: t("description") };
}

// The locale comes from the host (i18n/request.js, lib/market.js); the
// provider hands it, the messages and the time zone to client components.
export default async function RootLayout({ children }) {
  const locale = await getLocale();
  return (
    <html lang={locale}>
      <body className={`${sourceSans.variable} ${fraunces.variable}`}>
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
