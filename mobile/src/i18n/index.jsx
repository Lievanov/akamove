import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import supabase from "../lib/supabase";
import { formatters } from "../lib/format";
import en from "./en.json";
import es from "./es.json";

// The app's language (backlog 008): the person's saved choice
// (profiles.locale, shared with the dashboard), else this phone's last
// choice, else the phone's language — Spanish unless it's English, since
// El Salvador is the main market. Messages live in en.json / es.json
// (checked by `npm run i18n:check` at the repo root).
export const LOCALES = ["en", "es"];
const MESSAGES = { en, es };
const STORAGE_KEY = "ritmopass.locale";

function deviceLocale() {
  try {
    const tag = Intl.DateTimeFormat().resolvedOptions().locale ?? "";
    return tag.toLowerCase().startsWith("en") ? "en" : "es";
  } catch {
    return "es";
  }
}

function storedLocale() {
  try {
    const value = globalThis.localStorage?.getItem(STORAGE_KEY);
    return LOCALES.includes(value) ? value : null;
  } catch {
    return null;
  }
}

const lookup = (messages, key) => key.split(".").reduce((node, part) => node?.[part], messages);

// t("home.hi", { name }) — `{name}` placeholders; a message that's an
// object { one, other } is picked by `count`.
function translator(locale) {
  return (key, vars = {}) => {
    let message = lookup(MESSAGES[locale], key) ?? lookup(MESSAGES.en, key);
    if (message && typeof message === "object") {
      message = vars.count === 1 && message.one ? message.one : message.other;
    }
    if (typeof message !== "string") return key;
    return message.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match));
  };
}

const LocaleContext = createContext(null);

export function LocaleProvider({ children }) {
  const [locale, setLocaleState] = useState(() => storedLocale() ?? deviceLocale());

  const remember = useCallback((value) => {
    setLocaleState(value);
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, value);
    } catch {}
  }, []);

  // An explicit choice: kept on this phone and, signed in, saved to the
  // account (and its auth metadata, which picks the email language).
  const setLocale = useCallback(
    async (value) => {
      if (!LOCALES.includes(value)) return;
      remember(value);
      const { data } = await supabase.auth.getSession();
      const userId = data.session?.user?.id;
      if (!userId) return;
      const { error } = await supabase.from("profiles").update({ locale: value }).eq("id", userId);
      if (error) console.error("Error saving language", error);
      await supabase.auth.updateUser({ data: { locale: value } }).catch(() => {});
    },
    [remember]
  );

  const value = useMemo(
    () => ({ locale, setLocale, remember, t: translator(locale), format: formatters(locale) }),
    [locale, setLocale, remember]
  );
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export const useI18n = () => useContext(LocaleContext);

// After sign-in, a language saved on the account wins (set on the web or
// another phone). Nothing is saved until the person picks one.
export function useLocaleSync(userId) {
  const { remember } = useI18n();
  useEffect(() => {
    if (!userId) return;
    let active = true;
    supabase
      .from("profiles")
      .select("locale")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data }) => {
        if (active && LOCALES.includes(data?.locale)) remember(data.locale);
      });
    return () => {
      active = false;
    };
  }, [userId, remember]);
}
