"use client";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Select } from "@/app/components/ui/Select";
import { useSetLocale } from "@/app/components/utils/useLocaleChoice";

// Language names are shown in their own language, so anyone can find theirs.
export const LANGUAGE_OPTIONS = [
  { value: "en", label: "English" },
  { value: "es", label: "Español" },
];

// The person's language (backlog 008): switches the page at once and
// saves it to their profile. `compact` (the staff sidebar) drops the
// visible label.
function LanguageSelect({ compact = false, onSaved }) {
  const t = useTranslations("language");
  const locale = useLocale();
  const setLocale = useSetLocale();
  const [saving, setSaving] = useState(false);

  const change = async (value) => {
    if (value === locale) return;
    setSaving(true);
    const saved = await setLocale(value);
    setSaving(false);
    onSaved?.(saved);
  };

  return (
    <Select
      label={compact ? undefined : t("label")}
      aria-label={t("label")}
      value={locale}
      onChange={change}
      options={LANGUAGE_OPTIONS}
      disabled={saving}
    />
  );
}

export default LanguageSelect;
