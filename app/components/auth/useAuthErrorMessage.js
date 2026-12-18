"use client";
import { useTranslations } from "next-intl";

// Supabase Auth errors come back in English. Known codes get our own
// wording in the page's language; anything else falls back to Supabase's
// message (English), behind a translated lead-in.
export function useAuthErrorMessage() {
  const t = useTranslations("auth.supabaseErrors");
  return (error) => {
    if (!error) return null;
    if (error.code && t.has(error.code)) return t(error.code);
    return t("fallback", { message: error.message ?? "" });
  };
}
