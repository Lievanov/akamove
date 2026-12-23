"use client";
import { useState } from "react";
import { Wordmark } from "@/app/components/brand/Wordmark";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Menu, X } from "lucide-react";
import { Button } from "@/app/components/ui/Button";
import GoogleOAuth from "./oauth/GoogleOAuth";
import { useSetLocale } from "./utils/useLocaleChoice";
import { LOCALES } from "@/lib/market";

const navLinks = [
  { key: "features", href: "#how" },
  { key: "pricing", href: "#pricing" },
];

// Signed-out EN/ES switch (backlog 008): remembered on this device
// (cookie), not saved to an account.
function LocaleSwitch() {
  const t = useTranslations("landing.nav");
  const locale = useLocale();
  const setLocale = useSetLocale();
  return (
    <div role="group" aria-label={t("language")} className="flex items-center rounded-md border border-brand-dark/15 p-0.5 text-xs font-semibold">
      {LOCALES.map((value) => (
        <button
          key={value}
          type="button"
          lang={value}
          aria-pressed={locale === value}
          aria-label={value === "es" ? "Español" : "English"}
          onClick={() => setLocale(value, { save: false })}
          className={`rounded px-2 py-1 uppercase focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-vermilion ${
            locale === value ? "bg-brand-dark text-white" : "text-brand-dark/60 hover:text-brand-dark"
          }`}
        >
          {value}
        </button>
      ))}
    </div>
  );
}

function ResponsiveAppBar() {
  const router = useRouter();
  const t = useTranslations("landing");
  const [menuOpen, setMenuOpen] = useState(false);
  const startFree = () => router.push("/login?mode=signup");

  return (
    <header className="sticky top-0 z-40 border-b border-brand-dark/10 bg-white/90 backdrop-blur supports-[backdrop-filter]:bg-white/75">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <div className="flex items-center gap-6">
          <Link href="/" rel="home" className="rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-vermilion">
            <Wordmark size="lg" />
          </Link>
          <nav className="hidden md:flex md:items-center md:gap-1">
            {navLinks.map((link) => (
              <a
                key={link.key}
                href={link.href}
                className="rounded-md px-3 py-2 text-sm font-medium text-brand-dark/70 hover:bg-brand-dark/5 hover:text-brand-dark"
              >
                {t(`nav.${link.key}`)}
              </a>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <LocaleSwitch />
          <div className="hidden md:block">
            <GoogleOAuth variant="ghost" size="sm" />
          </div>
          <Button size="sm" onClick={startFree} className="hidden sm:inline-flex">
            {t("startFree")}
          </Button>
          <button
            type="button"
            className="md:hidden"
            aria-label={t("nav.toggleMenu")}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav className="border-t border-brand-dark/10 px-4 py-2 md:hidden">
          {navLinks.map((link) => (
            <a
              key={link.key}
              href={link.href}
              onClick={() => setMenuOpen(false)}
              className="block w-full rounded-md px-3 py-2 text-left text-sm text-brand-dark hover:bg-brand-dark/5"
            >
              {t(`nav.${link.key}`)}
            </a>
          ))}
          <div className="mt-2 flex items-center gap-2 px-3 py-2">
            <GoogleOAuth variant="ghost" size="sm" />
            <Button
              size="sm"
              onClick={() => {
                setMenuOpen(false);
                startFree();
              }}
            >
              {t("startFree")}
            </Button>
          </div>
        </nav>
      )}
    </header>
  );
}

export default ResponsiveAppBar;
