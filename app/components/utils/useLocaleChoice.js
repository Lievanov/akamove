"use client";
import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { getUser } from "@/lib/supabase/client";
import { getProfileLocale, saveProfileLocale } from "@/api/profiles/profiles";
import { LOCALE_COOKIE, isLocale } from "@/lib/market";

// A person's language (backlog 008) lives in profiles.locale and, so the
// server renders in it, in the NEXT_LOCALE cookie (read by
// i18n/request.js). The cookie stays after sign-out: the device keeps the
// last language, like the signed-out EN/ES switch.

const ONE_YEAR = 60 * 60 * 24 * 365;

export const writeLocaleCookie = (locale) => {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${ONE_YEAR}; samesite=lax`;
};

// → setLocale(locale, { save }) : switches the page now; `save` (default
// true) also stores it on the signed-in person's profile. Resolves to
// false if saving failed (the page still switches).
export function useSetLocale() {
  const router = useRouter();
  const current = useLocale();
  return useCallback(
    async (locale, { save = true } = {}) => {
      if (!isLocale(locale)) return false;
      writeLocaleCookie(locale);
      let saved = true;
      if (save) {
        const user = await getUser();
        saved = user?.id ? await saveProfileLocale(user.id, locale) : false;
      }
      if (locale !== current) router.refresh();
      return saved;
    },
    [router, current]
  );
}

// Once per signed-in page load: a saved language wins over the cookie
// (another device, or the domain's default). With none saved yet (never
// chosen), the page keeps following the cookie or the domain; a language
// is only saved when the person picks one (onboarding, Settings, the
// staff sidebar).
export function useLocaleSync(userId) {
  const router = useRouter();
  const current = useLocale();
  const done = useRef(false);
  useEffect(() => {
    if (!userId || done.current) return;
    done.current = true;
    (async () => {
      const saved = await getProfileLocale(userId);
      if (!saved) return;
      if (saved !== current) {
        writeLocaleCookie(saved);
        router.refresh();
      }
    })();
  }, [userId, current, router]);
}
