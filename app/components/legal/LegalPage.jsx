import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Wordmark } from "@/app/components/brand/Wordmark";
import { Alert } from "@/app/components/ui/Alert";
import { formatLongDate } from "@/app/components/utils/utils";

// The privacy policy and the terms. Long text lives in one file per page
// (privacy.js, terms.js: { en, es } → [{ title, body: [paragraph | [list]] }]),
// not in messages/.
//
// The draft notice shows until NEXT_PUBLIC_LEGAL_REVIEWED=1. Who we are
// and how to write to us come from NEXT_PUBLIC_LEGAL_NAME and
// NEXT_PUBLIC_SUPPORT_EMAIL, and are left out while they're not set.
export default async function LegalPage({ page, content, updated }) {
  const [locale, t] = await Promise.all([getLocale(), getTranslations("legal")]);
  const sections = content[locale] ?? content.es;
  const email = process.env.NEXT_PUBLIC_SUPPORT_EMAIL;
  const name = process.env.NEXT_PUBLIC_LEGAL_NAME;
  return (
    <main className="mx-auto max-w-2xl px-4 py-10 text-brand-dark">
      <Link href="/" aria-label={t("home")}>
        <Wordmark />
      </Link>
      <h1 className="mt-8 text-3xl font-bold">{t(page)}</h1>
      <p className="mt-2 text-sm text-brand-dark/70">
        {t("updated", { date: formatLongDate(updated, locale) })}
      </p>
      {process.env.NEXT_PUBLIC_LEGAL_REVIEWED !== "1" && (
        <Alert severity="warning" className="mt-6">
          {t("draft")}
        </Alert>
      )}
      {sections.map((section) => (
        <section key={section.title} className="mt-8">
          <h2 className="text-xl font-semibold">{section.title}</h2>
          {section.body.map((block, i) =>
            Array.isArray(block) ? (
              <ul key={i} className="mt-3 list-disc space-y-1.5 pl-5">
                {block.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : (
              <p key={i} className="mt-3 leading-relaxed">
                {block}
              </p>
            )
          )}
        </section>
      ))}
      {(email || name) && (
        <section className="mt-8">
          <h2 className="text-xl font-semibold">{t("contact")}</h2>
          {name && <p className="mt-3">{name}</p>}
          {email && <p className="mt-3">{t("contactBody", { email })}</p>}
        </section>
      )}
      <nav className="mt-12 flex gap-6 border-t border-brand-dark/10 pt-6 text-sm">
        {["terms", "privacy"].map((other) => (
          <Link key={other} href={`/${other}`} className="underline-offset-4 hover:underline">
            {t(other)}
          </Link>
        ))}
      </nav>
    </main>
  );
}
