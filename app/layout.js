import { Public_Sans } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import "./globals.css";

// RitmoPass type (DESIGN.md): Public Sans (SIL Open Font License) for
// everything; headlines use it at heavier weights through font-display.
const publicSans = Public_Sans({
  weight: ["400", "500", "600", "700", "800"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sans",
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
      <body className={publicSans.variable}>
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
