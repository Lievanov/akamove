"use client";
import { useEffect, useState } from "react";
import { Wordmark } from "@/app/components/brand/Wordmark";
import { useRouter } from "next/navigation";
import { useForm, Controller } from "react-hook-form";
import { useLocale, useTranslations } from "next-intl";
import { Check, LogOut, Sparkles } from "lucide-react";
import supabase, { getUser } from "@/lib/supabase/client";
import {
  getUserTenants,
  createTenantAndBecomeAdmin,
  hasUsedTrial,
} from "@/api/tenant/tenant";
import { saveTimezone, guessTimezone } from "@/api/settings/settings";
import { useTimezoneOptions } from "@/app/components/utils/useTimezoneOptions";
import { createLocation } from "@/api/location/location";
import { startCheckout } from "@/api/billing/billing";
import { DEFAULT_MARKET, MARKETS } from "@/lib/market";
import { planPrice } from "@/lib/billing/catalog.mjs";
import { WOMPI_MAX_LINK_AMOUNT, overWompiLimit } from "@/lib/wompi/billing";
import LanguageSelect from "@/app/components/LanguageSelect";
import { useLocaleSync, writeLocaleCookie } from "@/app/components/utils/useLocaleChoice";
import { saveProfileLocale } from "@/api/profiles/profiles";
import IntervalToggle from "@/app/components/membership/IntervalToggle";
import { usePlans, usePricingTiers } from "@/app/components/membership/usePlans";
import LoadingScreen from "@/app/components/LoadingScreen";
import { Toast } from "@/app/components/ui/Toast";
import { Button } from "@/app/components/ui/Button";
import TextInput from "@/app/components/ui/TextInput";
import { Switch } from "@/app/components/ui/Switch";
import { Select } from "@/app/components/ui/Select";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogActions,
} from "@/app/components/ui/Dialog";
import { cn } from "@/app/components/ui/utils/cn";

// Keep in sync with v_trial_days in create_tenant_and_admin (migration 011).
const TRIAL_DAYS = 14;

function CreateTenant() {
  const router = useRouter();
  const t = useTranslations("onboarding");
  // The studio's country (backlog 008): picked here, fixed after. It sets
  // payments (Stripe or Wompi) and the default timezone. El Salvador is
  // the main market; the US shows but is disabled for now (2026-12-21).
  // The language is a separate choice.
  const pageLocale = useLocale();
  const [market, setMarket] = useState(DEFAULT_MARKET);
  const [userId, setUserId] = useState(null);
  useLocaleSync(userId);
  const tErrors = useTranslations("tenantErrors");
  const tPricing = useTranslations("pricing");
  const timezoneOptions = useTimezoneOptions();
  // Self-serve signup only offers the three plans a studio can pick
  // itself — "Serious Business" is a sales-contact tier. The plans are
  // built from the marketing page's pricing tiers and the billing
  // catalog, so prices and copy match the public site and Stripe.
  const { plans: SIGNUP_PLANS, intervalPrice } = usePlans(market);
  const pricingTiers = usePricingTiers(market);
  // The trial is Pro Studio, so list every feature it unlocks outright
  // instead of Pro's "Everything in Studio" shorthand.
  const trialTierIndex = pricingTiers.findIndex((tier) => tier.id === "proStudio");
  const TRIAL_TIER = pricingTiers[trialTierIndex];
  const TRIAL_FEATURES = pricingTiers
    .slice(0, trialTierIndex + 1)
    .flatMap((tier) => tier.featureKeys.map((key, i) => ({ key, label: tier.features[i] })))
    .filter((feature) => !feature.key.startsWith("everythingIn"));
  const [checkingAccess, setCheckingAccess] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [alert, setAlert] = useState({ text: "", severity: "" });
  const [userEmail, setUserEmail] = useState("");
  const [staffDialogOpen, setStaffDialogOpen] = useState(false);
  const [trialUsed, setTrialUsed] = useState(false);
  const [showCodeInput, setShowCodeInput] = useState(false);
  // sv studios prepay through Wompi: yearly is the default there.
  const [interval, setBillingInterval] = useState(market === "sv" ? "year" : "month");
  // Pro Studio's yearly price is over what Wompi takes in one payment, so
  // in El Salvador that plan is offered monthly whatever the switch says.
  const monthlyOnly = (plan) => market === "sv" && overWompiLimit(planPrice(plan, "year", market) ?? 0);
  const intervalFor = (plan) => (monthlyOnly(plan) ? "month" : interval);

  const {
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm({
    defaultValues: {
      plan: "starter",
      pickPlan: false,
      trialCode: "",
      timezone: market === "sv" ? MARKETS.sv.timeZone : guessTimezone(),
      locationName: "",
      locationAddress: "",
    },
  });

  // One trial per user — someone who already had one goes straight to
  // the plan picker.
  const startingTrial = !trialUsed && !watch("pickPlan");
  // A paid plan without the trial is paid for on the next screen (Stripe
  // Checkout); the studio starts on Starter until that payment lands.
  const payingNow = !startingTrial && watch("plan") !== "starter";

  useEffect(() => {
    let isActive = true;
    const checkAccess = async () => {
      const user = await getUser();
      if (!user?.id) {
        router.replace("/");
        return;
      }
      setUserEmail(user.email ?? "");
      setUserId(user.id);

      // Already onboarded — nothing to do here.
      const tenants = await getUserTenants(user.id);
      if (tenants.length > 0) {
        router.replace("/dashboard");
        return;
      }

      const usedTrial = await hasUsedTrial(user.id);

      if (isActive) {
        setTrialUsed(usedTrial);
        setCheckingAccess(false);
      }
    };

    checkAccess();

    return () => {
      isActive = false;
    };
  }, [router]);

  const onSubmit = async (data) => {
    setSubmitting(true);
    const { tenant, error } = await createTenantAndBecomeAdmin(
      data.name,
      startingTrial
        ? { trial: true, trialCode: showCodeInput ? data.trialCode : null, market }
        : { plan: "starter", market }
    );

    if (!tenant) {
      setSubmitting(false);
      setAlert({ text: tErrors(error), severity: "error" });
      return;
    }

    // Creating the studio confirms the language shown in this step.
    writeLocaleCookie(pageLocale);
    if (userId) saveProfileLocale(userId, pageLocale);

    // The settings/location helpers write to the active tenant, which
    // they read from localStorage (lib/tenant/activeTenant.js) — point it
    // at the new studio first. TenantContext picks the same value up on
    // the dashboard. If either write fails, the dashboard's setup
    // checklist still walks the admin through it, so don't block on it.
    try {
      localStorage.setItem("activeTenant", JSON.stringify({ id: tenant.id, name: tenant.name }));
    } catch {}
    const locationName = data.locationName.trim();
    await Promise.all([
      saveTimezone(data.timezone),
      locationName &&
        createLocation({
          name: locationName,
          address: data.locationAddress.trim(),
          is_active: true,
        }),
    ]);

    // Wompi: the invoice details come first, on the Membership page.
    if (payingNow && market === "sv") {
      const params = new URLSearchParams({ pay: data.plan, interval: intervalFor(data.plan) });
      router.push(`/dashboard/settings/membership?${params}`);
      return;
    }

    if (payingNow) {
      const { data: checkout } = await startCheckout(tenant.id, data.plan, intervalFor(data.plan));
      if (checkout?.url) {
        window.location.assign(checkout.url);
        return;
      }
      // The studio exists (on Starter); Membership lets them retry.
      router.push("/dashboard/settings/membership?checkout=failed");
      return;
    }

    router.push("/dashboard");
  };

  const handleBackToHome = async () => {
    // A logged-in, tenant-less user visiting "/" gets bounced straight
    // back here (see app/page.js) — so "back to home" only makes sense
    // as a real sign-out, not a plain link.
    await supabase.auth.signOut();
    router.push("/");
  };

  if (checkingAccess) return <LoadingScreen />;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between border-b border-brand-dark/10 bg-white px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2">
          <Wordmark size="md" />
        </div>
        <button
          type="button"
          onClick={handleBackToHome}
          className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-brand-dark/60 hover:bg-brand-dark/5 hover:text-brand-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-vermilion"
        >
          <LogOut className="h-4 w-4" />
          {t("notReady")}
        </button>
      </header>

      <div className="mx-auto flex w-full max-w-3xl flex-1 items-center px-4 py-10">
        {alert.text && (
          <Toast
            text={alert.text}
            severity={alert.severity}
            duration={5000}
            onExited={() => setAlert({ text: "", severity: "" })}
          />
        )}
        <div className="w-full rounded-lg border border-brand-dark/10 bg-white p-6 shadow-sm md:p-8">
          <h1 className="text-center text-2xl font-semibold text-brand-dark">
            {t("title")}
          </h1>
          <p className="mt-2 text-center text-sm text-brand-dark/60">
            {t("subtitle")}
          </p>
          <p className="mt-3 text-center text-sm">
            <button
              type="button"
              onClick={() => setStaffDialogOpen(true)}
              className="rounded font-medium text-brand-vermilion-deep underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-vermilion focus-visible:ring-offset-2"
            >
              {t("staffLink")}
            </button>
          </p>
          <form onSubmit={handleSubmit(onSubmit)} className="mt-6">
            <div className="space-y-4 border-t border-brand-dark/10 pt-6">
              <div>
                <h2 className="text-sm font-semibold text-brand-dark">{t("countryTitle")}</h2>
                <p className="mt-0.5 text-xs text-brand-dark/50">{t("countryHint")}</p>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Select
                  label={t("country")}
                  value={market}
                  onChange={(value) => {
                    setMarket(value);
                    // Wompi (El Salvador) is prepaid: yearly first there.
                    setBillingInterval(value === "sv" ? "year" : "month");
                    const guess = guessTimezone();
                    setValue(
                      "timezone",
                      value === "sv"
                        ? MARKETS.sv.timeZone
                        : guess === MARKETS.sv.timeZone
                          ? MARKETS.us.timeZone
                          : guess
                    );
                  }}
                  options={[
                    { value: "sv", label: t("countries.sv") },
                    { value: "us", label: t("countries.usSoon"), disabled: true },
                  ]}
                />
                <div>
                  <LanguageSelect />
                  <p className="mt-1 text-xs text-brand-dark/50">{t("languageHint")}</p>
                </div>
              </div>
            </div>

            <div className="mt-6 border-t border-brand-dark/10 pt-6">
              <TextInput
                property="name"
                label={t("studioName")}
                errors={errors}
                control={control}
                required={t("studioNameRequired")}
                placeholder={t("studioNamePlaceholder")}
              />
            </div>

            <div className="mt-6 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-brand-dark">
                  {t("whereTitle")}
                </h2>
                <p className="mt-0.5 text-xs text-brand-dark/50">
                  {t("whereHint")}
                </p>
              </div>
              <div className="max-w-sm">
                <Select
                  property="timezone"
                  label={t("timezone")}
                  control={control}
                  errors={errors}
                  required={t("timezoneRequired")}
                  options={timezoneOptions}
                />
                <p className="mt-1 text-xs text-brand-dark/50">
                  {t("timezoneHint")}
                </p>
              </div>
              <div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <TextInput
                    property="locationName"
                    label={t("firstLocation")}
                    errors={errors}
                    control={control}
                    placeholder={t("firstLocationPlaceholder")}
                    rules={{
                      validate: (value, values) =>
                        !!value.trim() ||
                        !values.locationAddress.trim() ||
                        t("locationNameRequired"),
                    }}
                  />
                  <TextInput
                    property="locationAddress"
                    label={t("address")}
                    errors={errors}
                    control={control}
                    placeholder={t("addressPlaceholder")}
                    rules={{
                      validate: (value, values) =>
                        !!value.trim() ||
                        !values.locationName.trim() ||
                        t("addressRequired"),
                    }}
                  />
                </div>
                <p className="mt-1 text-xs text-brand-dark/50">
                  {t("locationHint")}
                </p>
              </div>
            </div>

            {!trialUsed && (
              <div className="mt-6">
                {startingTrial && (
                  <div className="rounded-lg border-2 border-brand-vermilion bg-brand-bone/40 p-5">
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-brand-vermilion-deep">
                      <Sparkles className="h-3.5 w-3.5" />
                      {t("trial.free", { days: TRIAL_DAYS })}
                    </p>
                    <h2 className="mt-1 text-lg font-semibold text-brand-dark">
                      {t("trial.title")}
                    </h2>
                    <p className="mt-1 text-sm text-brand-dark/70">
                      {t("trial.body", { days: TRIAL_DAYS })}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {[t("trial.noCard"), TRIAL_TIER.cap, t("trial.nothingToCancel")].map(
                        (pill) => (
                          <span
                            key={pill}
                            className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-brand-dark ring-1 ring-brand-dark/10"
                          >
                            {pill}
                          </span>
                        )
                      )}
                    </div>

                    <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-3">
                      {TRIAL_FEATURES.map((feature) => (
                        <li
                          key={feature.key}
                          className="flex items-start gap-1.5 text-sm text-brand-dark/80"
                        >
                          <Check
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-vermilion-deep"
                            strokeWidth={2.5}
                          />
                          <span>{feature.label}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-4 border-t border-brand-dark/10 pt-3">
                      {showCodeInput ? (
                        <TextInput
                          property="trialCode"
                          label={t("trial.codeLabel")}
                          errors={errors}
                          control={control}
                          placeholder={t("trial.codePlaceholder")}
                          parse={(value) => value.toUpperCase()}
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowCodeInput(true)}
                          className="rounded text-sm font-medium text-brand-vermilion-deep underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-vermilion"
                        >
                          {t("trial.codePrompt")}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <Switch
                  property="pickPlan"
                  control={control}
                  label={t("pickPlan")}
                  className={startingTrial ? "mt-4" : ""}
                />
              </div>
            )}

            {!startingTrial && (
              <div className="mt-6">
                <span className="mb-1 block text-sm font-medium text-brand-dark">
                  {t("plan")}*
                </span>
                <p className="mb-3 text-xs text-brand-dark/50">
                  {trialUsed && `${t("trialUsed")} `}
                  {t("planHint", { market })}
                </p>
                <IntervalToggle
                  value={interval}
                  onChange={setBillingInterval}
                  className="mb-3"
                />
                <Controller
                  name="plan"
                  control={control}
                  rules={{ required: t("planRequired") }}
                  render={({ field }) => (
                    <div
                      role="radiogroup"
                      aria-label={t("plan")}
                      className="grid grid-cols-1 gap-3 sm:grid-cols-3"
                    >
                      {SIGNUP_PLANS.map((plan) => {
                        const selected = field.value === plan.value;
                        return (
                          <button
                            key={plan.value}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => field.onChange(plan.value)}
                            className={cn(
                              "flex flex-col rounded-lg border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-vermilion focus-visible:ring-offset-2",
                              selected
                                ? "border-brand-vermilion ring-2 ring-brand-vermilion/20"
                                : "border-brand-dark/10 hover:border-brand-dark/25"
                            )}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-sm font-semibold text-brand-dark">
                                {plan.name}
                              </span>
                              <span
                                className={cn(
                                  "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                                  selected
                                    ? "border-brand-vermilion-deep bg-brand-vermilion-deep text-white"
                                    : "border-brand-dark/20"
                                )}
                              >
                                {selected && <Check className="h-3 w-3" strokeWidth={3} />}
                              </span>
                            </div>
                            <p className="mt-2 flex items-baseline gap-1">
                              <span className="text-xl font-semibold text-brand-dark">
                                {plan.monthlyPrice == null
                                  ? plan.priceLabel
                                  : intervalPrice(plan, intervalFor(plan.value))}
                              </span>
                              <span className="text-xs text-brand-dark/50">
                                {plan.monthlyPrice == null ? plan.cadence : tPricing(`intervalSuffix.${intervalFor(plan.value)}`)}
                              </span>
                            </p>
                            <p className="mt-0.5 text-xs text-brand-dark/50">{plan.cap}</p>
                            {interval === "year" && monthlyOnly(plan.value) && (
                              <p className="mt-2 text-xs font-medium text-brand-dark/70">
                                {t("monthlyOnly", { max: `$${WOMPI_MAX_LINK_AMOUNT.toLocaleString("en-US")}` })}
                              </p>
                            )}
                            <ul className="mt-3 space-y-1.5">
                              {plan.features.map((feature, i) => (
                                <li
                                  key={plan.featureKeys[i]}
                                  className="flex items-start gap-1.5 text-xs text-brand-dark/70"
                                >
                                  <Check
                                    className="mt-0.5 h-3 w-3 shrink-0 text-brand-vermilion-deep"
                                    strokeWidth={2.5}
                                  />
                                  <span>{feature}</span>
                                </li>
                              ))}
                            </ul>
                          </button>
                        );
                      })}
                    </div>
                  )}
                />
                {errors.plan && (
                  <p className="mt-2 text-sm text-danger">{errors.plan.message}</p>
                )}
              </div>
            )}

            <div className="mt-6 flex justify-end">
              <Button type="submit" disabled={submitting}>
                {submitting
                  ? payingNow
                    ? t("submit.openingCheckout")
                    : t("submit.creating")
                  : startingTrial
                    ? t("submit.startTrial")
                    : payingNow
                      ? t("submit.continueToPayment")
                      : t("submit.create")}
              </Button>
            </div>
          </form>
        </div>
      </div>

      <Dialog open={staffDialogOpen} onOpenChange={setStaffDialogOpen}>
        <DialogContent>
          <DialogTitle>{t("staffDialog.title")}</DialogTitle>
          <p className="text-sm text-brand-dark/70">{t("staffDialog.body")}</p>
          <p className="mt-3 text-sm text-brand-dark/70">
            {t.rich("staffDialog.steps", {
              email: userEmail || t("staffDialog.yourEmail"),
              strong: (chunks) => <span className="font-medium text-brand-dark">{chunks}</span>,
            })}
          </p>
          <DialogActions>
            <Button onClick={() => setStaffDialogOpen(false)}>{t("staffDialog.ok")}</Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default CreateTenant;
