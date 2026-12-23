"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  getDefaultPrices,
  saveDefaultPrices,
  getStudioFee,
  saveStudioFee,
  getTimezone,
  saveTimezone,
  DEFAULT_TIMEZONE,
  getPeriodClassesMode,
  savePeriodClassesMode,
  DEFAULT_PERIOD_CLASSES,
  PERIOD_CLASSES_OPTIONS,
  getBookingRules,
  saveBookingRules,
  cleanBookingRules,
  DEFAULT_BOOKING_RULES,
  getPeriodAutoCreate,
  savePeriodAutoCreate,
  DEFAULT_PERIOD_AUTO_CREATE,
  PERIOD_AUTO_CREATE_PLANS,
  PERIOD_AUTO_CREATE_DAY_OPTIONS,
  PERIOD_NAME_FORMATS,
  periodNameExample,
} from "@/api/settings/settings";
import { useTimezoneOptions } from "@/app/components/utils/useTimezoneOptions";
import Loading from "@/app/components/Loading";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { Toast } from "@/app/components/ui/Toast";
import { Button, buttonVariants } from "@/app/components/ui/Button";
import { Input } from "@/app/components/ui/Input";
import { Select } from "@/app/components/ui/Select";
import { Checkbox } from "@/app/components/ui/Checkbox";
import { Alert } from "@/app/components/ui/Alert";
import { useActiveTenant } from "@/app/context/TenantContext";
import PriceListEditor from "@/app/components/ui/PriceListEditor";
import { useOnboarding, usePageTour } from "@/app/context/OnboardingContext";
import { TOURS } from "@/app/components/onboarding/tours";
import SettingsTabs from "@/app/components/membership/SettingsTabs";
import LanguageSelect from "@/app/components/LanguageSelect";

function Settings() {
  const t = useTranslations("settings");
  const tc = useTranslations("common");
  const tModes = useTranslations("periodClassesModes");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [prices, setPrices] = useState([]);
  const [studioFee, setStudioFee] = useState("");
  const [timezone, setTimezone] = useState(DEFAULT_TIMEZONE);
  const timezoneOptions = useTimezoneOptions();
  const [periodClassesMode, setPeriodClassesMode] = useState(DEFAULT_PERIOD_CLASSES);
  const [bookingRules, setBookingRules] = useState(DEFAULT_BOOKING_RULES);
  const [autoCreate, setAutoCreate] = useState(DEFAULT_PERIOD_AUTO_CREATE);
  const { activeTenant } = useActiveTenant() ?? {};
  const autoCreateAllowed = PERIOD_AUTO_CREATE_PLANS.includes(activeTenant?.plan);
  const updateAutoCreate = (field, value) =>
    setAutoCreate((prev) => ({ ...prev, [field]: value }));
  const [alert, setAlert] = useState({ text: "", severity: "" });
  const refreshSetup = useOnboarding()?.refreshSetup;
  usePageTour(TOURS.settings, { ready: !loading });

  useEffect(() => {
    // Only the latest load fills the form, never over what's being typed.
    let current = true;
    Promise.all([
      getDefaultPrices(),
      getStudioFee(),
      getTimezone(),
      getPeriodClassesMode(),
      getBookingRules(),
      getPeriodAutoCreate(),
    ]).then(([defaultPrices, fee, zone, classesMode, rules, auto]) => {
      if (!current) return;
      setPrices(defaultPrices);
      setStudioFee(String(fee));
      setTimezone(zone);
      setPeriodClassesMode(classesMode);
      setBookingRules(rules);
      setAutoCreate(auto);
      setLoading(false);
    });
    return () => {
      current = false;
    };
  }, []);

  const handleSave = async () => {
    const cleanedPrices = prices
      .map(Number)
      .filter((price) => !isNaN(price) && price > 0);

    const cleanedFee = Math.max(Number(studioFee) || 0, 0);

    setSaving(true);
    const results = await Promise.all([
      saveDefaultPrices(cleanedPrices),
      saveStudioFee(cleanedFee),
      saveTimezone(timezone),
      savePeriodClassesMode(periodClassesMode),
      saveBookingRules(bookingRules),
      savePeriodAutoCreate(autoCreate),
    ]);
    if (results.every(Boolean)) {
      setPrices(cleanedPrices);
      setStudioFee(String(cleanedFee));
      setBookingRules(cleanBookingRules(bookingRules));
      setAlert({ text: t("saved"), severity: "success" });
      refreshSetup?.();
    } else {
      setAlert({
        text: t("saveFailed"),
        severity: "error",
      });
    }
    setSaving(false);
  };

  if (loading) return <Loading variant="form-page" />;

  return (
    <>
      {alert.text && (
        <Toast
          text={alert.text}
          severity={alert.severity}
          duration={5000}
          onExited={() => setAlert({ text: "", severity: "" })}
        />
      )}
      <PageHeader
        title={t("title")}
        actions={
          <Link
            href="/dashboard/settings/team"
            data-tour="settings-team"
            className={buttonVariants({ variant: "outline" })}
          >
            {t("manageTeam")}
          </Link>
        }
      />
      <SettingsTabs />
      <div className="mx-auto max-w-2xl px-4 pb-8">
        {/* Personal, not a studio setting: saves on change, not with
            "Save Settings" (backlog 008). */}
        <section
          aria-labelledby="language-title"
          className="mt-6 rounded-lg border border-brand-dark/10 bg-white p-6 md:mt-10 md:p-8"
        >
          <h2 id="language-title" className="mb-1 text-lg font-semibold text-brand-dark">
            {t("language.title")}
          </h2>
          <p className="mb-3 text-sm text-brand-dark/60">{t("language.body")}</p>
          <div className="max-w-sm">
            <LanguageSelect
              compact
              onSaved={(saved) =>
                !saved && setAlert({ text: t("language.saveFailed"), severity: "error" })
              }
            />
          </div>
        </section>
        <div className="my-6 rounded-lg border border-brand-dark/10 bg-white p-6 md:my-10 md:p-8">
          <div data-tour="settings-prices">
            <h2 className="mb-1 text-lg font-semibold text-brand-dark">
              {t("prices.title")}
            </h2>
            <p className="mb-3 text-sm text-brand-dark/60">{t("prices.body")}</p>
            <PriceListEditor
              prices={prices}
              onChange={setPrices}
              emptyText={t("prices.empty")}
            />
          </div>

          <hr className="my-6 border-brand-dark/10" />

          <div>
            <h2 className="mb-1 text-lg font-semibold text-brand-dark">
              {t("classesMode.title")}
            </h2>
            <p className="mb-3 text-sm text-brand-dark/60">{t("classesMode.body")}</p>
            <div className="max-w-sm">
              <Select
                aria-label={t("classesMode.title")}
                value={periodClassesMode}
                onChange={setPeriodClassesMode}
                options={PERIOD_CLASSES_OPTIONS.map((o) => ({ value: o.value, label: tModes(o.value) }))}
              />
            </div>
          </div>

          <hr className="my-6 border-brand-dark/10" />

          <div>
            <h2 className="mb-1 text-lg font-semibold text-brand-dark">
              {t("autoCreate.title")}
            </h2>
            <p className="mb-3 text-sm text-brand-dark/60">{t("autoCreate.body")}</p>
            {!autoCreateAllowed && (
              <Alert severity="warning" className="mb-3">
                {t("autoCreate.upsell")}{" "}
                <Link
                  href="/dashboard/settings/membership"
                  className="font-semibold underline"
                >
                  {t("seePlans")}
                </Link>
              </Alert>
            )}
            <Checkbox
              label={t("autoCreate.enable")}
              checked={autoCreateAllowed && autoCreate.enabled}
              onCheckedChange={(checked) => updateAutoCreate("enabled", !!checked)}
              disabled={!autoCreateAllowed}
            />
            {autoCreateAllowed && autoCreate.enabled && (
              <div className="mt-4 grid max-w-md grid-cols-1 gap-4 sm:grid-cols-2">
                <Select
                  label={t("autoCreate.day")}
                  value={String(autoCreate.day)}
                  onChange={(v) => updateAutoCreate("day", Number(v))}
                  options={PERIOD_AUTO_CREATE_DAY_OPTIONS}
                />
                <Select
                  label={t("autoCreate.nameFormat")}
                  value={autoCreate.name_format}
                  onChange={(v) => updateAutoCreate("name_format", v)}
                  options={PERIOD_NAME_FORMATS.map((value) => ({
                    value,
                    label: periodNameExample(value, activeTenant?.market),
                  }))}
                />
                <p className="text-xs text-brand-dark/50 sm:col-span-2">
                  {t("autoCreate.hint", { day: autoCreate.day })}
                </p>
              </div>
            )}
          </div>

          <hr className="my-6 border-brand-dark/10" />

          <div>
            <h2 className="mb-1 text-lg font-semibold text-brand-dark">{t("booking.title")}</h2>
            <p className="mb-3 text-sm text-brand-dark/60">{t("booking.body")}</p>
            <div className="grid max-w-md grid-cols-1 gap-4 sm:grid-cols-2">
              {["cancel_hours", "days_ahead"].map((field) => (
                <div key={field}>
                  <label
                    htmlFor={`booking-${field}`}
                    className="mb-1 block text-sm font-medium text-brand-dark"
                  >
                    {t(`booking.${field}`)}
                  </label>
                  <Input
                    id={`booking-${field}`}
                    type="number"
                    min={field === "cancel_hours" ? "0" : "1"}
                    step="1"
                    value={bookingRules[field]}
                    onChange={(e) => setBookingRules((prev) => ({ ...prev, [field]: e.target.value }))}
                  />
                  <p className="mt-1 text-xs text-brand-dark/60">{t(`booking.${field}_hint`)}</p>
                </div>
              ))}
            </div>
          </div>

          <hr className="my-6 border-brand-dark/10" />

          <div data-tour="settings-fee">
            <h2 className="mb-1 text-lg font-semibold text-brand-dark">
              {t("fee.title")}
            </h2>
            <p className="mb-3 text-sm text-brand-dark/60">{t("fee.body")}</p>
            <div className="max-w-xs">
              <Input
                aria-label={t("fee.title")}
                type="number"
                value={studioFee}
                onChange={(e) => setStudioFee(e.target.value)}
                step="0.01"
                min="0"
                prefix="$"
              />
            </div>
          </div>

          <hr className="my-6 border-brand-dark/10" />

          <div data-tour="settings-timezone">
            <h2 className="mb-1 text-lg font-semibold text-brand-dark">
              {t("timezone.title")}
            </h2>
            <p className="mb-3 text-sm text-brand-dark/60">{t("timezone.body")}</p>
            <div className="max-w-sm">
              <Select
                aria-label={t("timezone.title")}
                value={timezone}
                onChange={setTimezone}
                options={timezoneOptions}
              />
            </div>
          </div>

          <div className="mt-6 flex justify-end">
            <Button onClick={handleSave} disabled={saving}>
              {saving ? tc("saving") : t("save")}
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}

export default Settings;
